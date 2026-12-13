import { open, type DB, type Scalar } from '@op-engineering/op-sqlite';
import { migrate } from './schema';
import type { SqlExecutor, SqlValue } from './types';

/** Opens the on-device database and applies migrations. Call once at app start. */
export async function openDatabase(): Promise<SqlExecutor> {
  const raw: DB = open({ name: 'ashimas_archive.db' });
  const exec: SqlExecutor = {
    async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
      const res = await raw.execute(sql, params as Scalar[]);
      return res.rows as unknown as T[];
    },
    async run(sql: string, params: SqlValue[] = []): Promise<void> {
      await raw.execute(sql, params as Scalar[]);
    },
  };
  await migrate(exec);
  return exec;
}
