// Every date an app shows, written one way: a few lengths, in the viewer's language and time zone. The same options go to Intl on the
// server and in the browser, so a page renders the same text in both and hydrates without a mismatch. The app sets its format once (a
// 24-hour clock, other parts for a length) and passes that one value wherever dates are written.
//   short: in tables and lists, "Dec 3, 19:14" / "3. Dez., 19:14"
//   long:  in sentences and details, "Dec 3, 2026, 19:14" / "3. Dez. 2026, 19:14"
//   clock: a time of today, "19:14"
//   tick:  a live log's time, "19:14:05"
import { isTimeZone } from "./settings.js";

export type DateLength = "short" | "long" | "clock" | "tick";

/**
 * An app's date format, set once. `hourCycle` is `h23` for a 24-hour clock, `h12` for AM and PM; without it the language decides (English
 * gets AM and PM). `lengths` replaces the kit's options of a length (the zone is never taken from them). Plain data, so a server component
 * can pass it to a client one.
 */
export type DateFormat = { hourCycle?: "h12" | "h23"; lengths?: Partial<Record<DateLength, Intl.DateTimeFormatOptions>> };

/** Writes one date; takes what a database or JSON holds (an ISO string, milliseconds) or a Date. */
export type Stamp = (at: string | number | Date) => string;

const CLOCK = { hour: "2-digit", minute: "2-digit" } as const;
const LENGTHS: Record<DateLength, Intl.DateTimeFormatOptions> = {
  short: { month: "short", day: "numeric", ...CLOCK },
  long: { year: "numeric", month: "short", day: "numeric", ...CLOCK },
  clock: CLOCK,
  tick: { ...CLOCK, second: "2-digit" },
};

/** The Intl options of one length in the app's format, without a zone. */
export function dateOptions(length: DateLength, format: DateFormat = {}): Intl.DateTimeFormatOptions {
  const options = { ...(format.lengths?.[length] ?? LENGTHS[length]) };
  delete options.timeZone;
  return format.hourCycle ? { ...options, hourCycle: format.hourCycle } : options;
}

/**
 * A writer of one length of date in a language and a time zone. Make it once per page or list, not per date: Intl's setup is the cost. A
 * zone this Intl doesn't know (a browser older than the server) is written in UTC rather than breaking the page.
 */
export function stamp(lang: string, timeZone: string, length: DateLength = "long", format: DateFormat = {}): Stamp {
  const f = new Intl.DateTimeFormat(lang, { ...dateOptions(length, format), timeZone: isTimeZone(timeZone) ? timeZone : "UTC" });
  return (at) => f.format(at instanceof Date ? at : new Date(at));
}
