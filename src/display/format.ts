// Every date an app shows, written one way: a few lengths, in the viewer's language and time zone. The app sets its format once (a 24-hour
// clock, other parts for a length) and passes that one value wherever dates are written. A page renders its dates on the server and again
// in the browser, and the two must write the same text or the page fails to hydrate. The same Intl options are not enough for that: engines
// join a date and a time their own way (Safari's "Dec 3, 2026 at 19:14", Node's "Dec 3, 2026, 19:14") and space "PM" differently (U+202F
// or a space). So the date and the time are written apart and joined here, with plain spaces.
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
  const zone = isTimeZone(timeZone) ? timeZone : "UTC";
  const { date, time } = split(dateOptions(length, format));
  const writers = [date, time].filter((o) => o !== null).map((o) => new Intl.DateTimeFormat(lang, { ...o, timeZone: zone }));
  return (at) => {
    const when = at instanceof Date ? at : new Date(at);
    return writers.map((w) => w.format(when).replace(/[\u202f\u2009\u00a0]/g, " ")).join(", ");
  };
}

const DATE_PARTS = ["weekday", "era", "year", "month", "day", "dateStyle"] as const;
const TIME_PARTS = ["dayPeriod", "hour", "minute", "second", "fractionalSecondDigits", "timeZoneName", "timeStyle"] as const;

/** Intl options cut into the date's and the time's, each null when it has no part; what fits neither (the clock, the calendar) goes to both. */
function split(options: Intl.DateTimeFormatOptions) {
  const date: Record<string, unknown> = {};
  const time: Record<string, unknown> = {};
  let hasDate = false;
  let hasTime = false;
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue;
    const isDate = (DATE_PARTS as readonly string[]).includes(key);
    const isTime = (TIME_PARTS as readonly string[]).includes(key);
    if (!isTime) date[key] = value;
    if (!isDate) time[key] = value;
    hasDate ||= isDate;
    hasTime ||= isTime;
  }
  // Options with no part at all write Intl's default, a date.
  if (!hasDate && !hasTime) return { date: options, time: null };
  return { date: hasDate ? (date as Intl.DateTimeFormatOptions) : null, time: hasTime ? (time as Intl.DateTimeFormatOptions) : null };
}
