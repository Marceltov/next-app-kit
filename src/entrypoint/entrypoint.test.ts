import { expect, test } from "vitest";
import { dropRoot } from "./index.js";

function run(uid: number, env: Record<string, string>, owner: { uid: number; gid: number }): unknown[] {
  const did: unknown[] = [];
  const say =
    (what: string) =>
    (...args: unknown[]) =>
      void did.push([what, ...args]);
  const proc = { env, umask: say("umask"), getuid: () => uid, setgroups: say("setgroups"), setgid: say("setgid"), setuid: say("setuid"), chown: say("chown") };
  dropRoot(proc as never, () => owner);
  return did;
}
const became = (uid: number, gid: number) => [
  ["setgroups", [gid]],
  ["setgid", gid],
  ["setuid", uid],
];

test("becomes DATA_DIR's owner, groups before the user, and changes no owner", () => {
  expect(run(0, {}, { uid: 501, gid: 20 })).toEqual([["umask", 0o077], ...became(501, 20)]);
});
test("PUID and PGID win, and DATA_DIR is handed over", () => {
  expect(run(0, { DATA_DIR: "/d", PUID: "7", PGID: "8" }, { uid: 501, gid: 20 })).toEqual([["umask", 0o077], ["chown", "/d", 7, 8], ...became(7, 8)]);
});
test("a root-owned DATA_DIR never leaves the server root", () => {
  expect(run(0, {}, { uid: 0, gid: 0 })).toEqual([["umask", 0o077], ["chown", "/data", 1000, 1000], ...became(1000, 1000)]);
});
test("started as a user, only the umask changes", () => {
  expect(run(1000, {}, { uid: 0, gid: 0 })).toEqual([["umask", 0o077]]);
});
