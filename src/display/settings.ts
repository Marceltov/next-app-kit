// The display settings every app has, kept per browser in cookies so the server renders them right away: the theme (light, dark, or the
// device's) and the time zone the browser reported. Nothing here needs a server or a browser of its own: the cookies are read from a
// header, the browser's side is a script (the theme's setter is next-app-kit-ui's `setTheme`), and Intl checks a zone the same way in both.

export const THEME_COOKIE = "theme";
export const ZONE_COOKIE = "tz";
export type Theme = "light" | "dark" | "system";

/** What the server renders a page with. Plain data, for a client component too. */
export type Display = { timeZone: string; theme: Theme };

/** Whether Intl knows the zone (an IANA name such as `Europe/Berlin`, or `UTC`). */
export function isTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Every zone a person may choose, sorted: Intl's own list. */
export const timeZones = (): string[] => [...Intl.supportedValuesOf("timeZone")].sort();

/**
 * The zone dates are shown in: the one the person chose, else the one their browser reported, else UTC. A value Intl doesn't know is passed
 * over, so a cookie someone wrote by hand or a zone a newer system knew can't break a page.
 */
export function resolveTimeZone(chosen?: string | null, reported?: string | null): string {
  if (isTimeZone(chosen)) return chosen;
  if (isTimeZone(reported)) return reported;
  return "UTC";
}

/** A theme cookie's value as a theme; anything else is the device's. */
export const themeOf = (value: unknown): Theme => (value === "light" || value === "dark" ? value : "system");

/** One cookie of a `cookie` header, decoded; null without it. */
export function cookieOf(header: string | null | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The settings this browser's cookies hold, without a person's choice: the theme, and the zone it reported (UTC until it has). */
export function displayOfCookies(header: string | null | undefined): Display {
  return { theme: themeOf(cookieOf(header, THEME_COOKIE)), timeZone: resolveTimeZone(null, cookieOf(header, ZONE_COOKIE)) };
}

/** How long the browser keeps the theme and zone cookies, in seconds. */
export const COOKIE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Runs before the page is drawn (`<Script id="time-zone" strategy="beforeInteractive">{ZONE_SCRIPT}</Script>` from next/script in the root layout): tells the server the
 * browser's time zone, for the next request. It writes the cookie only when the zone changed.
 */
export const ZONE_SCRIPT = `try{var z=encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);if(document.cookie.indexOf("${ZONE_COOKIE}="+z)<0)document.cookie="${ZONE_COOKIE}="+z+";path=/;max-age=${COOKIE_SECONDS};samesite=lax"}catch(e){}`;

/** The `data-theme` of `<html>` for a theme: none for the device's, so the app's CSS follows `prefers-color-scheme`. */
export const themeAttribute = (theme: Theme): "light" | "dark" | undefined => (theme === "system" ? undefined : theme);
