// Test double for @op-engineering/op-sqlite backed by Node's built-in SQLite.
const sqlite = (process as any).getBuiltinModule('node:sqlite');
export const raw = new sqlite.DatabaseSync(':memory:');

export const open = (): { execute: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[]; rowsAffected: number }> } => ({
  execute: async (sql: string, params: unknown[] = []) => ({ rows: raw.prepare(sql).all(...params), rowsAffected: 0 }),
});
