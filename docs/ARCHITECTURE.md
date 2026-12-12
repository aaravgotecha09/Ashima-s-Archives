# Architecture

## Layers

1. **UI** (`src/screens`, `src/components`): React Native views. They read from the store and call repository functions.
2. **Store** (`src/app/AppContext.tsx`): one provider. On start it opens the database, runs migrations, loads every table into memory (the data is small), and exposes `reload()`. Every write goes through the repository, then `reload()`.
3. **Repository** (`src/db/repo.ts`): the only place SQL lives. Takes a `SqlExecutor`, so the same code runs on the phone and in tests.
4. **Database** (`src/db/schema.ts`, `database.ts`): versioned migrations tracked with `PRAGMA user_version`, each in a transaction. `database.ts` adapts op-sqlite to `SqlExecutor`.
5. **Domain** (`src/domain`, `src/recommender`): pure TypeScript with no React Native imports, which is why it is fully unit-tested.

## Why these choices

- **Load everything, no query layer in the UI.** A personal library is hundreds of rows, not millions. This removes a whole class of stale-data bugs.
- **State-based tabs instead of React Navigation.** Four top-level screens and modal sheets. Fewer native dependencies means fewer ways for the first CI build to fail. Navigation can be added in Milestone 2 if the reader needs it.
- **No gradient, SVG or image libraries.** The wood, spines and lamp are layered Views, so there is no extra native code to compile.
- **Files stay private.** `keepLocalCopy` copies each import to the app's document directory. The app does not request storage permissions.

## Database tables

`books`, `shelves`, `shelf_books`, `reading_progress`, `bookmarks`, `highlights`, `journal_entries`, `taste_profile`,
`recommendation_feedback`, `reminders`, `reading_sessions`, `settings`, (migration 2) `memory_cards`, and (migration 3) `achievements` plus a `finished_at` column on `books`.
Foreign keys cascade: deleting a book removes its shelf links, progress, bookmarks, highlights and feedback;
journal entries survive with the book link cleared; deleting a shelf never deletes books.
Tables for later milestones already exist so those milestones need no destructive migration.

**Changing the schema:** never edit an existing migration; append a new array to `MIGRATIONS`.

## Android build notes

- React Native 0.89, new architecture on, Hermes on, Gradle 9.4.1, compileSdk 37, minSdk 24 (all from the official template).
- `debuggableVariants = []` in `android/app/build.gradle` makes the debug APK embed the JS bundle; otherwise a debug APK expects a Metro server and shows a red screen.
- Only `armeabi-v7a` and `arm64-v8a` are built (all current phones); emulators on x86 are not supported by this CI build.
- `INTERNET` is declared only in `src/debug`. Release builds have no network permission.

## Migration safety (important for M4B)

SQLite cannot change a CHECK constraint or drop NOT NULL in place, so adding the `physical` book format means rebuilding the `books` table. Verified in the sandbox: if the rebuild runs with foreign keys ON, `DROP TABLE books` cascades and deletes every shelf link, progress row, bookmark, highlight, session and card. The migration runner therefore needs a per-migration option that runs `PRAGMA foreign_keys=OFF` before the transaction and `PRAGMA foreign_key_check` plus `foreign_keys=ON` after it, and a test that upgrades a populated database and checks nothing was lost.
