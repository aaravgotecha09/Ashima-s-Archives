# Database schema

SQLite on the phone, file `ashimas_archive.db`. Versioned with `PRAGMA user_version`; the migrations are in `src/db/schema.ts`.
Current schema version: **5**.

## Migration history

| Version | Milestone | Change |
| --- | --- | --- |
| 1 | M1 | All base tables: books, shelves, shelf_books, reading_progress, bookmarks, highlights, journal_entries, taste_profile, recommendation_feedback, reminders, reading_sessions, settings |
| 2 | M3 | memory_cards table, index on reading_sessions(book_id) |
| 3 | M4 | books.finished_at (backfilled for already-finished books), achievements table |
| 4 | M4A | books.cover (JSON cover design, NULL means automatic) |
| 5 | M4B | **books table rebuilt** to support hard-copy books (details below) |

## The books table after version 5

| Column | Type | Notes |
| --- | --- | --- |
| id | TEXT PK | |
| title | TEXT NOT NULL | |
| author | TEXT NOT NULL | default '' |
| description | TEXT NOT NULL | default '' |
| format | TEXT NOT NULL | **'epub', 'pdf' or 'physical'** (was epub/pdf only) |
| file_path | TEXT | **now nullable.** A CHECK still requires it for epub and pdf: `format = 'physical' OR file_path IS NOT NULL` |
| cover_path | TEXT | reserved for photo covers (M4C) |
| genres, tags, moods | TEXT NOT NULL | JSON arrays |
| pages | INTEGER | total pages (hard copies: typed in; digital: optional) |
| status | TEXT NOT NULL | tbr, reading, finished, paused |
| rating | INTEGER | 1..5 |
| favourite | INTEGER NOT NULL | 0 or 1 |
| created_at, last_read_at, finished_at | INTEGER | finished_at is stamped once, when a book first becomes Finished |
| cover | TEXT | JSON cover design |
| **ownership** | TEXT NOT NULL | **new.** 'owned' (default), 'borrowed' or 'wishlist'. Only 'owned' is used today |
| **isbn** | TEXT | **new.** Normalised ISBN-13. A partial unique index makes a repeated ISBN impossible; any number of books may have none |
| **publisher** | TEXT NOT NULL | **new.** default '' |
| **pub_year** | INTEGER | **new.** |
| **current_page** | INTEGER | **new.** Hard copies only; must be NULL or 0 or more |
| **notes** | TEXT NOT NULL | **new.** Personal notes, default '' |

Indexes on books: `idx_books_status`, and the partial unique `idx_books_isbn ON books(isbn) WHERE isbn IS NOT NULL`.

Reading progress of a hard copy lives in `books.current_page` and `books.pages` (percentage is computed). Digital books keep using `reading_progress`.

## Why migration 5 is a rebuild, and how it is made safe

SQLite cannot relax a CHECK constraint or drop NOT NULL in place. The standard fix is: create `books_new`, copy the rows, drop `books`, rename `books_new` to `books`.

The danger, verified in a test: with foreign keys ON, `DROP TABLE books` behaves like a delete of every row and the `ON DELETE CASCADE` rules wipe the shelf links, reading progress, bookmarks, highlights, memory cards, sessions and feedback. So the migration runner does this for rebuild migrations (`SAFE_REBUILD`):

1. `PRAGMA foreign_keys = OFF` (outside any transaction, where it takes effect).
2. `BEGIN`, then count the rows of every existing table.
3. Run the migration statements.
4. Run `PRAGMA foreign_key_check`: any broken reference aborts.
5. Count the rows again: **every pre-existing table must have exactly the same row count**, otherwise abort. This is a second line of defence that holds even if the foreign-key pragma were ignored.
6. Set `user_version` inside the same transaction, then `COMMIT`.
7. On any error: `ROLLBACK`, rethrow. In all cases foreign keys are switched back ON.

The version number is now written inside the transaction for all migrations. Before M4B it was written after the commit, so a crash in between would have re-run a migration and failed on the next launch.

If a migration fails, nothing is changed, the app shows "The library could not open its database" with the reason, and all existing data is intact.

## What the tests prove (`__tests__/migration5.test.ts`)

- A version-4 database with rows in all 13 data tables upgrades with identical row counts, every old book field identical, shelf links and cards still attached, foreign keys back on.
- New columns default correctly on old rows; physical books need no file; digital books still do; bad format, ownership and page values are rejected; cascades work again afterwards.
- ISBN uniqueness.
- A failure at the first statement rolls back, leaves data and version untouched, and the same upgrade works once the obstacle is removed.
- A migration that would lose child rows (simulated) is detected, rolled back and reported.
- A migration that leaves broken references is rolled back.
- A failed migration never advances the version.
- A fresh install and an upgraded database end with an identical books table.

Not covered by tests: the same upgrade on the real phone database engine (op-sqlite). The sandbox runs the same SQL on Node's SQLite. The row-count check is there so that any difference in behaviour on the phone fails safe.
