// The display settings: the zone a page renders with (the person's choice, the browser's report, UTC), the theme cookie, and one way to
// write dates, the same in each language it is asked for.
import { afterEach, describe, expect, it, vi } from "vitest";
import { freshAuth, signedInCookie } from "sesamcp/testing";
import {
  chosenTimeZone,
  cookieOf,
  dateOptions,
  display,
  displayOfCookies,
  isTimeZone,
  keepTimeZone,
  resolveTimeZone,
  stamp,
  themeAttribute,
  themeOf,
  TIME_ZONE_FIELD,
  timeZones,
  ZONE_SCRIPT,
} from "./index.js";

const AT = "2026-12-03T18:14:05.000Z"; // 19:14:05 in Berlin
const H23 = { hourCycle: "h23" } as const;

describe("the zone", () => {
  it("is the person's choice, else the browser's report, else UTC", () => {
    expect(resolveTimeZone("Asia/Tokyo", "Europe/Berlin")).toBe("Asia/Tokyo");
    expect(resolveTimeZone(null, "Europe/Berlin")).toBe("Europe/Berlin");
    expect(resolveTimeZone(null, null)).toBe("UTC");
  });

  it("passes over a zone Intl doesn't know", () => {
    expect(resolveTimeZone("Mars/Olympus", "Europe/Berlin")).toBe("Europe/Berlin");
    expect(resolveTimeZone(null, "<script>")).toBe("UTC");
    expect(isTimeZone("Europe/Berlin")).toBe(true);
    expect(isTimeZone("UTC")).toBe(true);
    for (const bad of ["", "Mars/Olympus", 3, null, "x".repeat(65)]) expect(isTimeZone(bad), String(bad)).toBe(false);
  });

  it("can be chosen from Intl's own list", () => {
    const all = timeZones();
    expect(all).toContain("Europe/Berlin");
    expect(all).toEqual([...all].sort());
    expect(all.every(isTimeZone)).toBe(true);
  });
});

describe("the cookies", () => {
  it("give the theme and the zone the browser reported", () => {
    const header = `a=1; theme=dark; tz=${encodeURIComponent("America/New_York")}`;
    expect(cookieOf(header, "tz")).toBe("America/New_York");
    expect(displayOfCookies(header)).toEqual({ theme: "dark", timeZone: "America/New_York" });
    expect(displayOfCookies(null)).toEqual({ theme: "system", timeZone: "UTC" });
    expect(displayOfCookies("theme=purple; tz=%E0")).toEqual({ theme: "system", timeZone: "UTC" });
  });

  it("know three themes, and set no attribute for the device's", () => {
    expect(["light", "dark", "system", "x", undefined].map(themeOf)).toEqual(["light", "dark", "system", "system", "system"]);
    expect(themeAttribute("dark")).toBe("dark");
    expect(themeAttribute("system")).toBeUndefined();
  });

  it("are written by a script that reports the browser's zone", () => {
    expect(ZONE_SCRIPT).toContain('document.cookie="tz="');
    expect(ZONE_SCRIPT).toContain("resolvedOptions().timeZone");
  });
});

describe("dates", () => {
  it("come in four lengths, in English and German", () => {
    const of = (lang: string, length: "short" | "long" | "clock" | "tick") => stamp(lang, "Europe/Berlin", length, H23)(AT);
    expect(of("en", "short")).toBe("Dec 3, 19:14");
    expect(of("en", "long")).toBe("Dec 3, 2026, 19:14");
    expect(of("en", "clock")).toBe("19:14");
    expect(of("en", "tick")).toBe("19:14:05");
    expect(of("de", "short")).toBe("3. Dez., 19:14");
    expect(of("de", "long")).toBe("3. Dez. 2026, 19:14");
    expect(of("de", "clock")).toBe("19:14");
    expect(of("de", "tick")).toBe("19:14:05");
  });

  it("follow the language's clock unless the app sets one", () => {
    expect(stamp("en", "Europe/Berlin", "clock")(AT)).toBe("07:14 PM");
    expect(stamp("en", "Europe/Berlin", "clock", { hourCycle: "h12" })(AT)).toBe("07:14 PM");
    expect(stamp("de", "Europe/Berlin", "clock")(AT)).toBe("19:14");
  });

  it("take an app's own options for a length, never its zone", () => {
    const format = { lengths: { long: { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Tokyo" } } } as const;
    expect(dateOptions("long", format)).not.toHaveProperty("timeZone");
    expect(stamp("en", "UTC", "long", format)(AT)).toBe("12/03/2026");
    expect(stamp("en", "UTC", "short", format)(AT)).toBe("Dec 3, 06:14 PM");
  });

  it("are written in UTC in a zone this Intl doesn't know, rather than breaking the page", () => {
    expect(stamp("en", "Mars/Olympus", "clock", H23)(AT)).toBe("18:14");
  });

  // Safari's ICU writes "Dec 3, 2026 at 19:14" and "07:14\u202fPM" where Node writes "Dec 3, 2026, 19:14" and "07:14 PM", from the same
  // options: a page rendered on the server then fails to hydrate in Safari. A stand-in Intl that writes like that must not change a stamp.
  describe("in a browser whose Intl joins date and time its own way", () => {
    afterEach(() => vi.unstubAllGlobals());
    const Real = Intl.DateTimeFormat;
    class LikeSafari extends Real {
      private both: boolean;
      constructor(lang?: string | string[], options: Intl.DateTimeFormatOptions = {}) {
        super(lang, options);
        const o = this.resolvedOptions();
        this.both = (o.year ?? o.month ?? o.day ?? options.dateStyle) !== undefined && (o.hour ?? options.timeStyle) !== undefined;
      }
      override format(at?: number | Date) {
        const out = super.format(at).replace(/ (AM|PM)/, "\u202f$1");
        return this.both ? out.replace(/, (?=\d{1,2}:)/, " at ") : out;
      }
    }
    const likeSafari = () => vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: LikeSafari });

    it("are still written as on the server", () => {
      const server = ["short", "long", "clock", "tick"].map((l) => stamp("en", "Europe/Berlin", l as "long")(AT));
      expect(server).toEqual(["Dec 3, 07:14 PM", "Dec 3, 2026, 07:14 PM", "07:14 PM", "07:14:05 PM"]);
      likeSafari();
      expect(new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(AT))).toContain(" at ");
      expect(["short", "long", "clock", "tick"].map((l) => stamp("en", "Europe/Berlin", l as "long")(AT))).toEqual(server);
    });

    it("keep an app's own styles", () => {
      const format = { lengths: { long: { dateStyle: "medium", timeStyle: "short" } } } as const;
      const server = stamp("en", "UTC", "long", format)(AT);
      expect(server).toBe("Dec 3, 2026, 6:14 PM");
      likeSafari();
      expect(stamp("en", "UTC", "long", format)(AT)).toBe(server);
    });
  });

  it("take what a database or JSON holds", () => {
    const s = stamp("en", "UTC", "tick", H23);
    expect([s(AT), s(Date.parse(AT)), s(new Date(AT))]).toEqual(["18:14:05", "18:14:05", "18:14:05"]);
  });
});

describe("a person's zone", () => {
  async function setup() {
    const { auth } = await freshAuth("TEST", { userFields: { ...TIME_ZONE_FIELD } });
    const as = async (email: string) => new Headers({ cookie: await signedInCookie(auth, email) });
    const idOf = async (h: Headers) => (await auth.api.getSession({ headers: h }))!.user.id;
    return { auth, as, idOf };
  }

  it("is kept for the person, and null takes them back to the device's", async () => {
    const { auth, as, idOf } = await setup();
    const ada = await idOf(await as("ada@example.com"));
    const bob = await idOf(await as("bob@example.com"));
    expect(await chosenTimeZone(auth, ada)).toBeNull();
    expect(await keepTimeZone(auth, ada, "Asia/Tokyo")).toBe(true);
    expect(await chosenTimeZone(auth, ada)).toBe("Asia/Tokyo");
    expect(await chosenTimeZone(auth, bob)).toBeNull();
    expect(await keepTimeZone(auth, ada, null)).toBe(true);
    expect(await chosenTimeZone(auth, ada)).toBeNull();
  });

  it("refuses a zone Intl doesn't know", async () => {
    const { auth, as, idOf } = await setup();
    const ada = await idOf(await as("ada@example.com"));
    expect(await keepTimeZone(auth, ada, "Mars/Olympus")).toBe(false);
    expect(await chosenTimeZone(auth, ada)).toBeNull();
  });

  it("is a field of the person's user, which the person can't set through Better Auth's own endpoint", async () => {
    const { auth, as, idOf } = await setup();
    const ada = await as("ada@example.com");
    await keepTimeZone(auth, await idOf(ada), "Asia/Tokyo");
    expect((await auth.api.getSession({ headers: ada }))!.user.timeZone).toBe("Asia/Tokyo");
    await expect(auth.api.updateUser({ headers: ada, body: { timeZone: "Mars/Olympus" } as never })).rejects.toThrow("not allowed");
    expect(await chosenTimeZone(auth, await idOf(ada))).toBe("Asia/Tokyo");
  });

  it("needs the field in openAuth's userFields to be kept, and is the device's without it", async () => {
    const { auth } = await freshAuth("TEST");
    const id = (await auth.api.getSession({ headers: new Headers({ cookie: await signedInCookie(auth, "ada@example.com") }) }))!.user.id;
    expect(await chosenTimeZone(auth, id)).toBeNull();
    await expect(keepTimeZone(auth, id, "Asia/Tokyo")).rejects.toThrow("TIME_ZONE_FIELD");
  });

  it("is refused for a person who is gone", async () => {
    const { auth } = await setup();
    expect(await keepTimeZone(auth, "nobody", "Asia/Tokyo")).toBe(false);
  });

  it("wins over the browser's in what a page renders with, for the signed-in person only", async () => {
    const { auth, as, idOf } = await setup();
    const signedIn = await as("ada@example.com");
    const browser = `theme=light; tz=${encodeURIComponent("Europe/Berlin")}`;
    const ada = new Headers({ cookie: `${signedIn.get("cookie")}; ${browser}` });
    expect(await display(ada, auth)).toEqual({ theme: "light", timeZone: "Europe/Berlin" });
    await keepTimeZone(auth, await idOf(signedIn), "Asia/Tokyo");
    expect(await display(ada, auth)).toEqual({ theme: "light", timeZone: "Asia/Tokyo" });
    expect(await display(new Headers({ cookie: browser }), auth)).toEqual({ theme: "light", timeZone: "Europe/Berlin" });
    expect(await display(ada)).toEqual({ theme: "light", timeZone: "Europe/Berlin" });
    expect(await display(new Headers())).toEqual({ theme: "system", timeZone: "UTC" });
  });
});
