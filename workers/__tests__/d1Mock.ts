import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1PreparedStatement, D1Result } from '../types';

// ============================================================================
// 真實 SQLite 驅動的 Cloudflare D1 測試轉接器（含 SQL 稽核紀錄）
// 直接執行專案的 db/schema.sql 與 db/seed_a131.sql，100% 貼近正式 D1 行為
// ============================================================================

type SqliteParam = string | number | bigint | Uint8Array | null;

class SqliteD1Statement implements D1PreparedStatement {
  private boundParams: SqliteParam[] = [];

  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly queryLog: string[]
  ) {}

  bind(...values: unknown[]): D1PreparedStatement {
    const next = new SqliteD1Statement(this.db, this.sql, this.queryLog);
    next.boundParams = values.map((v) =>
      v === undefined ? null : (v as SqliteParam)
    );
    return next;
  }

  getSql(): string {
    return this.sql;
  }

  getParams(): SqliteParam[] {
    return this.boundParams;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    this.queryLog.push(this.sql);
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.boundParams) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] as T) ?? null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    this.queryLog.push(this.sql);
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.boundParams) as T[];
    return {
      results: rows,
      success: true,
      meta: { rows_read: rows.length },
    };
  }

  async run(): Promise<D1Result> {
    this.queryLog.push(this.sql);
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.boundParams);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }
}

export class TestD1Database implements D1Database {
  public readonly rawDb: DatabaseSync;
  public readonly executedSqlLog: string[] = [];

  constructor() {
    this.rawDb = new DatabaseSync(':memory:');
    const root = process.cwd();
    const schemaSql = fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf8');
    const seedSql = fs.readFileSync(path.join(root, 'db/seed_a131.sql'), 'utf8');
    this.rawDb.exec(schemaSql);
    this.rawDb.exec(seedSql);
  }

  clearQueryLog() {
    this.executedSqlLog.length = 0;
  }

  prepare(query: string): D1PreparedStatement {
    return new SqliteD1Statement(this.rawDb, query, this.executedSqlLog);
  }

  async batch<T = unknown>(
    statements: D1PreparedStatement[]
  ): Promise<D1Result<T>[]> {
    const results: D1Result<T>[] = [];
    this.rawDb.exec('BEGIN IMMEDIATE');
    try {
      for (const s of statements) {
        const res = (await s.run()) as D1Result<T>;
        results.push(res);
      }
      this.rawDb.exec('COMMIT');
      return results;
    } catch (err) {
      this.rawDb.exec('ROLLBACK');
      throw err;
    }
  }

  async exec(query: string): Promise<{ count: number; duration: number }> {
    const start = Date.now();
    this.rawDb.exec(query);
    return { count: 1, duration: Date.now() - start };
  }
}
