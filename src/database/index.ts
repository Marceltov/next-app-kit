// next-app-kit/database: an app's own SQLite database, opened the way every app opens it: kysely builds the queries and better-sqlite3 runs
// them synchronously, so a domain function is one plain transaction with no await inside it for another request to slip into. The app keeps
// its schema's type, its migrations and its queries.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { Kysely, SqliteDialect, type Compilable } from "kysely";
import { migrate, type Migration } from "../migrations/index.js";

/** What the queries run on: the query builder, and synchronous all/first/run of what it builds. */
export type Exec<DB> = {
  q: Kysely<DB>;
  all<O>(query: Compilable<O>): O[];
  first<O>(query: Compilable<O>): O | undefined;
  /** Runs a write; returns how many rows it changed. */
  run(query: Compilable<unknown>): number;
};

export type Database<DB> = {
  exec: Exec<DB>;
  raw: BetterSqlite3.Database;
  /** Runs `fn` in one transaction (a savepoint when nested): all its writes or none, holding the write lock from its start. */
  transaction<T>(fn: () => T): T;
  /** Whether the database answers a query: false once it is closed or broken. */
  answers(): boolean;
  close(): void;
};

/** Opens `<dir>/<file>` (creating the directory), in WAL mode with foreign keys on, and brings it to the last migration. */
export function openDatabase<DB>(dir: string, file: string, migrations: Migration[]): Database<DB> {
  mkdirSync(dir, { recursive: true });
  const raw = new BetterSqlite3(join(dir, file));
  try {
    // The wait first: two processes opening a new file at once would otherwise find it locked while the other switches it to WAL or
    // migrates it.
    raw.pragma("busy_timeout = 5000");
    raw.pragma("journal_mode = WAL");
    raw.pragma("foreign_keys = ON");
    migrate(raw, migrations);
  } catch (e) {
    raw.close();
    throw e;
  }
  const q = new Kysely<DB>({ dialect: new SqliteDialect({ database: raw }) });
  return {
    exec: {
      q,
      all: (query) => {
        const c = query.compile();
        return raw.prepare(c.sql).all(...c.parameters) as never;
      },
      first: (query) => {
        const c = query.compile();
        return raw.prepare(c.sql).get(...c.parameters) as never;
      },
      run: (query) => {
        const c = query.compile();
        return raw.prepare(c.sql).run(...c.parameters).changes;
      },
    },
    raw,
    // IMMEDIATE: the write lock from the start, so a read then a write never meets another connection's commit in between (which fails at
    // once with "database is locked", past busy_timeout); nested, it is a savepoint.
    transaction: (fn) => raw.transaction(fn).immediate(),
    answers: () => {
      try {
        return raw.prepare("select 1 as one").get() !== undefined;
      } catch {
        return false;
      }
    },
    close: () => raw.close(),
  };
}
