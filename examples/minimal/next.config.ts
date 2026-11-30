import type { NextConfig } from "next";

const config: NextConfig = {
  // As an app with an instrumentation.ts has it (README, "Wiring an app"); the end-to-end tests run with it. next-app-kit-ui is never
  // listed: its components must be bundled. scripts/absent-in-production.ts searches the bundle for the kit, so it is off there.
  ...(process.env.MINIMAL_EXTERNAL === "1" && { serverExternalPackages: ["next-app-kit", "sesamcp"] }),
  // This directory is the app's root, although the kit's repository around it has a lockfile of its own.
  turbopack: { root: import.meta.dirname },
};

export default config;
