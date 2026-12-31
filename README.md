# next-app-kit

Sign-in, API tokens, the MCP endpoint and its OAuth, REST with its OpenAPI document, migrations and multipart uploads for Next.js apps: the infrastructure each of [Marceltov](https://github.com/Marceltov)'s apps carried as its own copy, extracted from [noticebox](https://github.com/noticebox/noticebox) so it lives once. Sign-in, API tokens, MCP and the testing helpers are [SesaMCP](https://github.com/Marceltov/sesamcp) (`sesamcp` on this package, re-exported under the same names); REST, multipart, files, migrations and the Next.js handlers are here.

Licence: AGPL-3.0, because it is built on SesaMCP; releases before 0.3.0 stay Apache-2.0.

## What is in it

One entry point per part; only `next-app-kit/next` imports Next.js.

| Entry point               | What it holds                                                                                                                                                                                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next-app-kit/signin`     | Better Auth in its own `auth.sqlite`: the allowlist, a code or link by email, passkeys, OIDC providers, the OAuth server for MCP clients and scripts (`signInFromEnv`, `openAuth`, `personOf`, `stillAllowed`, `signInMethods`, `refusedSignIn`)                                               |
| `next-app-kit/tokens`     | API tokens, hashed, scoped `read` or `read+write`, 90 days by default and at most 365 (`createApiToken`, `listApiTokens`, `revokeApiToken`, `restCaller`)                                                                                                                                      |
| `next-app-kit/account`    | What a person's own page shows, in one call, and what its cards do (`accountData`, `createToken`, `revokeToken`, `endConnection`); the sign-in and consent pages' logic and the sign-in mail (`signInView`, `consentView`, `mailTexts`)                                                        |
| `next-app-kit/display`    | The theme and the time zone a page renders with, a person's own zone, and one way to write dates on the server and in the browser (`display`, `ZONE_SCRIPT`, `stamp`, `DateFormat`, `TIME_ZONE_FIELD`, `chosenTimeZone`, `timeZones`, `themeAttribute`); [Display settings](#display-settings) |
| `next-app-kit-ui`         | A package of its own: the account page's cards and the sign-in form, React client components in the app's look (`AccountLook`, `Profile`, `Passkeys`, `Sessions`, `Assistants`, `Tokens`, `SignInPage`, `ConsentPage`, `authClient`, `DisplaySettings`, `useDates`, `setTheme`)                |
| `next-app-kit/mcp`        | The MCP endpoint (Streamable HTTP, POST only): origin and token checks, tools whose results carry `guidance: string[]`, connected clients (`defineTool`, `refuse`, `mcpRoute`, `connections`, `revokeConnection`)                                                                              |
| `next-app-kit/rest`       | The REST route table under `/api/v1`, or under a prefix of the app's with its own callers, and its OpenAPI document; every operation mirrors a tool or names why not (`Op`, `fail`, `restRoute`, `ownRestRoute`, `openApiDocument`, `checkOpsMirrorTools`)                                     |
| `next-app-kit/multipart`  | Multipart uploads into a temporary folder, each file field by its own rule, every problem listed (`readMultipart`, `MultipartError`)                                                                                                                                                           |
| `next-app-kit/files`      | Files of an app's records, stored in chunks in the app's SQLite and served safely (`FileStore`, `fileRoute`, `signedFileUrl`), or on disk (`diskResponse`)                                                                                                                                     |
| `next-app-kit/migrations` | The migrations runner (`migrate`)                                                                                                                                                                                                                                                              |
| `next-app-kit/next`       | The route handlers (`authHandler`, `wellKnownHandlers`, `mcpHandler`, `restHandler`, `ownRestHandler`, `healthHandler`, `switchHandler`), and who a page is for (`pagePerson`)                                                                                                                 |
| `next-app-kit/database`   | An app's SQLite database: kysely over better-sqlite3, WAL, foreign keys, migrated (`openDatabase`)                                                                                                                                                                                             |
| `next-app-kit/outcome`    | What a refusable domain function returns, its transaction, and the refusal as REST's reply or a tool's (`Outcome`, `mutation`, `answer`, `refused`)                                                                                                                                            |
| `next-app-kit/mail`       | The app's own mail over SMTP (`smtpSender`)                                                                                                                                                                                                                                                    |
| `next-app-kit/openapi`    | Writes or checks the committed openapi.json; needs the app's vite and prettier (`openApiFile`)                                                                                                                                                                                                 |
| `next-app-kit/entrypoint` | Gives up root before the server starts (`dropRoot`)                                                                                                                                                                                                                                            |
| `next-app-kit/image`      | What next.config.ts needs for a standalone image (`SERVER_EXTERNAL`, `IMAGE_FILES`)                                                                                                                                                                                                            |
| `next-app-kit/uploads`    | Files for a tool by URL: `create_upload`, then `curl -T` (`Uploads`, `createUploadTool`, `uploadOwner`); its route is `uploadHandler` in `next-app-kit/next`                                                                                                                                   |
| `next-app-kit/testing`    | Signing in for tests and end-to-end runs, calling a tool, checking the peers (`freshAuth`, `signedInCookie`, `testSignInRoute`, `callTool`, `checkPeers`)                                                                                                                                      |

## Install

Not on npm. Each [release](https://github.com/Marceltov/next-app-kit/releases) carries the package as `npm pack` makes it (`dist/` included; GitHub's archive of a tag has no `dist/`). Install it by its URL, with the peers at the versions the kit's `package.json` names; no git or SSH key is needed in CI, and the lockfile pins its hash:

```sh
VERSION=X.Y.Z # the newest release
BASE=https://github.com/Marceltov/next-app-kit/releases/download/v$VERSION
npm install --save-exact $BASE/next-app-kit-$VERSION.tgz $BASE/next-app-kit-ui-$VERSION.tgz
```

Both are always at the same version: `next-app-kit` is the server part, `next-app-kit-ui` the pages' components ([The account page](#the-account-page)).

## Settings

An app passes its prefix (`UPLOAD`, `NOTICEBOX`, …) and the kit reads only `<PREFIX>_*`, plus `PUBLIC_URL`, `PORT` and `NODE_ENV`; the app passes where `auth.sqlite` lives (in its `DATA_DIR`). `signInFromEnv` checks the settings at start and names what is missing.

| Variable                                                                | What it does                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_URL`                                                            | The app's public URL, which sign-in links, OAuth metadata and MCP tokens name. Required (outside a dev user).                                                                                                                                                                                     |
| `<PREFIX>_SECRET`                                                       | Better Auth's secret, at least 32 characters (`openssl rand -base64 48`). Required (outside a dev user).                                                                                                                                                                                          |
| `<PREFIX>_ALLOWED_EMAILS`                                               | Who may sign in: addresses and `@domain` entries, comma-separated. Empty means nobody. An address taken off the list loses its sessions and grants at the next start.                                                                                                                             |
| `<PREFIX>_SMTP_URL`, `<PREFIX>_SMTP_FROM`                               | Sign-in by email (a code; in the browser also a link). Without SMTP, a provider is needed.                                                                                                                                                                                                        |
| `<PREFIX>_OIDC_<NAME>_CLIENT_ID`, `_CLIENT_SECRET`, `_ISSUER`, `_LABEL` | A sign-in provider. `GITHUB`, `GOOGLE` and `APPLE` are built in (no issuer); any other name is an OIDC provider and needs `_ISSUER`, the discovery base.                                                                                                                                          |
| `<PREFIX>_DEV_USER`                                                     | Development only: everyone reaching the app is this person, on pages that pass `signIn.devUser` to `personOf`. Refused under `NODE_ENV=production`. The dev user is no Better Auth user (its id is `dev:<address>`): it has no API tokens, passkeys or MCP connections.                           |
| `<PREFIX>_E2E`                                                          | `1` turns the test sign-in route on, outside production only (`next-app-kit/testing`).                                                                                                                                                                                                            |
| `PORT`                                                                  | **Must be the port the app really listens on** (default 3000). /mcp and /api/v1 check OAuth access tokens against the app's own JWKS at `http://127.0.0.1:$PORT/api/auth/jwks`; with the wrong port, every /mcp call and every REST call with an OAuth token answers 401 (API tokens still work). |

## Wiring an app

[`examples/minimal`](examples/minimal) is the smallest app on the kit; copy from it:

1. `backend/app.ts`: the runtime. `signInFromEnv` with the app's prefix, `openAuth` with the API token prefix and the sign-in mail's texts (`texts`, one set per language; [The sign-in mail's language](#the-sign-in-mails-language)), the tools (`defineTool`) and the operations that mirror them (`Op`), the `log` function (pino in an app), all opened once at the first request. The MCP context (`McpContext`) and the REST app (`RestApp`) both take `log`: a tool that throws is logged as `mcp <tool>: <message>` and its client gets only `internal error` (a `refuse(…)` is no error: its message reaches the client and nothing is logged).
   An app that keeps its runtime on `globalThis` (so Next's dev server, which reloads modules, opens the database once) and opens it from more than one bundle (an `instrumentation.ts` as well as the routes) lists the kit in `next.config.ts`'s `serverExternalPackages`: the kit knows an `Auth` that `openAuth` made by a module-level map, and a copy of the kit bundled into each route would not know an `Auth` another copy made (`this Auth was not made by openAuth`).
2. The route files in [Route files](#route-files), one line each.
3. The sign-in page ([The sign-in page](#the-sign-in-page)), the consent page ([The consent page](#the-consent-page)) and the account page, each in the app's frame. What they show comes from `next-app-kit-ui` ([The account page](#the-account-page)).
4. The test sign-in route and the Playwright setup (`app/api/test/sign-in/route.ts`, `playwright.config.ts`, `scripts/absent-in-production.ts`).
5. The app's own migrations in `backend/db/migrations.ts` ([Migrations](#migrations)).

## Moving an app onto the kit

For an app that has sign-in, tokens, MCP or pages of its own. Each step works by itself and can be its own pull request; only the fourth changes stored data.

1. **Install** both packages and the peers at the kit's versions; call `checkPeers()` in a unit test. No `legacy-peer-deps`.
2. **`next.config.ts`:** `serverExternalPackages: SERVER_EXTERNAL` if the runtime is opened from more than one bundle, and `outputFileTracingIncludes: { "*": IMAGE_FILES }` for a standalone image (both from `next-app-kit/image`). `next-app-kit-ui` is in neither.
3. **Settings:** the kit reads `<PREFIX>_*` ([Settings](#settings)). Rename the app's own variables to these, in `.env.example` and on the server, in the same deploy.
4. **Data:** `auth.sqlite` is the kit's. If the app already used Better Auth with the same secret and cookie, people and sessions stay; keep a fixture of the old file in a test that opens it and finds the person and their session. API tokens of the app's own making are not carried over: make them again. The app's tables move to `migrate` with a baseline equal to what its old migrations ended at.
5. **Route files:** one line each ([Route files](#route-files)); delete the app's handlers.
6. **Look:** one file with a `Look` object: class names by what they are for. With Tailwind the classes must stand there in full, in a file Tailwind scans; it doesn't scan the kit.

   ```ts
   import type { Look } from "next-app-kit-ui";
   export const ACCOUNT_LOOK: Look = {
     panel: "card p-5",
     title: "text-lg font-semibold",
     field: "input",
     button: "btn",
     primary: "btn btn-primary",
     error: "text-red-700",
   };
   ```

7. **Pages:** the sign-in, consent and account page as in `examples/minimal`, inside the app's frame; delete the app's forms, auth client, mail texts and words. An app's own cards stand beside the kit's and may use `Card`.
8. **Tests:** delete those of what moved, the kit has them. Keep the settings, the tools behind a real token, and one run through every signed-in page **with a session older than a day**:

   ```ts
   const cookie = await signedInCookie(auth, "ada@example.com");
   const { adapter } = await auth.$context;
   const user = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!.user;
   const update = { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) };
   await adapter.updateMany({ model: "session", where: [{ field: "userId", value: user.id }], update });
   // The page that asks accountData opens, although Better Auth refuses some calls now (SESSION_NOT_FRESH).
   ```

9. **Deploy:** back up both databases, rehearse on a copy of them with the new image and no network, open the pages signed in there, then deploy ([Deploying with Docker Compose](https://engineering-conventions.marceltov.de/repo-setup/deployment/)).

What the app needs and the kit doesn't have becomes an issue or a pull request here, not a patch in the app.

## Peers move together

Better Auth and its plugins (`@better-auth/*`, `@better-auth/core` included), the MCP SDK, better-sqlite3, kysely, zod, nodemailer and (for `next-app-kit/next` only) Next.js are peer dependencies at exact versions. An app installs the same versions; upgrading one of them alone fails the install instead of running two copies. They are upgraded here first, in one release, then in the apps, together.

npm's refusal is the guard, and an app's `legacy-peer-deps=true` (in `.npmrc` or the environment) switches it off: then two copies run side by side and break quietly. So an app must not set `legacy-peer-deps`, and calls `checkPeers()` from `next-app-kit/testing` in one unit test; it compares each peer installed in the app's `node_modules` (found as Node finds it) with the kit's exact version and throws naming every mismatch and every missing peer (an optional peer, `next`, may be absent):

```ts
import { checkPeers } from "next-app-kit/testing";
import { test } from "vitest";

test("next-app-kit's peers are at its versions", () => checkPeers());
```

The example runs it as `npm run test:peers`.

Dependabot groups the peers into one pull request. If it bumps the `devDependencies` but not the exact `peerDependencies` beside them, `src/package.test.ts` fails and the bump is finished by hand: the peer version, and the same version in `examples/minimal/package.json` (whose peers Dependabot leaves alone), in the same pull request.

## Known gaps

- A tool's result is its structured content and nothing else: it can't carry extra content blocks (an image, a resource) yet. noticebox's `get_file` needs that before noticebox can adopt the kit.
- `callTool` lives in `next-app-kit/testing`, not `next-app-kit/mcp`: it runs a tool without a token, so only tests use it.

## Migrations

Apps keep their migration list in `backend/db/migrations.ts` and run it with the kit's `migrate` from `next-app-kit/migrations`.

## Route files

`next-app-kit/next` holds the route handlers; each route file of an app is one line over its own runtime (`examples/minimal/backend/app.ts`). Each handler takes a getter, asked at the first request (so `next build` opens no database) and only once, unless it threw:

| Route file                                                        | Export                                                                                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/api/auth/[...all]/route.ts`                                  | `export const { GET, POST } = authHandler(auth)`                                                                                                              |
| `app/.well-known/oauth-authorization-server/[...issuer]/route.ts` | `export const GET = wellKnownHandlers(auth).authorizationServer`                                                                                              |
| `app/.well-known/openid-configuration/[...issuer]/route.ts`       | `export const GET = wellKnownHandlers(auth).openidConfiguration`                                                                                              |
| `app/.well-known/oauth-protected-resource/[...path]/route.ts`     | `export const GET = wellKnownHandlers(auth).protectedResource` (of `/api/v1` and `/mcp`)                                                                      |
| `app/mcp/route.ts`                                                | `export const { POST, GET, DELETE } = mcpHandler(async () => (await app()).mcp)`                                                                              |
| `app/api/v1/[...path]/route.ts`                                   | `export const { GET, POST, PUT, PATCH, DELETE } = restHandler(async () => (await app()).rest)`                                                                |
| `app/<prefix>/[...path]/route.ts`, such as `app/agent/v1/…`       | `export const { GET, POST, PUT, PATCH, DELETE } = ownRestHandler(async () => (await app()).agentRest)` ([Callers of the app's own](#callers-of-the-apps-own)) |
| `app/api/test/sign-in/route.ts`                                   | `export const GET = testSignInRoute("PREFIX", auth)` (from `next-app-kit/testing`)                                                                            |

## The sign-in page

`signInView` (`next-app-kit/account`) and `<SignInPage>` (`next-app-kit-ui`) are the page and keep the contract below; the frame around them is the app's ([The account page](#the-account-page)), at the path it gives `openAuth` as `pages.signIn` (default `/login`; the consent page is `pages.consent`, default `/consent`). The kit and Better Auth send people there and expect it to keep this contract:

- **It carries `?next=`.** Whoever sends someone to the sign-in page names where they were going as `?next=<path>`: the app's own pages, the consent page when nobody is signed in, a failed sign-in link (`<signIn>?next=…&error=…`). The page passes `safeNext(next)` (a path of this app, `/` otherwise) as each method's `callbackURL`, and the sign-in link in the mail opens the `next` of the page it was asked from (read off the `Referer`), so the page is served at the URL that carries it. During an MCP client's or a script's OAuth sign-in, Better Auth sends the browser here with its signed query instead; the auth client carries it along (below) and the sign-in's answer names where to go next (the consent page).
- **What it offers** is `signInMethods(signIn)`: `email` (a code by mail, in the browser also a link: `authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" })`, then `authClient.signIn.emailOtp({ email, otp })`), `passkey` (`authClient.signIn.passkey()`) and a button per provider (`authClient.signIn.social({ provider: id, … })`, the built-in GitHub, Google and Apple and the OIDC ones from `<PREFIX>_OIDC_<NAME>_*` alike).
- **Each provider's `errorCallbackURL` carries `provider=<id>`** (and `next`): `${signInPage}?provider=${id}&next=${encodeURIComponent(next)}`. A provider's refusal comes back to it as `?error=`, and `refusedSignIn(query, signIn)` turns the query into what the page may show: `{ provider, code }` with the provider's label (only a provider of this instance) and an OAuth-shaped code (`unknown_error` otherwise); `error_description` is never shown. The kit has already logged the refusal with the provider's name.
- **A code that could not be mailed is an error, not "sent".** `sendVerificationOtp` answers 502 with `code: "MAIL_NOT_SENT"` (`MAIL_NOT_SENT` from `next-app-kit/signin`) when the mail server refused or could not be reached, and 400 `EMAIL_SIGN_IN_OFF` on an instance that mails nothing; the page shows its own words for it instead of asking for the code. An address not on the allowlist gets the answer a listed one would get at that moment (nothing is mailed to it): "sent" while mail goes out, and `MAIL_NOT_SENT` from a failed send until the next one succeeds, so the answer never tells who may sign in. The kit logs each failure once, at error level, without the address.
- **The auth client has these plugins:** `emailOTPClient()` (`better-auth/client/plugins`), `passkeyClient()` (`@better-auth/passkey/client`) and `oauthProviderClient()` (`@better-auth/oauth-provider/client`). The last carries an MCP client's signed query along with every request from the page, which is how the kit tells an MCP or script sign-in apart: without it, such a sign-in mails a link as well as the code, and the authorize step does not continue after it. OIDC providers need no client plugin of their own in Better Auth 1.7 (there is no `genericOAuthClient`): `signIn.social` takes their ids. `authClient` from `next-app-kit-ui` is that client.

## The account page

`next-app-kit-ui` is installed beside the kit ([Install](#install)). Never list it in `serverExternalPackages`: its components must be bundled (ADR 0004). The page is a server component that asks `accountData(headers, auth)` (null without a session) and lays the cards out inside `<AccountLook lang look texts>`:

- `look` gives class names by what they are for (`panel`, `title`, `field`, `button`, …); the cards bring none.
- Inside `<DisplaySettings>` ([Display settings](#display-settings)) the cards write dates as the rest of the page: its `long` length, in its zone and format. `timeZone` and `dateFormat` override that, as they did before: `timeZone` is the zone of every date on the cards (the page's, else UTC, without it). `dateFormat` is then how they are written: `Intl.DateTimeFormatOptions` over the default `{ dateStyle: "medium", timeStyle: "short" }`, so `dateFormat={{ hourCycle: "h23" }}` gives "Dec 3, 2026, 19:47" in English. Options that name parts of their own (`year`, `hour`, …) replace the two styles, which Intl won't mix with them; a `timeZone` in it is not used.
- `lang` is `de` or `en`. `texts` puts an app's own words over any of them; functions can't cross from a server component, so an app that uses it wraps `AccountLook` in a "use client" file.
- `actions` are server actions of the app: `createToken`, `revokeToken`, `endConnection` and `saveTimeZone`, each one call into `next-app-kit/account` followed by `revalidatePath`, and `refresh`, which only revalidates. `saveTimeZone` is optional: with it, the Profile card has a "Time zone" field (the device's by default, or one of Intl's zones).

[`app/account`](examples/minimal/app/account) and [`app/sign-in`](examples/minimal/app/sign-in) are the whole of it.

## Display settings

`next-app-kit/display` and `next-app-kit-ui` hold what every app shows the same way: the theme (light, dark or the device's, in a `theme` cookie), the time zone of its dates, and one way to write them ([ADR 0006](docs/adr/0006-display-settings-and-a-time-zone-per-person.md)). The language stays the app's.

- **The zone** is the person's choice (the Profile card's "Time zone", a `timeZone` field of their Better Auth user, so it holds on every device), else the zone their browser reported (`ZONE_SCRIPT` in the page's head writes it into a `tz` cookie for the next request), else UTC. A zone Intl doesn't know is passed over. `display(headers, auth)` returns `{ timeZone, theme }` for the request; without `auth` only the cookies count. For what the server writes without a request (a mail), `chosenTimeZone(auth, userId)` is the person's choice or null.
- **Dates** are written by `stamp(lang, timeZone, length, format)` in four lengths: `short` ("Dec 3, 19:14" / "3. Dez., 19:14", for lists), `long` ("Dec 3, 2026, 19:14" / "3. Dez. 2026, 19:14"), `clock` ("19:14") and `tick` ("19:14:05"). The app sets its `DateFormat` once: `{ hourCycle: "h23" }` for a 24-hour clock (without it the language decides), and `lengths` for its own options of a length. The server and the browser format with the same options and zone, and `stamp` writes the date and the time apart and joins them itself with plain spaces, since engines join and space them their own way (Safari's "Dec 3, 2026 at 19:14"); so a page hydrates without a mismatch in every browser.
- **The theme menu** is the app's own, in its look; it calls `setTheme(theme)` (`next-app-kit-ui`), which writes the cookie and sets `data-theme` on `<html>` at once (none for the device's, so the CSS follows `prefers-color-scheme`).

The person's zone needs the field on the user: pass `TIME_ZONE_FIELD` to `openAuth` (and to `freshAuth` in tests), beside any fields of the app's own. Better Auth adds the column to an existing `auth.sqlite` at the next start. The person can't set it through Better Auth's update-user endpoint; only `saveTimeZone` writes it, after Intl has checked the zone.

```ts
const auth = await openAuth(signIn, { apiTokenPrefix: "min_", texts, userFields: { ...TIME_ZONE_FIELD } });
```

The root layout, once:

```tsx
// app/display.ts
export const FORMAT: DateFormat = { hourCycle: "h23" };

// app/layout.tsx (app/[lang]/layout.tsx with a language in the path)
const settings = await display(await headers(), await auth());
return (
  <html lang={lang} data-theme={themeAttribute(settings.theme)}>
    <head>
      <script dangerouslySetInnerHTML={{ __html: ZONE_SCRIPT }} />
    </head>
    <body>
      <DisplaySettings lang={lang} display={settings} format={FORMAT}>
        {children}
      </DisplaySettings>
    </body>
  </html>
);
```

A client component writes a date with `useDates("short")(at)`, and reads the theme for its menu from `useDisplaySettings()`. A server component writes one with `stamp(lang, (await display(h, auth)).timeZone, "short", FORMAT)(at)`. The account page passes no zone or format any more, only `saveTimeZone` among its actions. [`examples/minimal`](examples/minimal) has all of it.

## The sign-in mail's language

`mailTexts(appName)` (`next-app-kit/account`) is the mail in English and German; an app may pass its own. The sign-in mail is written in one of the languages of `openAuth`'s `texts` (the first is the fallback). By default the kit picks it from the `Accept-Language` of the request that asked for the code (`mailLanguage`). An app with a language switch passes its own pick as `languageOf(headers)`, the same function its pages use, so the mail speaks the language the sign-in page did:

```ts
const auth = await openAuth(signIn, { apiTokenPrefix: "upl_", texts: { en, de }, pages: { signIn: "/signin" }, languageOf: languageFrom });
```

`languageOf` gets the request's headers (its cookies included) and returns a key of `texts`; anything else gets the first.

## The consent page

Better Auth sends the signed-in person to `pages.consent` (default `/consent`) with the client in a signed query. `consentView(headers, query, { auth, signInPage })` answers where the request goes instead (nobody signed in) or what `<ConsentPage>` shows; [`app/consent/page.tsx`](examples/minimal/app/consent/page.tsx) is the whole page. The dev user can't consent.

## MCP tools and connections

`defineTool({ name, description, input, output, annotations?, handle })` from `next-app-kit/mcp`: `input` is a `z.object` (MCP's input schema is an object's), `output` a `z.object` without `guidance` (the kit adds it), and `handle(input, who)` returns the result with `guidance: string[]`, or `refuse(message, { guidance? })` for a refusal the client should read. A refusal is a tool error: its message is the first content item; its guidance, when given (what is missing, where to add it, what to call then), follows as a second item, `{"guidance": [...]}`, and as `structuredContent: { error, guidance }`. A handler that throws is logged through the context's `log` and answered `internal error`.

A person's connections are the MCP clients and scripts they allowed: `connections(auth, person)` lists them (newest first), and `revokeConnection(auth, person, id)` revokes one of their own (`{ ok: true }`, or `{ ok: false, error: "no such connection" }`). Its refresh tokens go at once, and its access tokens, though signed JWTs that live up to ten minutes, are refused at the next call on /mcp and on /api/v1 alike, since both check the connection at every call. Records name such a caller `<email> via <client>`.

## REST operations

`next-app-kit/rest`'s table is the API's one source. Each `Op<Ctx>` names its `method`, its `path` under /api/v1 with `{params}` (each one described in `params`, the same names: `openApiDocument` throws otherwise), its `query` (a `z.object`) and `body` schemas, its `ok` answer and listed `errors`, and the tool it mirrors (`tool`) or why none can (`noTool`). Its `handle` gets an `Input<Ctx>`, `{ ctx, base, caller, params, query, body, headers }` (the parsed values, the `RestCaller` and the request's headers), and returns a `Reply`, `{ status, body? }` for JSON or `{ status, raw }` for a Response of its own (a file). The caller's `kind` is `token` (an API token) or `oauth` (an OAuth access token for /api/v1); tell them apart by it, not by `actor`. A `Reply` may carry `etag` (a quoted tag, `"<sha256>"`): it goes out as the ETag header, and a GET or HEAD whose `If-None-Match` names it is answered 304 without the body (a write never is) (`ok.etag: true` documents both; a JSON reply with an ETag is `private, no-cache` instead of `no-store`). `etagMatches(ifNoneMatch, etag)` is there for an app's own file routes. `fail(status, message)` is the `Reply` of a refusal, `{ error, code }` with the code from the status (`400 invalid_input`, `403 forbidden`, `404 not_found`, `409 conflict`); a handler that throws answers 500 `internal` and its message is logged as `api <operationId>: <message>`, so it must not carry a secret. An app's tests call `checkOpsMirrorTools(ops, tools)` and compare `openApiDocument(ops, info)` with its committed `openapi.json`.

### Callers of the app's own

An app whose agents, devices or partners hold tokens the app makes itself serves them a table of their own, under a prefix of its own (ADR 0007). It is an `OwnRest`, for `ownRestHandler` in a route file or `ownRestRoute(req, api)` anywhere else:

```ts
type Agent = { id: string; name: string; scope: "read" | "read+write" };

const agentRest: OwnRest<{ agent: Agent }, Agent> = {
  prefix: "/agent/v1",
  check: (token) => agentForToken(token), // an Agent, or null
  ops: AGENT_OPS, // Op<{ agent: Agent }, Agent>[]
  ctxOf: (agent) => ({ agent }),
  base: signIn.baseUrl,
  log,
  openApi: { title: "Agent API", version: "1", bearer: "The agent's token (agt_…)" },
};
```

- **The two kinds of callers never mix.** `check` alone says who a token is, so an API token, an OAuth token or a page's session is nobody under `/agent/v1` unless the app's `check` accepts it; `/api/v1` takes the kit's callers only. An app may have several `OwnRest`, each with its own prefix and check. `/api/v1` and what is below it can't be such a prefix.
- `check` gets the bearer token, not the request, and is not asked when there is none. `null` answers 401, with `WWW-Authenticate: Bearer realm="<base>/agent/v1"` (and `error="invalid_token"` when a token was sent); it points to no OAuth metadata, because the OAuth server issues no token for this API. A `check` that throws answers 500 and is logged as `api <prefix>: the check of a token failed: <message>`, with the token taken out.
- A caller says its `scope`; one with `read` may only GET. The operations get what `check` answered as `caller`. Operations that both tables share are typed `Op<Ctx, OwnCaller>`.
- `<prefix>/openapi.json` is served when `openApi` is given. For the committed file: `openApiDocument(AGENT_OPS, { ...info, base, prefix: "/agent/v1" })`.

## A token from the server

Whoever runs the server can make an API token without a browser: the first one of an app nobody has signed in to yet, or one for a script. It is made in the app's own `auth.sqlite`, from the app's own settings in the environment, only for an address on the allowed list (a person who never signed in is made as their first sign-in would make them), and printed once on stdout:

```sh
docker exec -u 1000 <container> node node_modules/next-app-kit/dist/cli.js token \
  --prefix UPLOAD --token-prefix upl_ --email marcel@example.org --name "site build" --scope read --days 365
```

`--days none` makes one that never expires. In code: `tokenForAddress` from `next-app-kit/tokens`. A Next.js standalone build traces only what the app imports, so an app that wants the command in its image lists `node_modules/next-app-kit/dist/**` in `outputFileTracingIncludes`.

## Cookies and the app's own routes

The kit's /mcp and its REST tables take bearer tokens only, never the session cookie, so a page of another site can't drive them. Better Auth's session cookie is `HttpOnly` and `SameSite=Lax`, and the app's own cookie-authenticated POST routes (server actions, route handlers that change something, such as making a token) rely on that: a cross-site POST arrives without the cookie, so it acts for nobody. Keep it that way: don't change the cookie to `SameSite=None`, and don't change anything on a GET.

## Tests

`next-app-kit/testing`, for an app's tests and its end-to-end run:

- `freshAuth(prefix, options?)`: Better Auth as `openAuth` opens it, with its `auth.sqlite` in a new directory under the test's temporary `DATA_DIR`. Options, all optional: `allowed` (addresses and `@domain` entries; default `["@example.com"]`), `baseUrl` (`PUBLIC_URL`; default `http://localhost:3000`, where nothing listens), `apiTokenPrefix` (default `test_`), `texts` (the sign-in mail; default an English one). Returns `{ auth, signIn, mail, logs }`: the `Auth`, the `SignInSettings` it was opened with, the last sign-in mail to each address (`Map<string, SignInMail>`, with its `code` and `link`) and every line the kit and Better Auth logged (`string[]`).
- `signedInCookie(auth, email)`: signs a person on the allowlist in through Better Auth's server side (creating them on first use) and returns the session cookie as a `cookie` header carries it. An address not on the list, or taken off it since, throws `SignInRefused`; any other failure throws as it is.
- `testSignInRoute(prefix, auth)`: `GET ?email=…&next=/path` signs the browser in, for Playwright against `next dev` (403 for an address the allowlist refuses, 500 for any other failure). It returns a handler only with `<PREFIX>_E2E=1` outside production; under `NODE_ENV=production` it returns `undefined`, so the route file exports no `GET`, and the handler is compiled out of the production build (`examples/minimal` checks both in CI: `npm run test:absent`).
- `callTool(ctx, who, name, input)`: runs one MCP tool as `who`, through the MCP server, without a token.
- `checkRoutesMirrorTools(apiDir, routes, tools)`: throws unless every route handler under `app/api` has an MCP tool or a written reason why not.
- `checkPeers(appDir?)`: throws unless every peer the kit names is installed at its exact version ([Peers move together](#peers-move-together)); `appDir` defaults to the working directory.

## Example

[`examples/minimal`](examples/minimal) is the smallest app on the kit: one tool, the REST operation that mirrors it, the route files above and the consent page. It installs the kit from `../..` as a copy of what the kit ships (`install-links=true`), so build the kit first. CI (job `example`) builds it and runs its Playwright test:

```sh
npm run build && cd examples/minimal && npm ci && npm run test:peers && npm run build && npm run test:absent && npm run test:e2e
```

## Multipart uploads

`readMultipart(req, { files, strict?, fieldBytes?, tmpDir? })` from `next-app-kit/multipart` reads a post with a rule for each file field (`{ label?, types?, maxFiles, maxFileBytes, required? }`; `types` are media types, `image/*` or extensions like `.stl`) and leaves each file in a temporary folder. What is wrong with the files comes back as `problems`, every field at once, each with its `field`, a `code` (`unexpected_field` when `strict` and a file comes for a field without a rule, `too_many`, `wrong_type`, `too_large`, `empty`, `required`) and an English `message` in the field's label, so a form can say all that is wrong in one go. A file of the wrong kind is passed over and the rest read; one file too many, or a file growing past its field's size, stops the post there with the rest never read.

What is wrong with the post as a whole is thrown as a `MultipartError` carrying the status to answer with and its `code`: `too_large` (413: the post past `multipartLimit(opts)`, every file field full plus the text fields, declared or as it arrives, or its text fields past `fieldBytes`, 1 MB by default), `too_many` (too many fields or parts), `not_multipart` and `aborted` (the request broke off or was aborted before its end), all 400 but the first. The folder is removed on every failure; otherwise it is the app's to remove, so call `cleanup()` in a `finally`:

```ts
const upload = await readMultipart(req, { files: { photo: { label: "Photo", types: ["image/*"], maxFiles: 3, maxFileBytes: 10 * 1024 * 1024 } } });
try {
  if (upload.problems.length) return Response.json({ errors: upload.problems.map((p) => p.message) }, { status: 400 });
  // move or read upload.files
} finally {
  await upload.cleanup();
}
```

## Files

`next-app-kit/files` keeps the files that belong to a record (a form's submission, an order) in the app's own database. The tables are the app's: its own migration makes them as `FILES_SCHEMA` says (the kit ships none). Then `new FileStore(db)` on the same `better-sqlite3` connection. Its calls are synchronous, so `add(owner, files)` (the files `readMultipart` left, or bytes) runs inside the transaction that writes the owner, and `remove(owners, { keep? })` inside the one that removes it (`keep` names fields whose files stay). Bytes are kept in 1 MB chunks and read back one at a time.

`fileResponse(store, file, { inline? })` serves one as a download (`application/octet-stream`, `nosniff`, a sandboxing CSP); only PNG, JPEG, GIF, WebP and AVIF are shown inline when asked, never SVG. `signedFileUrl({ secret, purpose, now }, url, id, minutes)` makes a link that works without signing in until it runs out, and `signedFor` checks one: how an MCP tool gives a file out without its bytes passing through the model.

`fileRoute(req, id, { store, signer, allow })` is the whole download route: a signed link that holds, or a request `allow` lets through (usually: someone is signed in), gets the file, `?inline=1` to show a picture. A bad link is 403 and a refused request 401, both before the file is looked up; then 404. Who may have files at all stays the app's, in `allow`:

```ts
// app/files/[id]/route.ts
export const GET = async (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  fileRoute(req, (await params).id, { store: files, signer, allow: async (req) => Boolean(await session(req)) });
```

## Decisions

Why the kit exists, what it was extracted from and what changed on the way: [ADR 0001](docs/adr/0001-shared-infrastructure-lives-once-in-next-app-kit.md). The display settings and where a person's zone is kept: [ADR 0006](docs/adr/0006-display-settings-and-a-time-zone-per-person.md).

## License

[Apache-2.0](LICENSE).
