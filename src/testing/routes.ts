// Every route handler under app/api is a surface of its own, outside the REST table that checkOpsMirrorTools compares: it has an MCP tool
// that does the same, or a written reason why none does. This finds the ones that have neither.
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** The kit's own routes: sign-in, the REST table (compared by checkOpsMirrorTools), the test sign-in and the uploads' PUT. */
const KIT = ["auth/[...all]", "v1/[...path]", "test/sign-in", "uploads/[token]"];

function handlers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return handlers(path);
    return /^route\.(ts|tsx|js|jsx|mjs)$/.test(e.name) ? [dir] : [];
  });
}

/** A route's tool, or why it has none. */
export type RouteReason = { tool: string } | { noTool: string };

/**
 * Throws, naming every fault, unless each route handler under `apiDir` (an app's app/api) is in `routes`, by its path there
 * ("models/[id]/versions"), with a tool that exists or a reason; and unless every entry in `routes` is a route that exists.
 */
export function checkRoutesMirrorTools(apiDir: string, routes: Record<string, RouteReason>, tools: { name: string }[]): void {
  const found = handlers(apiDir).map((d) => relative(apiDir, d).split(sep).join("/"));
  const names = new Set(tools.map((t) => t.name));
  const faults: string[] = [];
  for (const path of found) if (!KIT.includes(path) && !Object.hasOwn(routes, path)) faults.push(`${path}: name its MCP tool, or why it has none`);
  for (const [path, r] of Object.entries(routes)) {
    if (!found.includes(path)) faults.push(`${path}: no such route`);
    if ("tool" in r ? !names.has(r.tool) : !r.noTool.trim()) faults.push("tool" in r ? `${path}: no tool ${r.tool}` : `${path}: the reason is empty`);
  }
  if (faults.length) throw new Error(`routes under app/api:\n${faults.join("\n")}`);
}
