// next-app-kit/openapi: writes an app's committed openapi.json, or (CI) says that it differs from the REST table. The app's TypeScript is
// loaded through Vite's module runner with its own Vitest config (the @ alias), and the file is formatted as the app's Prettier formats it,
// so vite and prettier are the app's own development dependencies and nothing here is imported by a running app.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export type OpenApiFileOptions = {
  /** The app's directory. */
  root: string;
  /** Writes nothing; false when the committed file differs. */
  check?: boolean;
  /** The module that has `openApiFile()` (default: /backend/rest.ts). */
  entry?: string;
  /** Its Vite or Vitest config (default: vitest.config.mts). */
  config?: string;
};

/** Writes (or checks) `<root>/openapi.json`; whether the file is now, or was, current. */
export async function openApiFile({ root, check = false, entry = "/backend/rest.ts", config = "vitest.config.mts" }: OpenApiFileOptions): Promise<boolean> {
  const out = join(root, "openapi.json");
  // Resolved from the app, which has them, and not from where the kit is installed.
  const req = createRequire(join(root, "package.json"));
  const load = async (name: string) => (await import(pathToFileURL(req.resolve(name)).href)) as Record<string, unknown>;
  const { runnerImport } = (await load("vite")) as {
    runnerImport: (id: string, o: object) => Promise<{ module: { openApiFile: () => unknown } }>;
  };
  const prettier = await load("prettier");
  const { format, resolveConfig } = (prettier.default ?? prettier) as {
    format: (text: string, o: object) => Promise<string>;
    resolveConfig: (path: string) => Promise<object | null>;
  };
  const { module } = await runnerImport(entry, { root, configFile: join(root, config), logLevel: "error" });
  const text = await format(JSON.stringify(module.openApiFile()), { ...(await resolveConfig(out)), filepath: out });
  if (check) return existsSync(out) && readFileSync(out, "utf8") === text;
  writeFileSync(out, text);
  return true;
}
