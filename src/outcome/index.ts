// next-app-kit/outcome: what a domain function that can be refused returns, and how each surface says it: REST as a status (404, 400, 409,
// 429), MCP as the tool's refusal. The message is English and names what was wrong (the field, the missing record, the clashing number).
import { refuse, type Refused as ToolRefusal } from "../mcp/index.js";
import { fail, type Reply } from "../rest/index.js";

export type Reason = "not_found" | "invalid" | "conflict" | "limited";
export type Refusal = { ok: false; reason: Reason; message: string };
export type Outcome<T> = { ok: true; value: T } | Refusal;

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
export const done: Outcome<void> = { ok: true, value: undefined };
export const notFound = (message: string): Outcome<never> => ({ ok: false, reason: "not_found", message });
export const invalid = (message: string): Outcome<never> => ({ ok: false, reason: "invalid", message });
export const conflict = (message: string): Outcome<never> => ({ ok: false, reason: "conflict", message });
/** Too many of something in too short a time. */
export const limited = (message: string): Outcome<never> => ({ ok: false, reason: "limited", message });

class RolledBack {
  constructor(readonly outcome: Refusal) {}
}

/** Runs a domain mutation in one transaction (next-app-kit/database's): a refusal rolls back whatever `fn` wrote before refusing. */
export function mutation<T>(db: { transaction<R>(fn: () => R): R }, fn: () => Outcome<T>): Outcome<T> {
  try {
    return db.transaction(() => {
      const o = fn();
      if (!o.ok) throw new RolledBack(o);
      return o;
    });
  } catch (e) {
    if (e instanceof RolledBack) return e.outcome;
    throw e;
  }
}

const STATUS: Record<Reason, number> = { not_found: 404, invalid: 400, conflict: 409, limited: 429 };

/** A refusal as REST's reply. */
export const refusalReply = (o: Refusal): Reply => fail(STATUS[o.reason], o.message);

/** An outcome as REST's reply: `status` with `body(value)`, or the refusal. */
export const answer = <T>(o: Outcome<T>, status: number, body: (value: T) => unknown): Reply => (o.ok ? { status, body: body(o.value) } : refusalReply(o));

/** A refusal as an MCP tool's. */
export const refused = (o: Refusal): ToolRefusal => refuse(o.message);
