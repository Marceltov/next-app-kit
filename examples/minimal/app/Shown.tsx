"use client";
// A date written in the browser and a theme switch, as an app's own client components use the kit's display settings (the switch's look is
// the app's; here it has none).
import { useState } from "react";
import { type Theme } from "next-app-kit/display";
import { setTheme, useDates, useDisplaySettings } from "next-app-kit-ui";

export function ClientDate({ at }: { at: string }) {
  return <p data-testid="client-date">{useDates("long")(at)}</p>;
}

export function ThemeSwitch() {
  const pinned = useDisplaySettings()?.theme ?? "system";
  const [theme, set] = useState<Theme>(pinned);
  return (
    <label>
      Theme
      <select
        value={theme}
        onChange={(e) => {
          const next = e.target.value as Theme;
          set(next);
          setTheme(next);
        }}
      >
        <option value="system">Device</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
