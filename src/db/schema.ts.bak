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
  [
    // Milestone 4b: custom cover design (JSON). NULL means the automatic design.
    `ALTER TABLE books ADD COLUMN cover TEXT`,
  ],
  [
    // Milestone 4B: physical books. SQLite cannot relax a CHECK constraint or NOT NULL in place, so the
    // books table is rebuilt. This migration is listed in SAFE_REBUILD: foreign keys are switched OFF around it
    // (otherwise DROP TABLE cascades and deletes every shelf link, progress row, highlight, card...), and
    // row counts of every table are verified before COMMIT.
    `CREATE TABLE books_new (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      format TEXT NOT NULL CHECK (format IN ('epub','pdf','physical')),
      file_path TEXT,
      cover_path TEXT,
      genres TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      moods TEXT NOT NULL DEFAULT '[]',
      pages INTEGER,
      status TEXT NOT NULL DEFAULT 'tbr' CHECK (status IN ('tbr','reading','finished','paused')),
      rating INTEGER CHECK (rating BETWEEN 1 AND 5),
      favourite INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_read_at INTEGER,
      finished_at INTEGER,
      cover TEXT,
      ownership TEXT NOT NULL DEFAULT 'owned' CHECK (ownership IN ('owned','borrowed','wishlist')),
      isbn TEXT,
      publisher TEXT NOT NULL DEFAULT '',
      pub_year INTEGER,
      current_page INTEGER CHECK (current_page IS NULL OR current_page >= 0),
      notes TEXT NOT NULL DEFAULT '',
      CHECK (format = 'physical' OR file_path IS NOT NULL)
    )`,
    `INSERT INTO books_new (id,title,author,description,format,file_path,cover_path,genres,tags,moods,pages,status,rating,
       favourite,created_at,last_read_at,finished_at,cover)
     SELECT id,title,author,description,format,file_path,cover_path,genres,tags,moods,pages,status,rating,
       favourite,created_at,last_read_at,finished_at,cover FROM books`,
    `DROP TABLE books`,
    `ALTER TABLE books_new RENAME TO books`,
    `CREATE INDEX idx_books_status ON books(status)`,
    `CREATE UNIQUE INDEX idx_books_isbn ON books(isbn) WHERE isbn IS NOT NULL`,
  ],
];

/** Zero-based indexes of migrations that rebuild a table that other tables reference. */
export const SAFE_REBUILD: ReadonlySet<number> = new Set([4]);

async function tableCounts(db: SqlExecutor): Promise<Map<string, number>> {
  const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
  const m = new Map<string, number>();
  for (const t of tables) {
    const r = await db.all<{ c: number }>(`SELECT count(*) AS c FROM "${t.name}"`);
    m.set(t.name, Number(r[0]?.c ?? 0));
  }
  return m;
}

/**
 * Applies pending migrations, each in its own transaction together with its version bump, so a crash can never
 * leave a half-applied migration or a repeated one. Rebuild migrations additionally run with foreign keys OFF,
 * are checked with PRAGMA foreign_key_check, and must leave every pre-existing table with the same row count;
 * any violation rolls everything back and throws, leaving the user's data untouched.
 */
export async function migrate(
  db: SqlExecutor, migrations: string[][] = MIGRATIONS, rebuild: ReadonlySet<number> = SAFE_REBUILD,
): Promise<number> {
  await db.run('PRAGMA foreign_keys = ON');
  const rows = await db.all<{ user_version: number }>('PRAGMA user_version');
  const current = Number(rows[0]?.user_version ?? 0);
  for (let v = current; v < migrations.length; v++) {
    const rebuilds = rebuild.has(v);
    if (rebuilds) await db.run('PRAGMA foreign_keys = OFF'); // must happen outside a transaction
    try {
      await db.run('BEGIN');
      try {
        const before = rebuilds ? await tableCounts(db) : null;
        for (const stmt of migrations[v]) await db.run(stmt);
        if (before) {
          const broken = await db.all('PRAGMA foreign_key_check');
          if (broken.length > 0) throw new Error(`Migration ${v + 1} would leave ${broken.length} broken reference(s); nothing was changed.`);
          const after = await tableCounts(db);
          for (const [table, n] of before) {
            if (after.get(table) !== n) {
              throw new Error(`Migration ${v + 1} would change the number of rows in "${table}" (${n} to ${after.get(table)}); nothing was changed.`);
            }
          }
        }
        await db.run(`PRAGMA user_version = ${v + 1}`);
        await db.run('COMMIT');
      } catch (e) {
        await db.run('ROLLBACK').catch(() => undefined);
        throw e;
      }
    } finally {
      if (rebuilds) await db.run('PRAGMA foreign_keys = ON');
    }
  }
  return migrations.length;
}
