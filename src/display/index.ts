// next-app-kit/display: what every app shows the same way. The theme and the time zone a page renders with, the script the browser reports its
// zone with, a person's own zone, and one way to write dates in either. It imports no server module and no Next.js, so a
// client component may take the formatter and the zone list from here.
export { dateOptions, stamp, type DateFormat, type DateLength, type Stamp } from "./format.js";
export { chosenTimeZone, display, keepTimeZone, TIME_ZONE_FIELD } from "./server.js";
export {
  COOKIE_SECONDS,
  cookieOf,
  displayOfCookies,
  isTimeZone,
  resolveTimeZone,
  THEME_COOKIE,
  themeAttribute,
  themeOf,
  timeZones,
  ZONE_COOKIE,
  ZONE_SCRIPT,
  type Display,
  type Theme,
} from "./settings.js";
