// The cards rendered to HTML: no class name of their own, the app's where it gave one, and both languages complete.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  AccountLook,
  Assistants,
  ConfirmDialog,
  ConsentPage,
  de,
  DisplaySettings,
  en,
  Passkeys,
  Profile,
  Sessions,
  SignIn,
  SignInPage,
  Tabs,
  Tokens,
  type LookProps,
} from "./index.js";

const account = {
  name: "Ada",
  email: "ada@example.com",
  timeZone: null,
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

it("writes dates the default way, or the app's", () => {
  expect(render({ lang: "en" })).toContain("Jan 2, 2026, 3:04 AM");
  expect(render({ lang: "en", dateFormat: { hourCycle: "h23" } })).toContain("Jan 2, 2026, 03:04<");
  expect(render({ lang: "en", dateFormat: { hourCycle: "h23", timeZone: "America/New_York" }, timeZone: "Asia/Tokyo" })).toContain("Jan 2, 2026, 12:04<");
  expect(render({ lang: "en", dateFormat: { hourCycle: "h23", timeZone: "Asia/Tokyo" } })).toContain("Jan 2, 2026, 03:04<");
  expect(render({ lang: "en", dateFormat: { year: "numeric", month: "2-digit", day: "2-digit" } })).toContain("01/02/2026");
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

it("dialogs and tabs need nothing around them, and wear only the app's class names", () => {
  const noop = () => {};
  const dialog = (look?: object) =>
    renderToStaticMarkup(h(ConfirmDialog, { open: true, title: "T", text: "X", confirm: "Y", cancel: "N", onClose: noop, onConfirm: noop, look }));
  expect(dialog()).not.toContain("class=");
  const worn = dialog({ dialog: "a", title: "b", body: "c", actions: "d", cancel: "e", confirm: "f" });
  expect([...worn.matchAll(/class="(.)"/g)].map((m) => m[1])).toEqual(["a", "b", "c", "d", "e", "f"]);
  expect(
    renderToStaticMarkup(h(ConfirmDialog, { open: false, title: "T", text: "X", confirm: "Y", cancel: "N", onClose: noop, onConfirm: noop })),
  ).not.toContain("X");
  const tabs = (initial: string, look?: object) =>
    renderToStaticMarkup(
      h(Tabs, {
        label: "L",
        initial,
        look,
        tabs: [
          { id: "1", label: "One", panel: "p1" },
          { id: "2", label: "Two", panel: "p2" },
        ],
      }),
    );
  expect(tabs("1")).not.toContain("class=");
  expect(tabs("2", { tab: "t", selected: "s" })).toMatch(/aria-selected="false"[^>]*class="t".*aria-selected="true"[^>]*class="s"/);
  expect(tabs("nope")).toMatch(/aria-selected="true"[^>]*>One/);
});

const page = (display: { timeZone: string; theme: "system" }, format: object | undefined, look: LookProps) =>
  renderToStaticMarkup(
    h(DisplaySettings, { lang: "en", display, format, children: null }, h(AccountLook, { ...look, children: null }, h(Passkeys, { account, actions }))),
  );

it("inside the page's display settings, writes dates as the page does, unless the app overrides them", () => {
  const tokyo = { timeZone: "Asia/Tokyo", theme: "system" as const };
  expect(page(tokyo, { hourCycle: "h23" }, { lang: "en" })).toContain("since Jan 2, 2026, 12:04<");
  expect(page(tokyo, { hourCycle: "h23" }, { lang: "de" })).toContain("seit 2. Jan. 2026, 12:04<");
  expect(page(tokyo, undefined, { lang: "en", timeZone: "UTC" })).toContain("since Jan 2, 2026, 03:04 AM<");
  expect(page(tokyo, { hourCycle: "h23" }, { lang: "en", dateFormat: { dateStyle: "short" } })).toContain("since 1/2/26, 12:04 PM<");
});

it("writes a date on the server as the browser's provider does", async () => {
  const { stamp } = await import("next-app-kit/display");
  const server = stamp("de", "Asia/Tokyo", "long", { hourCycle: "h23" })(account.passkeys[0]!.createdAt);
  expect(page({ timeZone: "Asia/Tokyo", theme: "system" }, { hourCycle: "h23" }, { lang: "de" })).toContain(`seit ${server}<`);
});

it("offers the time zone on the Profile card only when the app can keep it, the device's first", () => {
  const profile = (withZone: boolean, timeZone: string | null) =>
    renderToStaticMarkup(
      h(
        AccountLook,
        { lang: "de", children: null },
        h(Profile, { account: { ...account, timeZone }, actions: withZone ? { ...actions, saveTimeZone: refused } : actions }),
      ),
    );
  expect(profile(false, null)).not.toContain(de.timeZone);
  const shown = profile(true, "America/New_York");
  expect(shown).toContain(`>${de.timeZone}<select`);
  expect(shown).toMatch(/<option value="">Gerät<\/option><option value="America\/New_York" selected="">America\/New York<\/option><\/select>/);
  expect(shown).toContain(`>${de.timeZoneSave}</button>`);
});
