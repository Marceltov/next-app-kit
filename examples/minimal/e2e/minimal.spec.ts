// The kit in a real Next.js app: sign in through testSignInRoute, make an API token on the app's page, call the REST operation with it, and
// find the metadata the 401s of /api/v1 and /mcp point to. The consent page (the kit's copy-in source) renders for the signed-in person and
// sends anyone else to the sign-in page openAuth was given.
import { expect, test, type Page } from "@playwright/test";
import { en } from "next-app-kit-ui";

const PERSON = "ada@example.com";

// On a cold dev server a click can come before the page is hydrated, and is then lost: it is tried again until what it leads to shows.
async function clicked<T>(page: Page, act: () => Promise<unknown>, shows: () => Promise<T>): Promise<T> {
  let result!: T;
  await expect(async () => {
    await act();
    result = await shows();
  }).toPass({ timeout: 45_000 });
  return result;
}

test("signs in through the test route and calls the REST operation with an API token", async ({ page, playwright, baseURL }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=/`);
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page.getByText(`Signed in as ${PERSON}`)).toBeVisible();

  await page.goto("/account");
  const token = await clicked(
    page,
    async () => {
      await page.getByLabel(en.tokenName).fill("script");
      await page.getByRole("button", { name: en.tokenCreate }).click({ timeout: 2000 });
    },
    async () => (await page.getByRole("status").locator("code").textContent({ timeout: 4000 }))!,
  );
  await expect(page.getByRole("button", { name: en.revokeOf("script") }).first()).toBeVisible();
  expect(token).toMatch(/^min_/);

  // A client of its own: no session cookie, only the token.
  const api = await playwright.request.newContext({ baseURL });
  const ok = await api.get("/api/v1/greeting?name=Grace", { headers: { authorization: `Bearer ${token}` } });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({ greeting: "Hello, Grace" });

  const none = await api.get("/api/v1/greeting?name=Grace");
  expect(none.status()).toBe(401);
  expect(none.headers()["www-authenticate"]).toContain(`${baseURL}/.well-known/oauth-protected-resource/api/v1`);
  await api.dispose();
});

test("the protected resources and the authorization server describe themselves", async ({ request, baseURL }) => {
  const mcp = await request.post("/mcp", { data: {} });
  expect(mcp.status()).toBe(401);
  expect(mcp.headers()["www-authenticate"]).toContain(`${baseURL}/.well-known/oauth-protected-resource/mcp`);
  expect(await (await request.get("/.well-known/oauth-protected-resource/mcp")).json()).toMatchObject({ resource: `${baseURL}/mcp` });
  expect(await (await request.get("/.well-known/oauth-protected-resource/api/v1")).json()).toMatchObject({ resource: `${baseURL}/api/v1` });
  expect(await (await request.get("/.well-known/oauth-authorization-server/api/auth")).json()).toMatchObject({ issuer: `${baseURL}/api/auth` });
  expect(await (await request.get("/.well-known/openid-configuration/api/auth")).json()).toMatchObject({ issuer: `${baseURL}/api/auth` });
  const doc = await request.get("/api/v1/openapi.json");
  expect(((await doc.json()) as { paths: Record<string, unknown> }).paths).toHaveProperty("/greeting");
});

test("the test route refuses an address not on the list", async ({ request }) => {
  const r = await request.get("/api/test/sign-in?email=eve@example.com", { maxRedirects: 0 });
  expect(r.status()).toBe(403);
  expect(r.headers()["set-cookie"]).toBeUndefined();
});

test("the consent page asks the signed-in person", async ({ page }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=${encodeURIComponent("/consent?client_id=unknown")}`);
  await expect(page.getByRole("heading", { name: "Allow access?" })).toBeVisible();
  await expect(page.getByText(PERSON)).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow" })).toBeVisible();
});

test("the consent page sends someone not signed in to the app's sign-in page, carrying where they were going", async ({ request }) => {
  const r = await request.get("/consent?client_id=unknown&scope=openid", { maxRedirects: 0 });
  expect(r.status()).toBe(307);
  // openAuth's pages.signIn (backend/app.ts), not a page the consent page names itself.
  expect(r.headers().location).toBe(`/sign-in?${new URLSearchParams({ next: "/consent?client_id=unknown&scope=openid" })}`);
});

test("the account page changes the name and ends the other sign-ins", async ({ page, browser, baseURL }) => {
  const signIn = `/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=/account`;
  const other = await browser.newContext({ baseURL });
  const there = await other.newPage();
  await there.goto(signIn);
  await page.goto(signIn);
  await clicked(
    page,
    async () => {
      await page.getByLabel(en.name, { exact: true }).fill("Ada Example");
      await page.getByRole("button", { name: en.nameSave }).click({ timeout: 2000 });
    },
    () => expect(page.getByText(en.saved)).toBeVisible({ timeout: 4000 }),
  );
  await page.reload();
  await expect(page.getByLabel(en.name, { exact: true })).toHaveValue("Ada Example");
  await clicked(
    page,
    async () => {
      const button = page.getByRole("button", { name: en.signOutOthers });
      if (await button.isVisible()) await button.click({ timeout: 2000 });
    },
    () => expect(page.getByText(en.sessionsOthers(0))).toBeVisible({ timeout: 4000 }),
  );
  await there.goto("/account");
  await expect(there).toHaveURL(/\/sign-in\?next=/);
  await other.close();
});

test("a passkey signs in, also during an MCP sign-in, and the account page ends that connection", async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const options = { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true } as const;
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { ...options, isUserVerified: true, automaticPresenceSimulation: true } });

  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=/account`);
  const laptop = page.getByRole("button", { name: en.removeOf("Laptop") });
  await clicked(
    page,
    async () => {
      if (await laptop.isVisible()) return;
      await page.getByLabel(en.passkeyName).fill("Laptop");
      await page.getByRole("button", { name: en.passkeyAdd }).click({ timeout: 2000 });
    },
    () => expect(laptop).toBeVisible({ timeout: 4000 }),
  );
  await page.getByRole("button", { name: en.signOut, exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  const withPasskey = (landed: RegExp) =>
    clicked(
      page,
      async () => {
        if (new URL(page.url()).pathname === "/sign-in") await page.getByRole("button", { name: en.withPasskey }).click({ timeout: 2000 });
      },
      () => expect(page).toHaveURL(landed, { timeout: 4000 }),
    );
  await withPasskey(/:\d+\/$/);

  const redirect = "https://assistant.example.test/callback";
  await page.route("https://assistant.example.test/**", (route) => route.fulfill({ body: "connected" }));
  const made = await page.request.post("/api/auth/oauth2/register", {
    headers: { origin: baseURL! },
    data: {
      client_name: "E2E assistant",
      redirect_uris: [redirect],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code"],
      response_types: ["code"],
    },
  });
  expect(made.status(), await made.text()).toBe(201);
  const { client_id } = (await made.json()) as { client_id: string };
  await page.context().clearCookies();
  const challenge = { code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256" };
  const ask = { response_type: "code", client_id, redirect_uri: redirect, scope: "openid", state: "s", resource: `${baseURL}/mcp`, ...challenge };
  await page.goto(`/api/auth/oauth2/authorize?${new URLSearchParams(ask)}`);
  await withPasskey(/\/consent/);
  const done = /^https:\/\/assistant\.example\.test\/callback\?.*code=/;
  await clicked(
    page,
    async () => {
      if (!done.test(page.url())) await page.getByRole("button", { name: "Allow" }).click({ timeout: 2000 });
    },
    () => expect(page).toHaveURL(done, { timeout: 4000 }),
  );

  await page.goto("/account");
  const assistant = page.getByRole("button", { name: en.disconnectOf("E2E assistant") });
  await clicked(
    page,
    async () => {
      if (await assistant.isVisible()) await assistant.click({ timeout: 2000 });
    },
    () => expect(page.getByText(en.assistantsNone)).toBeVisible({ timeout: 4000 }),
  );
  await laptop.click();
  await expect(page.getByText(en.passkeysNone)).toBeVisible();
});

test("the server renders the sign-in form and the cards, with the kit in serverExternalPackages", async ({ request }) => {
  expect(await (await request.get("/sign-in")).text()).toContain(`>${en.withPasskey}</button>`);
  const page = await request.get(`/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=/account`);
  expect(await page.text()).toContain(`>${en.tokenCreate}</button>`);
});

test("a dialog takes the focus, keeps it and gives it back; only its confirm confirms", async ({ page }) => {
  await page.goto("/parts");
  const opener = page.getByRole("button", { name: "Delete", exact: true });
  const dialog = page.getByRole("dialog", { name: "Delete it?" });
  await expect(async () => {
    await opener.click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Deleted 0")).toBeVisible();
  await opener.click();
  await dialog.getByRole("button", { name: "Yes, delete" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Deleted 1")).toBeVisible();
});

test("tabs move by arrow, wrap around, and stay open after a reload", async ({ page }) => {
  await page.goto("/parts?tab=two");
  const [one, two] = [page.getByRole("tab", { name: "One" }), page.getByRole("tab", { name: "Two" })];
  await expect(two).toHaveAttribute("aria-selected", "true");
  await expect(async () => {
    await two.press("ArrowRight");
    await expect(one).toBeFocused({ timeout: 500 });
  }).toPass();
  await expect(page).toHaveURL(/tab=one/);
  await expect(page.getByRole("tabpanel", { name: "Two" })).toBeHidden();
  await one.press("ArrowLeft");
  await expect(two).toBeFocused();
  await page.reload();
  await expect(page.getByText("Second")).toBeVisible();
});

test("revoking a token asks first; Cancel keeps it", async ({ page }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=/account`);
  const revoke = page.getByRole("button", { name: en.revokeOf("asked") });
  await clicked(
    page,
    async () => {
      await page.getByLabel(en.tokenName).fill("asked");
      await page.getByRole("button", { name: en.tokenCreate }).click({ timeout: 2000 });
    },
    () => expect(revoke).toBeVisible({ timeout: 4000 }),
  );
  const dialog = page.getByRole("dialog", { name: en.revokeOf("asked") });
  await revoke.click();
  await dialog.getByRole("button", { name: en.cancel }).click();
  await expect(dialog).toBeHidden();
  await expect(revoke).toBeVisible();
  await revoke.click();
  await dialog.getByRole("button", { name: en.revoke, exact: true }).click();
  await expect(revoke).toHaveCount(0);
});

test("a wrong code is said to be wrong", async ({ page }) => {
  await page.route("**/api/auth/email-otp/send-verification-otp", (route) => route.fulfill({ json: { success: true } }));
  await page.goto("/sign-in");
  await clicked(
    page,
    async () => {
      await page.getByLabel(en.email).fill(PERSON);
      await page.getByRole("button", { name: en.sendCode }).click({ timeout: 2000 });
    },
    () => expect(page.getByLabel(en.code, { exact: true })).toBeVisible({ timeout: 4000 }),
  );
  await page.getByLabel(en.code, { exact: true }).fill("000000");
  await page.getByRole("button", { name: en.checkCode, exact: true }).click();
  await expect(page.getByText(en.wrongCode)).toBeVisible();
});

test("a date reads the same from the server and the browser, in the zone the browser reported, and the theme holds", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, timezoneId: "Asia/Tokyo" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (m) => void (m.type() === "error" && errors.push(m.text())));
  await page.goto("/");
  // The first visit has no zone yet: UTC on both sides. The script in the head has reported the browser's for the next one.
  await expect(page.getByTestId("client-date")).toHaveText("Dec 3, 2026, 18:14");
  await page.reload();
  await expect(page.getByTestId("zone")).toHaveText("Asia/Tokyo");
  await expect(page.getByTestId("server-date")).toHaveText("Dec 4, 2026, 03:14");
  await expect(page.getByTestId("client-date")).toHaveText("Dec 4, 2026, 03:14");
  expect(errors.filter((e) => /hydrat/i.test(e))).toEqual([]);

  await expect(async () => {
    await page.getByLabel("Theme").selectOption("dark", { timeout: 1000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark", { timeout: 1000 });
  }).toPass();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByLabel("Theme")).toHaveValue("dark");
  await context.close();
});

test("the time zone a person chooses wins over the browser's, on every device, until they go back to the device's", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, timezoneId: "Europe/Berlin" });
  const page = await context.newPage();
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(PERSON)}&next=/`);
  await page.reload();
  await expect(page.getByTestId("zone")).toHaveText("Europe/Berlin");
  await page.goto("/account");
  const zone = page.getByLabel(en.timeZone);
  await clicked(
    page,
    async () => {
      await zone.selectOption("America/New_York", { timeout: 2000 });
      await page.getByRole("button", { name: en.timeZoneSave }).click({ timeout: 2000 });
    },
    () => expect(page.getByRole("status").filter({ hasText: en.saved })).toBeVisible({ timeout: 4000 }),
  );
  await page.goto("/");
  await expect(page.getByTestId("zone")).toHaveText("America/New_York");
  await expect(page.getByTestId("client-date")).toHaveText("Dec 3, 2026, 13:14");

  await page.goto("/account");
  await expect(zone).toHaveValue("America/New_York");
  await expect(zone.locator("option").first()).toHaveText(en.timeZoneDevice("Europe/Berlin"));
  await clicked(
    page,
    async () => {
      await zone.selectOption("", { timeout: 2000 });
      await page.getByRole("button", { name: en.timeZoneSave }).click({ timeout: 2000 });
    },
    () => expect(page.getByRole("status").filter({ hasText: en.saved })).toBeVisible({ timeout: 4000 }),
  );
  await page.goto("/");
  await expect(page.getByTestId("zone")).toHaveText("Europe/Berlin");
  await context.close();
});
