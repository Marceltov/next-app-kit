# 6. Display settings, one date format, and a time zone per person in a table of the kit's own

Date: 2026-12-03. Status: proposed. Moves "settings" out of "Not moved" in ADR 0003 for the display settings; widens what `next-app-kit-ui` takes from the kit (ADR 0004).

## Context

Every app shows dates and has a light and a dark look, and each built the same pieces: a `tz` cookie the browser reports its zone in, a `theme` cookie, a server function reading both, and a date formatter with a few lengths that writes the same on the server and in the browser (Spanwire's `components/theme.ts` and `components/dates.ts`). The account cards wrote their dates a third way, with the zone and format passed in by hand (#34). A person travelling, or reading a mail the server wrote without a browser, needs a zone that is theirs, not their device's (#37).

## Decision

- `next-app-kit/display` holds the cookies, `ZONE_SCRIPT`, `display(headers, auth?)` (theme, and the zone: the person's choice, else the browser's report, else UTC; zones checked with Intl), the zone list (`Intl.supportedValuesOf`), and one formatter: `stamp(lang, zone, length, format)` with the lengths `short`, `long`, `clock` and `tick`. An app sets its `DateFormat` once (`hourCycle`, or its own options for a length). The language stays the app's: the kit has no language handling of its own beyond the sign-in mail.
- `next-app-kit-ui` holds `<DisplaySettings>` (the root layout's values for every client component, `useDates`), `setTheme` for the app's theme menu, and the Profile card's time zone field. `AccountLook` takes the zone and format from `<DisplaySettings>`; its `timeZone` and `dateFormat` props stay and win. The theme menu's look stays the app's.
- `next-app-kit/display` imports nothing at run time but its own files and the migrations runner, so `next-app-kit-ui` may import it (the one part it takes more than types from), and so may an app's client components. A test pins both.
- **The person's zone is a row in a table of the kit's own, `displaySetting`, in auth.sqlite**, one per account (`userId` references Better Auth's `user` and goes with it), made by the kit's `migrate` and counted in auth.sqlite's `user_version`, which Better Auth doesn't use. The Profile card saves it through a server action of the app (`saveTimeZone`, like the token actions), not through Better Auth's `updateUser`.

## Options for the person's zone

1. A Better Auth additional field on `user`. Better Auth would carry it in the session and `updateUser` would save it, but Better Auth is opened by Sesamcp's `openAuth`, which takes no user fields: it needs a change and a release of Sesamcp first, and every Sesamcp user would get a field only Next.js apps on the kit use.
2. A table of the kit's own in auth.sqlite (chosen): no change outside the kit, Better Auth's tables stay Sesamcp's, and the row goes with the account.
3. A table in the app's own database: every app would carry the migration, and `display()` would need the app's database as well as `auth`.

## Consequences

- Good: an app's `theme.ts` and `dates.ts` shrink to its format (one line) and its theme menu's look; the account cards write dates as the rest of the page; a person's zone holds on every device and for what the server writes without a browser (`chosenTimeZone(auth, userId)`).
- Good: the server and the browser format with the same options and the same zone, so a page hydrates without a mismatch; the zone list on the Profile card is the browser's, filled in after hydration, so it can't differ either.
- Bad: `display()` asks for the session (one more lookup per page) when given `auth`; a page that already has the session pays it twice.
- Bad: the kit writes to auth.sqlite beside Sesamcp and uses its `user_version`. If Sesamcp ever counts its own schema there, the two must agree first. Moving the zone into a Better Auth field later (option 1) is a migration of these rows.
- Bad: a zone the server's Intl knows but an older browser's doesn't is written in UTC in that browser.
