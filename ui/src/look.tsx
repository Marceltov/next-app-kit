"use client";
// How the cards look is the app's: it gives class names, and the cards bring none of their own. The language comes the same way, once,
// around all of them; the time zone and the date format come from <DisplaySettings> (the app's own, for every date of the page), or as
// props that override it. What a server component passes must be plain data; words of the app's own are functions, so they are set in the
// app's "use client" file.
import { createContext, useContext, type ReactNode } from "react";
import { stamp } from "next-app-kit/display";
import { useDisplaySettings } from "./display.js";
import { en, TEXTS, type AccountTexts } from "./texts.js";

/** Class names by what they are for. `heading` is a page's h1, `row` a line of a list, `fields` a form's fields side by side, `stack` the sign-in form; from `dialog` on, a question before something is gone. */
export type Look = Partial<
  Record<
    | "heading"
    | "panel"
    | "title"
    | "intro"
    | "list"
    | "row"
    | "detail"
    | "fields"
    | "label"
    | "field"
    | "button"
    | "primary"
    | "link"
    | "note"
    | "error"
    | "token"
    | "dialog"
    | "body"
    | "actions"
    | "cancel"
    | "confirm"
    | "stack",
    string
  >
>;

/**
 * Inside `<DisplaySettings>`, the cards write dates as the rest of the page does: its `long` length, in its zone and format. `timeZone` and
 * `dateFormat` override that. `dateFormat` is then how the cards write a date: `Intl.DateTimeFormatOptions` over the default
 * `{ dateStyle: "medium", timeStyle: "short" }` (e.g. `{ hourCycle: "h23" }` for a 24-hour clock). Options that name parts of their own
 * (`year`, `hour`, …) replace the two styles, which Intl won't mix with them. The zone is always `timeZone`, else the page's, else UTC.
 */
export type LookProps = { lang: string; timeZone?: string; dateFormat?: Intl.DateTimeFormatOptions; look?: Look; texts?: Partial<AccountTexts> };
type Value = { t: AccountTexts; look: Look; stamp: (iso: string) => string };

const Context = createContext<Value | null>(null);

export function useAccount(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("an account card needs <AccountLook> around it");
  return value;
}

// Intl throws when a style and a part of its own are both given, so an app's parts replace the default styles instead.
const PARTS = ["weekday", "era", "year", "month", "day", "dayPeriod", "hour", "minute", "second", "fractionalSecondDigits", "timeZoneName"] as const;

export function AccountLook({ lang, timeZone, dateFormat, look = {}, texts, children }: LookProps & { children: ReactNode }) {
  const page = useDisplaySettings();
  // The zone is the one the server rendered with, never the browser's own: server and browser would render different times.
  const zone = timeZone ?? page?.timeZone ?? "UTC";
  const value = {
    t: { ...(TEXTS[lang] ?? en), ...texts },
    look,
    stamp: page && !dateFormat ? stamp(lang, zone, "long", page.format) : ownStamp(lang, zone, dateFormat),
  };
  return <Context value={value}>{children}</Context>;
}

// Through the kit's stamp, which writes the same text in every engine, so the cards hydrate in Safari as well.
function ownStamp(lang: string, timeZone: string, dateFormat: Intl.DateTimeFormatOptions = {}) {
  const styles: Intl.DateTimeFormatOptions = PARTS.some((part) => dateFormat[part] !== undefined) ? {} : { dateStyle: "medium", timeStyle: "short" };
  return stamp(lang, timeZone, "long", { lengths: { long: { ...styles, ...dateFormat } } });
}

/** One card: its heading, what it is for, what it holds, and what went wrong. */
export function Card({ id, title, intro, error, children }: { id: string; title: string; intro?: string; error?: string | null; children: ReactNode }) {
  const { look } = useAccount();
  return (
    <section aria-labelledby={id} className={look.panel}>
      <h2 id={id} className={look.title}>
        {title}
      </h2>
      {intro ? <p className={look.intro}>{intro}</p> : null}
      {children}
      {error ? (
        <p role="alert" className={look.error}>
          {error}
        </p>
      ) : null}
    </section>
  );
}

export function Row({ name, detail, children }: { name: string; detail?: string; children: ReactNode }) {
  const { look } = useAccount();
  return (
    <li className={look.row}>
      <span>
        <b>{name}</b> {detail ? <span className={look.detail}>{detail}</span> : null}
      </span>
      {children}
    </li>
  );
}
