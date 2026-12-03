// A person's own time zone, chosen on the account page, and the settings a page renders with. The choice is kept in auth.sqlite beside
// the person's account, in a table of the kit's own (ADR 0006): it holds on every device, and for what the server writes without a browser
// (a mail). Better Auth's user table stays Sesamcp's. Nothing here imports a server module, so the part stays usable in a browser bundle.
import type { Auth } from "sesamcp/signin";
import { migrate, type Migration } from "../migrations/index.js";
import { displayOfCookies, isTimeZone, resolveTimeZone, type Display } from "./settings.js";

// The kit's own schema in auth.sqlite, counted in its `user_version` (Better Auth keeps its own tables in step by comparing them, and
// never reads it). A row goes with its account.
const MIGRATIONS: Migration[] = [
  {
    name: "a time zone per person",
    sql: `create table "displaySetting" ("userId" text primary key not null references "user" ("id") on delete cascade, "timeZone" text)`,
  },
];

type Sqlite = { exec(sql: string): unknown; prepare(sql: string): { get(...params: unknown[]): unknown; run(...params: unknown[]): unknown } };

const ready = new WeakMap<Auth, Sqlite>();

/** auth.sqlite's connection, its schema brought up to date once per Auth. */
function databaseOf(auth: Auth): Sqlite {
  let db = ready.get(auth);
  if (!db) {
    db = (auth.options as { database: Sqlite }).database;
    migrate(db, MIGRATIONS);
    ready.set(auth, db);
  }
  return db;
}

/** The zone the person chose, or null for their device's (also for one Intl doesn't know any more). */
export async function chosenTimeZone(auth: Auth, userId: string): Promise<string | null> {
  const row = databaseOf(auth).prepare(`select "timeZone" from "displaySetting" where "userId" = ?`).get(userId) as { timeZone: string | null } | undefined;
  return isTimeZone(row?.timeZone) ? row.timeZone : null;
}

/** Keeps the person's zone; null goes back to the device's. A zone Intl doesn't know is refused (false). */
export async function keepTimeZone(auth: Auth, userId: string, zone: string | null): Promise<boolean> {
  if (zone !== null && !isTimeZone(zone)) return false;
  databaseOf(auth)
    .prepare(`insert into "displaySetting" ("userId", "timeZone") values (?, ?) on conflict ("userId") do update set "timeZone" = excluded."timeZone"`)
    .run(userId, zone);
  return true;
}

/**
 * What the request's page renders with: the theme this browser pinned, and the zone of its dates, which is the signed-in person's choice,
 * else the zone the browser reported (`ZONE_SCRIPT`), else UTC. Without `auth`, or without a session, only the cookies count. `headers`
 * are the request's (Next's `await headers()`).
 */
export async function display(headers: Headers, auth?: Auth): Promise<Display> {
  const browser = displayOfCookies(headers.get("cookie"));
  const session = auth ? await auth.api.getSession({ headers }) : null;
  if (!auth || !session) return browser;
  return { ...browser, timeZone: resolveTimeZone(await chosenTimeZone(auth, session.user.id), browser.timeZone) };
}
