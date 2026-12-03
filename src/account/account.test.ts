// The account page's server side: what a session sees, and that every action asks for the session itself and touches only that person's
// tokens and connections, whatever the client sends.
import { describe, expect, it } from "vitest";
import { createToken, accountData, endConnection, revokeToken, saveTimeZone, type NewToken } from "./index.js";
import { freshAuth, signedInCookie } from "sesamcp/testing";
import { TIME_ZONE_FIELD } from "../display/index.js";
import { createApiToken, listApiTokens } from "sesamcp/tokens";

const ADA = "ada@example.com";
const BOB = "bob@example.com";

async function setup() {
  const { auth } = await freshAuth("TEST", { apiTokenPrefix: "tst_", userFields: { ...TIME_ZONE_FIELD } });
  const as = async (email: string) => new Headers({ cookie: await signedInCookie(auth, email) });
  const idOf = async (h: Headers) => (await auth.api.getSession({ headers: h }))!.user.id;
  return { auth, as, idOf };
}
const input: NewToken = { name: "script", scope: "read", expiresInDays: 30 };

describe("accountData", () => {
  it("shows the session's person, and only theirs", async () => {
    const { auth, as, idOf } = await setup();
    const ada = await as(ADA);
    await createApiToken(auth, await idOf(await as(BOB)), { name: "bob's", scope: "read" });
    expect(await accountData(ada, auth)).toMatchObject({ email: ADA, timeZone: null, tokens: [], passkeys: [], connections: [], otherSessions: 0 });
  });

  it("counts the other sessions", async () => {
    const { auth, as } = await setup();
    await as(ADA);
    expect((await accountData(await as(ADA), auth))!.otherSessions).toBe(1);
  });

  it("is plain data, so a server component can hand it to the cards", async () => {
    const { auth, as } = await setup();
    const ada = await as(ADA);
    await createToken(ada, auth, input);
    const data = await accountData(ada, auth);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });

  it("is null without a session", async () => {
    const { auth } = await setup();
    expect(await accountData(new Headers(), auth)).toBeNull();
  });
});

describe("the actions", () => {
  it("make a token and revoke it", async () => {
    const { auth, as } = await setup();
    const ada = await as(ADA);
    const made = await createToken(ada, auth, { ...input, name: "  script " });
    expect(made).toEqual({ token: expect.stringMatching(/^tst_/) });
    const [token] = (await accountData(ada, auth))!.tokens;
    expect(token).toMatchObject({ name: "script", scope: "read" });
    expect(await revokeToken(ada, auth, token!.id)).toEqual({ problem: null });
    expect((await accountData(ada, auth))!.tokens).toEqual([]);
  });

  it("make one without an end only when asked", async () => {
    const { auth, as } = await setup();
    const ada = await as(ADA);
    await createToken(ada, auth, { ...input, expiresInDays: null });
    expect((await accountData(ada, auth))!.tokens[0]!.expires_at).toBeNull();
  });

  it("do nothing without a session", async () => {
    const { auth } = await setup();
    const none = new Headers();
    expect(await createToken(none, auth, input)).toEqual({ problem: "signed_out" });
    expect(await revokeToken(none, auth, "x")).toEqual({ problem: "signed_out" });
    expect(await endConnection(none, auth, "x")).toEqual({ problem: "signed_out" });
    expect(await saveTimeZone(none, auth, "Asia/Tokyo")).toEqual({ problem: "signed_out" });
  });

  it("keep the person's time zone, and only theirs, and go back to the device's", async () => {
    const { auth, as } = await setup();
    const [ada, bob] = [await as(ADA), await as(BOB)];
    expect(await saveTimeZone(ada, auth, "Asia/Tokyo")).toEqual({ problem: null });
    expect((await accountData(ada, auth))!.timeZone).toBe("Asia/Tokyo");
    expect((await accountData(bob, auth))!.timeZone).toBeNull();
    expect(await saveTimeZone(ada, auth, null)).toEqual({ problem: null });
    expect((await accountData(ada, auth))!.timeZone).toBeNull();
  });

  it("refuse a time zone Intl doesn't know, or what isn't one", async () => {
    const { auth, as } = await setup();
    const ada = await as(ADA);
    for (const bad of ["Mars/Olympus", "", 3, {}]) expect(await saveTimeZone(ada, auth, bad as string), String(bad)).toEqual({ problem: "failed" });
    expect((await accountData(ada, auth))!.timeZone).toBeNull();
  });

  it("never touch another person's token", async () => {
    const { auth, as, idOf } = await setup();
    const bob = await idOf(await as(BOB));
    const theirs = await createApiToken(auth, bob, { name: "bob's", scope: "read" });
    if ("error" in theirs) throw new Error(theirs.error);
    expect(await revokeToken(await as(ADA), auth, theirs.id)).toEqual({ problem: "failed" });
    expect(await listApiTokens(auth, bob)).toHaveLength(1);
  });

  it("refuse what the form can't send", async () => {
    const { auth, as } = await setup();
    const ada = await as(ADA);
    expect(await createToken(ada, auth, { ...input, name: "  " })).toEqual({ problem: "name_missing" });
    for (const bad of [
      null,
      {},
      { ...input, scope: "admin" },
      { ...input, expiresInDays: undefined },
      { ...input, expiresInDays: 400 },
      { ...input, name: {} },
    ])
      expect(await createToken(ada, auth, bad as unknown as NewToken), JSON.stringify(bad)).toEqual({ problem: "failed" });
    expect(await revokeToken(ada, auth, {} as unknown as string)).toEqual({ problem: "failed" });
    expect(await endConnection(ada, auth, "nope")).toEqual({ problem: "failed" });
    expect((await accountData(ada, auth))!.tokens).toEqual([]);
  });
});

// Most visits: a session lives for weeks, and Better Auth refuses some of its calls (SESSION_NOT_FRESH) once it is a day old.
describe("with a session from days ago", () => {
  async function aged() {
    const all = await setup();
    const ada = await all.as(ADA);
    const { adapter } = await all.auth.$context;
    const where = [{ field: "userId", value: await all.idOf(ada) }];
    await adapter.updateMany({ model: "session", where, update: { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } });
    return { ...all, ada };
  }

  it("shows the account", async () => {
    const { auth, as, ada } = await aged();
    // That it really is too old: else this tests nothing.
    await expect(auth.api.listSessions({ headers: ada })).rejects.toThrow("not fresh");
    expect(await accountData(ada, auth)).toMatchObject({ email: ADA, otherSessions: 0 });
    await as(BOB);
    await as(ADA);
    expect((await accountData(ada, auth))!.otherSessions).toBe(1);
  });

  it("doesn't count a session that ended", async () => {
    const { auth, as, ada, idOf } = await aged();
    const { adapter } = await auth.$context;
    const other = await as(ADA);
    const session = (await auth.api.getSession({ headers: other }))!.session;
    await adapter.updateMany({ model: "session", where: [{ field: "id", value: session.id }], update: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await idOf(ada)).toBeTruthy();
    expect((await accountData(ada, auth))!.otherSessions).toBe(0);
  });

  it("makes and revokes tokens, and changes what Better Auth's own client changes", async () => {
    const { auth, as, ada } = await aged();
    expect(await createToken(ada, auth, input)).toHaveProperty("token");
    expect(await revokeToken(ada, auth, (await accountData(ada, auth))!.tokens[0]!.id)).toEqual({ problem: null });
    await auth.api.updateUser({ headers: ada, body: { name: "Ada L" } });
    expect((await accountData(ada, auth))!.name).toBe("Ada L");
    await as(ADA);
    await auth.api.revokeOtherSessions({ headers: ada });
    expect((await accountData(ada, auth))!.otherSessions).toBe(0);
  });
});
