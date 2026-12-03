"use client";
// The display settings a page was rendered with, for every client component below the root layout: the language, the zone and theme
// from next-app-kit/display's `display()`, and the app's date format. The server and the browser format with the same values, so a date
// reads the same in both and the page hydrates without a mismatch. The account cards take them from here when the app passes none.
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { COOKIE_SECONDS, stamp, THEME_COOKIE, themeOf, type DateFormat, type DateLength, type Display, type Stamp, type Theme } from "next-app-kit/display";

export type DisplayValue = Display & {
  lang: string;
  format: DateFormat;
  /** A writer of one length of date (default `long`) in this page's language, zone and format. */
  dates: (length?: DateLength) => Stamp;
};

const Context = createContext<DisplayValue | null>(null);

/** Around the page, in the root layout: `<DisplaySettings lang={lang} display={await display(await headers(), auth)} format={FORMAT}>`. */
export function DisplaySettings({ lang, display, format = {}, children }: { lang: string; display: Display; format?: DateFormat; children: ReactNode }) {
  const value = useMemo<DisplayValue>(() => {
    const made = new Map<DateLength, Stamp>();
    const dates = (length: DateLength = "long") => {
      let s = made.get(length);
      if (!s) made.set(length, (s = stamp(lang, display.timeZone, length, format)));
      return s;
    };
    return { ...display, lang, format, dates };
  }, [lang, display, format]);
  return <Context value={value}>{children}</Context>;
}

/** The page's display settings; null outside `<DisplaySettings>`. */
export const useDisplaySettings = (): DisplayValue | null => useContext(Context);

/** A writer of one length of date for a client component, in the page's language, zone and format. Needs `<DisplaySettings>` around it. */
export function useDates(length: DateLength = "long"): Stamp {
  const value = useContext(Context);
  if (!value) throw new Error("useDates needs <DisplaySettings> around it");
  return value.dates(length);
}

/**
 * Pins a theme in this browser, from the app's theme menu: the cookie `display()` reads at the next request, and `data-theme` on `<html>`
 * at once (none for the device's, as `themeAttribute` gives the root layout). The menu's look is the app's.
 */
export function setTheme(theme: Theme): void {
  const value = themeOf(theme);
  document.cookie = `${THEME_COOKIE}=${value};path=/;max-age=${COOKIE_SECONDS};samesite=lax`;
  if (value === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = value;
}
