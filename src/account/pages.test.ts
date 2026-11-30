// Where the sign-in and consent pages send a request, and what they show.
import { describe, expect, it } from "vitest";
import { freshAuth, signedInCookie } from "sesamcp/testing";
import { consentView, mailTexts, signInView } from "./index.js";

const ADA = "ada@example.com";
async function setup() {
  const { auth, signIn } = await freshAuth("TEST", { apiTokenPrefix: "tst_" });
  const ada = new Headers({ cookie: await signedInCookie(auth, ADA) });
  return { o: { auth, signIn, signInPage: "/signin" }, ada, none: new Headers() };
}

describe("signInView", () => {
  it("shows the form, and never leads off the app", async () => {
    const { o, none } = await setup();
    expect(await signInView(none, { next: "/goals" }, o)).toMatchObject({
      view: { next: "/goals", forAssistant: false, refused: null, signInPage: "/signin" },
    });
    expect(await signInView(none, { next: "//evil.example" }, o)).toMatchObject({ view: { next: "/" } });
  });

  it("sends someone signed in on, but not during an OAuth sign-in", async () => {
    const { o, ada } = await setup();
    expect(await signInView(ada, { next: "/goals" }, o)).toEqual({ redirect: "/goals" });
    expect(await signInView(ada, { next: "//evil.example" }, o)).toEqual({ redirect: "/" });
    expect(await signInView(ada, { sig: "x" }, o)).toMatchObject({ view: { forAssistant: true } });
  });

  it("says that a sign-in was refused, and holds no secret: it goes to the browser", async () => {
    const { o, none } = await setup();
    const signIn = { ...o.signIn, providers: [{ id: "x", label: "X", clientId: "cid", clientSecret: "hush", issuer: "https://x.test" }] };
    const shown = await signInView(none, { error: "email_not_allowed", provider: "x" }, { ...o, signIn });
    expect(shown).toMatchObject({ view: { refused: { provider: "X", code: "email_not_allowed" }, methods: { providers: [{ id: "x", label: "X" }] } } });
    expect(JSON.stringify(shown)).not.toMatch(/hush|cid|x\.test/);
  });
});

describe("consentView", () => {
  it("shows who is asked; a client it doesn't know has no name", async () => {
    const { o, ada } = await setup();
    expect(await consentView(ada, { client_id: "nope" }, o)).toEqual({ view: { email: ADA, client: null } });
  });

  it("without a session goes to the sign-in: a signed query as it is, any other to come back", async () => {
    const { o, none } = await setup();
    expect(await consentView(none, { client_id: "c", sig: "s" }, o)).toEqual({ redirect: "/signin?client_id=c&sig=s" });
    expect(await consentView(none, { client_id: "c" }, o)).toEqual({ redirect: "/signin?next=%2Fconsent%3Fclient_id%3Dc" });
  });
});

it("the mail names the app and the code, and the link only when there is one", () => {
  for (const t of Object.values(mailTexts("Planner"))) {
    expect(t.subject("123456")).toMatch(/123456.*Planner/);
    expect(t.body("123456", undefined)).not.toMatch(/link/i);
    expect(t.body("123456", "https://app.test/x")).toContain("\n\nhttps://app.test/x\n\n");
  }
});
