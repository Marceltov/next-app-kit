import { expect, test } from "vitest";
import { refuse } from "../mcp/index.js";
import { answer, conflict, invalid, limited, mutation, notFound, ok, refused, type Outcome, type Refusal } from "./index.js";

function db() {
  const d = {
    rows: [] as string[],
    transaction: <T>(fn: () => T): T => {
      const before = [...d.rows];
      try {
        return fn();
      } catch (e) {
        d.rows = before;
        throw e;
      }
    },
  };
  return d;
}

test("a refusal undoes the mutation and is returned; an error undoes it and is thrown", () => {
  const d = db();
  const add = (o: Outcome<number>) => mutation(d, () => (d.rows.push("x"), o));
  expect(add(conflict("taken"))).toEqual({ ok: false, reason: "conflict", message: "taken" });
  expect(d.rows).toEqual([]);
  expect(add(ok(1))).toEqual({ ok: true, value: 1 });
  expect(d.rows).toEqual(["x"]);
  expect(() =>
    mutation(d, () => {
      throw new Error("boom");
    }),
  ).toThrow("boom");
});

test("REST and MCP say the same refusal", () => {
  for (const [o, status] of [
    [notFound("m"), 404],
    [invalid("m"), 400],
    [conflict("m"), 409],
    [limited("m"), 429],
  ] as const) {
    expect(answer(o, 200, () => null)).toMatchObject({ status, body: { error: "m" } });
    expect(refused(o as Refusal)).toEqual(refuse("m"));
  }
  expect(answer(ok(2), 201, (n) => ({ n }))).toEqual({ status: 201, body: { n: 2 } });
});
