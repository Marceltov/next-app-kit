// The cards rendered to HTML: no class name of their own, the app's where it gave one, and both languages complete.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AccountLook, Assistants, ConsentPage, de, en, Passkeys, Profile, Sessions, SignIn, SignInPage, Tokens, type LookProps } from "./index.js";

const account = {
  name: "Ada",
  email: "ada@example.com",
  passkeys: [{ id: "p", name: "", createdAt: "2026-01-02T03:04:05.000Z" }],
  otherSessions: 2,
  connections: [],
  tokens: [],
};
const refused = async () => ({ problem: "failed" as const });
const actions = { createToken: refused, revokeToken: refused, endConnection: refused, refresh: async () => {} };

const render = (props: LookProps) =>
  renderToStaticMarkup(
    h(
      AccountLook,
      { ...props, children: null },
      h(Profile, { account, actions }),
      h(Passkeys, { account, actions }),
      h(Sessions, { account, actions, signInPage: "/signin" }),
      h(Assistants, { account, actions, endpoint: "https://app.test/mcp" }),
      h(Tokens, { account, actions, endpoint: "https://app.test/api/v1" }),
      h(SignIn, { methods: { email: true, passkey: true, providers: [{ id: "x", label: "X" }] }, next: "/", signInPage: "/signin", refused: null }),
    ),
  );

it("brings no class names, and puts the app's where they belong", () => {
  expect(render({ lang: "en" })).not.toContain("class=");
  expect(render({ lang: "en", look: { panel: "card" } }).match(/class="card"/g)).toHaveLength(5);
});

it("speaks the language it is given, English for one it doesn't know, with the app's own words over them", () => {
  expect(render({ lang: "de" })).toContain(de.passkeysTitle);
  expect(render({ lang: "de" })).toContain(de.sessionsOthers(2));
  expect(render({ lang: "fr" })).toContain(en.tokensTitle);
  expect(render({ lang: "en", texts: { tokensTitle: "Keys" } })).toContain(">Keys<");
});

it("shows times in the app's zone, not the machine's", () => {
  expect(render({ lang: "en", timeZone: "Asia/Tokyo" })).toContain("12:04");
  expect(render({ lang: "en" })).toContain("3:04");
});

it("the sign-in page says whom it is for, and the consent page who asks", () => {
  const view = { methods: { email: true, passkey: true, providers: [] }, next: "/", signInPage: "/signin", refused: null };
  const page = (forAssistant: boolean) =>
    renderToStaticMarkup(h(AccountLook, { lang: "de", children: null }, h(SignInPage, { appName: "Planner", view: { ...view, forAssistant } })));
  expect(page(false)).toContain("Melde dich bei Planner an.");
  expect(page(true)).toContain("damit dein Assistent Planner nutzen kann");
  const consent = (client: string | null) =>
    renderToStaticMarkup(h(AccountLook, { lang: "en", children: null }, h(ConsentPage, { appName: "Planner", view: { client, email: "ada@example.com" } })));
  expect(consent("Claude")).toContain("Claude wants to read and change");
  expect(consent(null)).toContain("An app wants");
});
