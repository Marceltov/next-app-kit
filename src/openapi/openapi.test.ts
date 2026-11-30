import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { openApiFile } from "./index.js";

test("writes openapi.json, and says when the committed one differs", async () => {
  const root = mkdtempSync(join(process.env.DATA_DIR!, "openapi-"));
  mkdirSync(join(root, "backend"));
  symlinkSync(join(import.meta.dirname, "../../node_modules"), join(root, "node_modules"));
  writeFileSync(join(root, "package.json"), "{}");
  writeFileSync(join(root, "vitest.config.mts"), "export default {};");
  writeFileSync(join(root, "backend/rest.ts"), 'const v: string = "3.1.0"; export const openApiFile = () => ({ openapi: v });');
  expect(await openApiFile({ root, check: true })).toBe(false);
  expect(await openApiFile({ root })).toBe(true);
  expect(readFileSync(join(root, "openapi.json"), "utf8")).toBe('{ "openapi": "3.1.0" }\n');
  expect(await openApiFile({ root, check: true })).toBe(true);
  writeFileSync(join(root, "openapi.json"), "{}");
  expect(await openApiFile({ root, check: true })).toBe(false);
}, 30_000);
