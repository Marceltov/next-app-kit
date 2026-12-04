# 6. Display settings, one date format, and a time zone per person on their Better Auth user

Date: 2026-12-03. Status: accepted (Marcel Bruckner). Moves "settings" out of "Not moved" in ADR 0003 for the display settings; widens what `next-app-kit-ui` takes from the kit (ADR 0004).

## Context

Every app shows dates and has a light and a dark look, and each built the same pieces: a `tz` cookie the browser reports its zone in, a `theme` cookie, a server function reading both, and a date formatter with a few lengths that writes the same on the server and in the browser (Spanwire's `components/theme.ts` and `components/dates.ts`). The account cards wrote their dates a third way, with the zone and format passed in by hand (#34). A person travelling, or reading a mail the server wrote without a browser, needs a zone that is theirs, not their device's (#37).

## Decision

- `next-app-kit/display` holds the cookies, `ZONE_SCRIPT`, `display(headers, auth?)` (theme, and the zone: the person's choice, else the browser's report, else UTC; zones checked with Intl), the zone list (`Intl.supportedValuesOf`), and one formatter: `stamp(lang, zone, length, format)` with the lengths `short`, `long`, `clock` and `tick`. An app sets its `DateFormat` once (`hourCycle`, or its own options for a length). The language stays the app's: the kit has no language handling of its own beyond the sign-in mail.
- `next-app-kit-ui` holds `<DisplaySettings>` (the root layout's values for every client component, `useDates`), `setTheme` for the app's theme menu, and the Profile card's time zone field. `AccountLook` takes the zone and format from `<DisplaySettings>`; its `timeZone` and `dateFormat` props stay and win. The theme menu's look stays the app's.
- `next-app-kit/display` imports nothing at run time but its own files, so `next-app-kit-ui` may import it (the one part it takes more than types from), and so may an app's client components. A test pins both.
- **The person's zone is a field of their Better Auth user, `timeZone`**, through Sesamcp's `userFields` (0.5.0, its ADR 0010). The app passes the kit's `TIME_ZONE_FIELD` to `openAuth`; Better Auth adds the column to an existing auth.sqlite at start. The field is not `input`: Better Auth's update-user endpoint doesn't take it, and only the kit's `saveTimeZone` writes it, after Intl has checked the zone. The Profile card saves it through that server action of the app, like the token actions. `display()` reads it from the session's user, so it needs no lookup of its own.

## Options for the person's zone

1. A Better Auth additional field on `user` (chosen): it comes with the session and goes with the account. Sesamcp's `openAuth` took no user fields; Sesamcp 0.5.0 added `userFields` for it, so any field an app wants is possible, not only this one.
2. A table of the kit's own in auth.sqlite: no change outside the kit, but the kit would write to Sesamcp's database beside it, count its own schema in its `user_version`, and look the zone up apart from the session.
3. A table in the app's own database: every app would carry the migration, and `display()` would need the app's database as well as `auth`.

## Consequences

- Good: the zone comes with the session `display()` asks for anyway, and goes with the account.
- Good: an app's `theme.ts` and `dates.ts` shrink to its format (one line) and its theme menu's look; the account cards write dates as the rest of the page; a person's zone holds on every device and for what the server writes without a browser (`chosenTimeZone(auth, userId)`).
- Good: the server and the browser format with the same options and the same zone, so a page hydrates without a mismatch (amended: the same options are not enough, as Safari's ICU joins a date and a time with "at" where Node's writes a comma, and spaces "PM" with U+202F; `stamp` writes the date and the time apart and joins them with plain spaces); the zone list on the Profile card is the browser's, filled in after hydration, so it can't differ either.
- Bad: an app must pass `TIME_ZONE_FIELD` to `openAuth` (and to `freshAuth` in its tests); without it `chosenTimeZone` is null and `saveTimeZone` throws, naming the field.
- Bad: `display()` asks for the session when given `auth`; a page that also calls `accountData` asks twice.
- Bad: a zone the server's Intl knows but an older browser's doesn't is written in UTC in that browser.
