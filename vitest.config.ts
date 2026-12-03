import { defineConfig } from "vitest/config";

export default defineConfig({
  // next-app-kit-ui takes the formatter from the kit; its tests take it from the source, as its typecheck does (ui/tsconfig.json).
  resolve: { alias: { "next-app-kit/display": new URL("./src/display/index.ts", import.meta.url).pathname } },
  test: {
    environment: "node",
    // Every test runs with DATA_DIR in a temporary directory of its own (conventions: code/tests-temp-dirs).
    setupFiles: ["./src/testing/setup.ts"],
    include: ["src/**/*.test.ts", "ui/src/**/*.test.ts"],
  },
});
