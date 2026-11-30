import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { IMAGE_FILES } from "./index.js";

// The kit's own dist is written by the build; the rest must be installed, or an image misses it silently.
test("every package the image's command needs is installed", () => {
  const packages = IMAGE_FILES.filter((p) => !p.includes("next-app-kit")).map((p) => p.replace("/**", ""));
  expect(packages.length).toBe(2);
  for (const p of packages) expect(existsSync(join(import.meta.dirname, "../..", p)), p).toBe(true);
});
