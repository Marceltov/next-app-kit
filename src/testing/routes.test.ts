import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { checkRoutesMirrorTools } from "./index.js";

function api(...paths: string[]) {
  const dir = mkdtempSync(join(process.env.DATA_DIR!, "api-"));
  for (const p of paths) {
    mkdirSync(join(dir, p), { recursive: true });
    writeFileSync(join(dir, p, "route.ts"), "");
  }
  return dir;
}
const TOOLS = [{ name: "add_version" }];

test("a route needs a tool that exists or a reason; the kit's own need neither", () => {
  const dir = api("auth/[...all]", "v1/[...path]", "models/[id]/versions", "theme");
  checkRoutesMirrorTools(dir, { "models/[id]/versions": { tool: "add_version" }, theme: { noTool: "a switch of the page" } }, TOOLS);
  expect(() => checkRoutesMirrorTools(dir, { theme: { noTool: "x" } }, TOOLS)).toThrow("models/[id]/versions: name its MCP tool");
  expect(() => checkRoutesMirrorTools(dir, { "models/[id]/versions": { tool: "gone" }, theme: { noTool: " " } }, TOOLS)).toThrow(
    /no tool gone\n.*theme: the reason is empty/,
  );
});

test("an entry whose route is gone is named", () => {
  expect(() => checkRoutesMirrorTools(api(), { old: { noTool: "x" } }, TOOLS)).toThrow("old: no such route");
});
