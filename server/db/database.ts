import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { SCHEMA_SQL } from './schema';

export class AppDatabase {
  private db: SqlJsDatabase;
  private filePath: string | null;

  constructor(db: SqlJsDatabase, filePath: string | null) {
    this.db = db;
    this.filePath = filePath;
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  static async open(filePath: string | null): Promise<AppDatabase> {
    const SQL = await initSqlJs();
    let db: SqlJsDatabase;

    if (filePath && fs.existsSync(filePath)) {
      const buffer = fs.readFileSync(filePath);
      db = new SQL.Database(buffer);
    } else {
      db = new SQL.Database();
    }

    const instance = new AppDatabase(db, filePath);
    instance.exec(SCHEMA_SQL);
    instance.persist();
    return instance;
  }

  exec(sql: string): void {
    this.db.run(sql);
  }

  queryAll<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  queryOne<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  run(sql: string, params: SqlValue[] = [], persistNow = true): { lastInsertRowid: number; changes: number } {
    this.db.run(sql, params);
    const rowIdObj = this.queryOne<{ id: number }>('SELECT last_insert_rowid() AS id');
    const changes = this.db.getRowsModified();
    if (persistNow) {
      this.persist();
    }
    return {
      lastInsertRowid: Number(rowIdObj?.id ?? 0),
      changes,
    };
  }

  transaction<T>(fn: () => T): T {
    this.db.run('BEGIN TRANSACTION;');
    try {
      const result = fn();
      this.db.run('COMMIT;');
      this.persist();
      return result;
    } catch (err) {
      this.db.run('ROLLBACK;');
      throw err;
    }
  }

  persist(): void {
    if (!this.filePath) {
      return;
    }
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    try {
      fs.renameSync(tmpPath, this.filePath);
    } catch {
      fs.writeFileSync(this.filePath, Buffer.from(data));
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure if tmp file was already removed or locked
      }
    }
  }

  close(): void {
    this.persist();
    this.db.close();
  }
}
