// Minimal D1Database shim backed by better-sqlite3 for unit tests. Real D1 is
// SQLite too, so query behaviour matches. Implements only prepare/bind/all/first/run/batch.
import Database from "better-sqlite3";

export function makeTestD1(schemaSql, seedFn) {
  const sqlite = new Database(":memory:");
  sqlite.exec(schemaSql);
  if (seedFn) seedFn(sqlite);
  return {
    prepare(sql) {
      let params = [];
      const stmt = {
        bind(...vals) { params = vals; return stmt; },
        async all() {
          const s = sqlite.prepare(sql);
          return { results: s.reader ? s.all(...params) : (s.run(...params), []), success: true, meta: {} };
        },
        async first(col) {
          const row = sqlite.prepare(sql).get(...params) ?? null;
          return col && row ? row[col] : row;
        },
        async run() { sqlite.prepare(sql).run(...params); return { success: true, meta: {} }; },
      };
      return stmt;
    },
    async batch(stmts) {
      const out = [];
      for (const stmt of stmts) out.push(await stmt.all());
      return out;
    },
    _sqlite: sqlite,
  };
}
