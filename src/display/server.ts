// A person's own time zone, chosen on the account page, and the settings a page renders with. The choice is a field of the person's
// Better Auth user (`timeZone`, which the app adds with `userFields: TIME_ZONE_FIELD` in openAuth; ADR 0006): it holds on every device,
// comes with the session the page already asks for, and is there for what the server writes without a browser (a mail). Only the kit's
// server side writes it, after Intl has checked the zone: Better Auth's update-user endpoint doesn't take it. Nothing here imports a
// server module, so the part stays usable in a browser bundle.
import type { Auth } from "sesamcp/signin";
import { displayOfCookies, isTimeZone, resolveTimeZone, type Display } from "./settings.js";

/**
 * The user field the kit keeps a person's zone in. An app passes it to openAuth (`userFields: { ...TIME_ZONE_FIELD }`, beside any of its
 * own) and to `freshAuth` in its tests. Without `input`, the person can't set it through `/api/auth/update-user`, so every zone written
 * is one Intl knows.
 */
export const TIME_ZONE_FIELD = { timeZone: { type: "string" } } as const;

const holdsZones = (auth: Auth) => Boolean((auth.options.user?.additionalFields as Record<string, unknown> | undefined)?.timeZone);

function requireZoneField(auth: Auth): void {
  if (!holdsZones(auth)) throw new Error("a person's time zone needs openAuth's userFields to include TIME_ZONE_FIELD (next-app-kit/display)");
}

/** A user's zone as the field holds it, or null for their device's (also for one Intl doesn't know any more). */
const zoneOf = (user: object | null | undefined): string | null => {
  const zone = (user as { timeZone?: unknown } | null | undefined)?.timeZone;
  return isTimeZone(zone) ? zone : null;
};

/** The zone the person chose, or null for their device's (and for an app that keeps no zones). */
export async function chosenTimeZone(auth: Auth, userId: string): Promise<string | null> {
  if (!holdsZones(auth)) return null;
  return zoneOf(await (await auth.$context).internalAdapter.findUserById(userId));
}

/** Keeps the person's zone; null goes back to the device's. A zone Intl doesn't know is refused (false), and so is a person who is gone. */
export async function keepTimeZone(auth: Auth, userId: string, zone: string | null): Promise<boolean> {
  requireZoneField(auth);
  if (zone !== null && !isTimeZone(zone)) return false;
  const { internalAdapter } = await auth.$context;
  if (!(await internalAdapter.findUserById(userId))) return false;
  await internalAdapter.updateUser(userId, { timeZone: zone });
  return true;
}

/**
 * What the request's page renders with: the theme this browser pinned, and the zone of its dates, which is the signed-in person's choice
 * (from the session's user: no lookup of its own), else the zone the browser reported (`ZONE_SCRIPT`), else UTC. Without `auth`, or
 * without a session, only the cookies count. `headers` are the request's (Next's `await headers()`).
 */
export async function display(headers: Headers, auth?: Auth): Promise<Display> {
  const browser = displayOfCookies(headers.get("cookie"));
  const session = auth ? await auth.api.getSession({ headers }) : null;
  return session ? { ...browser, timeZone: resolveTimeZone(zoneOf(session.user), browser.timeZone) } : browser;
}
