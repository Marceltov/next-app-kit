// The app's date format, set once: a 24-hour clock. The root layout gives it to <DisplaySettings>, and server components write dates with
// it too, so a date reads the same wherever it is written.
import type { DateFormat } from "next-app-kit/display";

export const FORMAT: DateFormat = { hourCycle: "h23" };
