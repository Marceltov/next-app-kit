import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { openDatabase } from "./index.js";

type DB = { parent: { id: string }; child: { id: string; parent: string } };
const MIGRATIONS = [
  { name: "one", sql: "create table parent (id text primary key); create table child (id text, parent text references parent(id) on delete cascade)" },
];
const dir = () => join(mkdtempSync(join(process.env.DATA_DIR!, "db-")), "new");

test("opens in a directory it makes, in WAL with foreign keys, and runs built queries", () => {
  const db = openDatabase<DB>(dir(), "app.sqlite", MIGRATIONS);
  const { q, all, first, run } = db.exec;
  expect(db.raw.pragma("journal_mode", { simple: true })).toBe("wal");
  run(q.insertInto("parent").values({ id: "a" }));
  run(q.insertInto("child").values({ id: "b", parent: "a" }));
  expect(first(q.selectFrom("child").selectAll())).toEqual({ id: "b", parent: "a" });
  expect(run(q.deleteFrom("parent"))).toBe(1);
  expect(all(q.selectFrom("child").selectAll())).toEqual([]);
  expect(db.answers()).toBe(true);
  db.close();
  expect(db.answers()).toBe(false);
});

test("a transaction that throws leaves nothing, and a nested one only its own part", () => {
  const db = openDatabase<DB>(dir(), "app.sqlite", MIGRATIONS);
  const { q, all, run } = db.exec;
  const add = (id: string) => run(q.insertInto("parent").values({ id }));
  const boom = (id: string) => () => {
    add(id);
    throw new Error("boom");
  };
  expect(() => db.transaction(boom("a"))).toThrow("boom");
  db.transaction(() => {
    add("b");
    expect(() => db.transaction(boom("c"))).toThrow("boom");
  });
  expect(all(q.selectFrom("parent").selectAll())).toEqual([{ id: "b" }]);
  db.close();
});

test("a database newer than the migrations is refused", () => {
  const d = dir();
  openDatabase<DB>(d, "app.sqlite", MIGRATIONS).close();
  expect(() => openDatabase<DB>(d, "app.sqlite", [])).toThrow(/newer/);
});
