// next-app-kit/entrypoint: what an app's image runs before its server. It imports nothing but Node, so it loads before anything else does.
// The container starts as root only to become the owner of DATA_DIR, so the files on a bind mount belong to the host's user.
import { chownSync, statSync } from "node:fs";

/** The process's own functions; tests give others. */
export type Proc = Pick<NodeJS.Process, "umask" | "env"> &
  Partial<Pick<NodeJS.Process, "getuid" | "setgroups" | "setgid" | "setuid">> & { chown?: (path: string, uid: number, gid: number) => void };

/**
 * Makes everything the server creates its user's alone (0600/0700) and gives up root: to PUID/PGID, else to DATA_DIR's owner, else (Docker
 * created the bind-mount folder as root) to 1000. Only DATA_DIR itself is chowned, never the files in it. Started with `user:`, there is
 * nothing to switch.
 */
export function dropRoot(proc: Proc = process, stat: (path: string) => { uid: number; gid: number } = statSync): void {
  proc.umask(0o077);
  if (proc.getuid?.() !== 0) return;
  const dir = proc.env.DATA_DIR ?? "/data";
  const data = stat(dir);
  const uid = Number(proc.env.PUID || data.uid) || 1000;
  const gid = Number(proc.env.PGID || data.gid) || 1000;
  if (data.uid !== uid || data.gid !== gid) (proc.chown ?? chownSync)(dir, uid, gid);
  proc.setgroups!([gid]);
  proc.setgid!(gid);
  proc.setuid!(uid);
}
