// The package's promises to the apps that install it. Peers are exact, so an app that bumps Better Auth alone fails to install instead of
// running two copies; every peer is also installed here at that same version, so the tests run against what the apps get; and every
// `exports` entry points at a file the build writes (built into a temporary directory, never into the repository's dist/).
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  exports: Record<string, string | Record<string, string>>;
  peerDependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe("package.json", () => {
  it("declares every peer dependency at an exact version", () => {
    const peers = Object.entries(pkg.peerDependencies);
    expect(peers.length).toBeGreaterThan(0);
    for (const [name, version] of peers) expect(version, name).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("installs every peer for its own tests at the same version", () => {
    for (const [name, version] of Object.entries(pkg.peerDependencies)) expect(pkg.devDependencies[name], name).toBe(version);
  });

  it("has a built file for every exports entry after the build", () => {
    const out = join(process.env.DATA_DIR!, "dist");
    execFileSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", join(root, "tsconfig.build.json"), "--outDir", out]);
    const targets = Object.values(pkg.exports).flatMap((entry) => (typeof entry === "string" ? [entry] : Object.values(entry)));
    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) {
      expect(target, "exports point into dist/").toMatch(/^\.\/dist\//);
      expect(existsSync(join(out, target.slice("./dist/".length))), target).toBe(true);
    }
  }, 60_000);
});

describe("ui/package.json", () => {
  const ui = JSON.parse(readFileSync(join(root, "ui/package.json"), "utf8")) as typeof pkg & { version: string };
  const kit = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };

  it("is at the kit's version and takes exactly that kit", () => {
    expect(ui.version).toBe(kit.version);
    expect(ui.peerDependencies["next-app-kit"]).toBe(kit.version);
  });

  it("has the kit's own peers at the kit's versions, and React at the version tested here", () => {
    for (const [name, version] of Object.entries(ui.peerDependencies)) if (name !== "next-app-kit") expect(pkg.devDependencies[name], name).toBe(version);
  });

  it("imports nothing of the kit but types and next-app-kit/display: the rest of the kit is server code", () => {
    for (const f of readdirSync(join(root, "ui/src")).filter((n) => !n.includes(".test.")))
      for (const line of readFileSync(join(root, "ui/src", f), "utf8").split("\n"))
        if (/from "(next-app-kit|sesamcp)/.test(line) && !line.endsWith(' from "next-app-kit/display";')) expect(line, f).toMatch(/^import type /);
  });
});

describe("next-app-kit/display", () => {
  it("imports no server module, so a browser bundle can take it: only its own files, the migrations runner, and types", () => {
    const dir = join(root, "src/display");
    for (const f of readdirSync(dir).filter((n) => !n.includes(".test.")))
      for (const line of readFileSync(join(dir, f), "utf8").split("\n"))
        if (/^(import|export) .* from "/.test(line) && !/^import type /.test(line))
          expect(line, f).toMatch(/ from "(\.\/[a-z]+|\.\.\/migrations\/index)\.js";$/);
  });
});
