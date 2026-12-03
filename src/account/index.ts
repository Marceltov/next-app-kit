// What a person's own page needs from the server: everything it shows, in one call, and what its cards do to API tokens and connections.
// No React and no Next.js here; the cards are next-app-kit-ui. The name, the passkeys and the sessions are Better Auth's own, and
// the cards change them through its browser client.
import { connections, revokeConnection, type Connection } from "sesamcp/mcp";
import type { Auth } from "sesamcp/signin";
import { createApiToken, listApiTokens, revokeApiToken, type ApiToken, type Scope } from "sesamcp/tokens";
import { chosenTimeZone, keepTimeZone } from "../display/index.js";

export type PasskeyInfo = { id: string; name: string; createdAt: string | null };

/** Plain data: a server component passes it to the cards as it is. */
export type AccountData = {
  name: string;
  email: string;
  /** The time zone the person chose for their dates, or null for their device's (next-app-kit/display). */
  timeZone: string | null;
  passkeys: PasskeyInfo[];
  /** How many other sessions the person has. Neither address nor browser is stored with a session, so there is no list to show. */
  otherSessions: number;
  connections: Connection[];
  tokens: ApiToken[];
};

/** The account of the request's session; null without one (also for the dev user, which is no account: no row stands for it). */
export async function accountData(headers: Headers, auth: Auth): Promise<AccountData | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const { user } = session;
  const [passkeys, sessions, allowed, tokens, timeZone] = await Promise.all([
    auth.api.listPasskeys({ headers }),
    // Not auth.api.listSessions, which refuses a session older than a day: this page must open with any.
    auth.$context.then((c) => c.internalAdapter.listSessions(user.id, { onlyActiveSessions: true })),
    connections(auth, user.id),
    listApiTokens(auth, user.id),
    chosenTimeZone(auth, user.id),
  ]);
  return {
    name: user.name,
    email: user.email,
    timeZone,
    passkeys: passkeys.map((p) => ({ id: p.id, name: p.name ?? "", createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null })),
    otherSessions: sessions.filter((s) => s.token !== session.session.token).length,
    connections: allowed,
    tokens,
  };
}

/** Why an action did nothing; the cards have words for each. */
export type AccountProblem = "signed_out" | "name_missing" | "failed";
export type NewToken = { name: string; scope: Scope; expiresInDays: number | null };
export type TokenResult = { token: string } | { problem: AccountProblem };
export type ActionResult = { problem: AccountProblem | null };

/** What the cards call. Each is a server action of the app: it calls the function below and revalidates its page. */
export type AccountActions = {
  createToken(input: NewToken): Promise<TokenResult>;
  revokeToken(id: string): Promise<ActionResult>;
  endConnection(id: string): Promise<ActionResult>;
  /** Keeps the person's time zone (null: their device's). Optional: without it, the Profile card shows no time zone field. */
  saveTimeZone?(zone: string | null): Promise<ActionResult>;
  /** Renders the page again after Better Auth changed something (a name, a passkey, a session). */
  refresh(): Promise<void>;
};

// Every one asks for the session itself: a server action is a public endpoint of its own. What a client sends is not what its type says.
const personOf = async (headers: Headers, auth: Auth) => (await auth.api.getSession({ headers }))?.user.id ?? null;

export async function createToken(headers: Headers, auth: Auth, input: NewToken): Promise<TokenResult> {
  const person = await personOf(headers, auth);
  if (!person) return { problem: "signed_out" };
  const { name, scope, expiresInDays } = (input ?? {}) as Partial<Record<keyof NewToken, unknown>>;
  if (typeof name !== "string" || (scope !== "read" && scope !== "read+write") || (expiresInDays !== null && !Number.isInteger(expiresInDays)))
    return { problem: "failed" };
  if (!name.trim()) return { problem: "name_missing" };
  const made = await createApiToken(auth, person, { name: name.trim(), scope, expiresInDays: expiresInDays as number | null });
  return "error" in made ? { problem: "failed" } : { token: made.token };
}

export async function revokeToken(headers: Headers, auth: Auth, id: string): Promise<ActionResult> {
  const person = await personOf(headers, auth);
  if (!person) return { problem: "signed_out" };
  if (typeof id !== "string") return { problem: "failed" };
  return { problem: (await revokeApiToken(auth, person, id)).ok ? null : "failed" };
}

export async function endConnection(headers: Headers, auth: Auth, id: string): Promise<ActionResult> {
  const person = await personOf(headers, auth);
  if (!person) return { problem: "signed_out" };
  if (typeof id !== "string") return { problem: "failed" };
  return { problem: (await revokeConnection(auth, person, id)).ok ? null : "failed" };
}

/** Keeps the time zone the person chose for their dates; null goes back to their device's. A zone Intl doesn't know is refused. */
export async function saveTimeZone(headers: Headers, auth: Auth, zone: string | null): Promise<ActionResult> {
  const person = await personOf(headers, auth);
  if (!person) return { problem: "signed_out" };
  if (zone !== null && typeof zone !== "string") return { problem: "failed" };
  return { problem: (await keepTimeZone(auth, person, zone)) ? null : "failed" };
}

export { consentView, mailTexts, signInView, type ConsentView, type Query, type SignInView } from "./pages.js";
