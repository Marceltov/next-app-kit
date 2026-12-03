import type { ReactNode } from "react";
import { headers } from "next/headers";
import Script from "next/script";
import { display, themeAttribute, ZONE_SCRIPT } from "next-app-kit/display";
import { DisplaySettings } from "next-app-kit-ui";
import { auth } from "@/backend/app";
import { FORMAT } from "./display";

export const metadata = { title: "Minimal" };

// The display settings once, around every page: the theme this browser pinned, the zone of its dates (the person's choice, else the
// browser's report, which the zone script sends: through next/script, since React warns about a plain <script> it renders in the browser, else UTC), and the app's date format.
export default async function RootLayout({ children }: { children: ReactNode }) {
  const settings = await display(await headers(), await auth());
  return (
    <html lang="en" data-theme={themeAttribute(settings.theme)}>
      <body>
        <Script id="time-zone" strategy="beforeInteractive">
          {ZONE_SCRIPT}
        </Script>
        <DisplaySettings lang="en" display={settings} format={FORMAT}>
          {children}
        </DisplaySettings>
      </body>
    </html>
  );
}
