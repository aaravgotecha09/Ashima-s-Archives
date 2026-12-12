import type { SqlExecutor } from './types';

/**
 * Ordered migrations. Never edit an existing entry once shipped; append a new one.
 * The applied count is stored in `PRAGMA user_version`.
 */
export const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      format TEXT NOT NULL CHECK (format IN ('epub','pdf')),
      file_path TEXT NOT NULL,
      cover_path TEXT,
      genres TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      moods TEXT NOT NULL DEFAULT '[]',
      pages INTEGER,
      status TEXT NOT NULL DEFAULT 'tbr' CHECK (status IN ('tbr','reading','finished','paused')),
      rating INTEGER CHECK (rating BETWEEN 1 AND 5),
      favourite INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_read_at INTEGER
    )`,
    `CREATE TABLE shelves (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE shelf_books (
      shelf_id TEXT NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      sort_position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (shelf_id, book_id)
    )`,
    `CREATE TABLE reading_progress (
      book_id TEXT PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
      locator TEXT,
      percentage REAL NOT NULL DEFAULT 0,
      page INTEGER,
      chapter TEXT,
      last_read_at INTEGER,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE bookmarks (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      locator TEXT NOT NULL,
      label TEXT,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE highlights (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      locator TEXT NOT NULL,
      text TEXT NOT NULL,
      colour TEXT NOT NULL DEFAULT 'amber',
      note TEXT,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE journal_entries (
      id TEXT PRIMARY KEY,
      book_id TEXT REFERENCES books(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      mood TEXT,
      rating INTEGER CHECK (rating BETWEEN 1 AND 5),
      tags TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE taste_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      favourite_genres TEXT NOT NULL DEFAULT '[]',
      avoid_genres TEXT NOT NULL DEFAULT '[]',
      favourite_authors TEXT NOT NULL DEFAULT '[]',
      moods TEXT NOT NULL DEFAULT '[]',
      length_pref TEXT NOT NULL DEFAULT 'any',
      reset_at INTEGER
    )`,
    `CREATE TABLE recommendation_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      reason TEXT,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE reminders (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      time TEXT,
      days TEXT NOT NULL DEFAULT '[]',
      quiet_start TEXT,
      quiet_end TEXT,
      notification_id TEXT,
      last_scheduled_at INTEGER
    )`,
    `CREATE TABLE reading_sessions (
      id TEXT PRIMARY KEY,
      book_id TEXT REFERENCES books(id) ON DELETE SET NULL,
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      duration_sec INTEGER,
      pages_read INTEGER,
      focus_mode INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
    `CREATE INDEX idx_books_status ON books(status)`,
    `CREATE INDEX idx_feedback_book ON recommendation_feedback(book_id)`,
  ],
  [
    // Milestone 3: Memory Cabinet. Rating lives on the book; reading time is summed from reading_sessions.
    `CREATE TABLE memory_cards (
      book_id TEXT PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
      completed_at INTEGER NOT NULL,
      favourite_quote TEXT,
      thoughts TEXT NOT NULL DEFAULT '',
      mood TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE INDEX idx_sessions_book ON reading_sessions(book_id)`,
  ],
  [
    // Milestone 4: finish dates for Wrapped/timeline, and persisted achievements.
    `ALTER TABLE books ADD COLUMN finished_at INTEGER`,
    `UPDATE books SET finished_at = COALESCE(last_read_at, created_at) WHERE status = 'finished'`,
    `CREATE TABLE achievements (
      id TEXT PRIMARY KEY,
      unlocked_at INTEGER NOT NULL
    )`,
  ],
];

export async function migrate(db: SqlExecutor): Promise<number> {
  await db.run('PRAGMA foreign_keys = ON');
  const rows = await db.all<{ user_version: number }>('PRAGMA user_version');
  const current = Number(rows[0]?.user_version ?? 0);
  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.run('BEGIN');
    try {
      for (const stmt of MIGRATIONS[v]) {
        await db.run(stmt);
      }
      await db.run('COMMIT');
    } catch (e) {
      await db.run('ROLLBACK');
      throw e;
    }
    await db.run(`PRAGMA user_version = ${v + 1}`);
  }
  return MIGRATIONS.length;
}
