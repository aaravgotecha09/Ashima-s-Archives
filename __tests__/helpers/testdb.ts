import type { SqlExecutor, SqlValue } from '../../src/db/types';

/** In-memory SQLite via Node's built-in node:sqlite, wrapped to match the app's SqlExecutor. */
export function createTestDb(): SqlExecutor {
  const sqlite = (process as any).getBuiltinModule('node:sqlite');
  const raw = new sqlite.DatabaseSync(':memory:');
  return {
    async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
      return raw.prepare(sql).all(...params) as T[];
    },
    async run(sql: string, params: SqlValue[] = []): Promise<void> {
      raw.prepare(sql).run(...params);
    },
  };
}
