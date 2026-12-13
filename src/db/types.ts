/** Minimal async SQL interface. Implemented by op-sqlite on device and node:sqlite in tests. */
export type SqlValue = string | number | null;

export interface SqlExecutor {
  all<T = Record<string, SqlValue>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
}
