// 以記憶體 SQLite 套用正式 schema 與種子，供本機測試（不連任何雲端 D1）
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const sql = (f: string) => readFileSync(new URL(`../../db/${f}`, import.meta.url), 'utf8');

export function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(sql('schema.sql'));
  db.exec(sql('seed_a131.sql'));
  const stmt = (q: string, args: any[] = []): any => ({
    bind: (...a: any[]) => stmt(q, a),
    first: async () => db.prepare(q).get(...args) ?? null,
    all: async () => ({ results: db.prepare(q).all(...args) }),
    run: async () => db.prepare(q).run(...args),
  });
  return {
    raw: db,
    d1: { prepare: stmt, batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) },
  };
}
