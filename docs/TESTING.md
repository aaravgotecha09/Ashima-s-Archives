# Testing

## Automated (run in CI before the APK is built)
`npm run typecheck`, `npm test`, `npm run bundle:check`.

| Suite | What it proves |
| --- | --- |
| `recommender.test.ts` | Cold start flagged; genre, mood, author, length, avoid and feedback behave as documented; finished/reading excluded; diversity; reasons come from real matches; similarTo and surpriseMe filters |
| `repo.test.ts` | Migrations idempotent and a version-1 database upgrades to version 2 keeping its data; sessions, memory cards, typography settings, cover designs and migration 4, finish dates (stamped once, backfilled by migration 3), achievements; every table exists; book/shelf/journal/profile/settings CRUD; JSON list round-trips; shelf reorder; cascades; CHECK constraints reject bad ratings; reset clears only learning data. Runs the real SQL on real SQLite (Node's `node:sqlite`) |
| `App.test.tsx` | Boots the whole app in Jest with the real SQL on SQLite and mocked native modules: seeded shelves and spines render, search filters, the import flow adds a book and skips unsupported files, all four tabs render, Discover shows real reasons, profile and theme changes persist |
| `reader.protocol.test.ts` | WebView message parsing rejects malformed input; messages to the page cannot break out of the script; the committed offline reader page matches its sources |
| `ReaderScreen.test.tsx` | With the WebView stubbed and simulated messages: file streamed to the page, progress and chapter saved, percentage not reset to 0 before locations exist, bookmark toggle, highlight stored and drawn, theme and font size persisted, finishing marks the book Finished |
| `Cabinet.test.tsx` | Create a Memory Card end to end: mood, rating, picked quote and thoughts saved, book rating updated, reading time shown; Quote Vault lists and searches highlights |
| `quotes.test.ts`, `stats.test.ts` | Quote search rules; duration formatting and per-book totals |
| `gamification.test.ts` | Streak rules (5-minute days, today still open, broken streaks, month boundaries), XP and level thresholds, tree stages, achievements, weekly quests with Monday start, goals by finish date, 12-week calendar bins, Wrapped for a month, a year and an empty period, Book DNA, timeline |
| `YouScreen.test.tsx` | Progress screen from real seeded data, achievements persisted once, goal change persists, Wrapped, Book DNA and Taste sections render, welcome name saved |
| `library-logic.test.ts` | Cover designs and validation, spine colour follows the cover, smart-search parsing (colour, genre, mood, status, favourite, rating, length, leftover words), journal prompts, shelf palettes |
| `Library.test.tsx` | All four views and the saved choice, smart search on the shelf, long-press preview and add/remove from a shelf, free-text Discover with reasons, the cover designer's output |
| `migration5.test.ts` | The physical-book migration against a populated database: all rows kept in all tables, fields unchanged, constraints, ISBN uniqueness, failure rollback, simulated data loss detected, broken references detected, atomic version bump, fresh install equals upgrade |
| `physical.test.ts` | ISBN validation and ISBN-10 to 13, duplicate detection rules, page progress and automatic status, form validation, Hard-Copy shelf, search words, recommender with hard copies and reread mode |
| `PhysicalBook.test.tsx` | The full Add Physical Book flow on screen: validation messages, saved as PHYSICAL/OWNED with no file, spine indicator, both duplicate warnings, progress percentage and automatic status, favourites and custom shelves, digital books untouched, Discover reread |
| `shelves.test.ts` | Automatic shelf grouping, custom shelf ordering, search filtering, filename helpers |

## Browser test of the reader page (manual, `e2e/reader_browser_test.py`)
Runs the actual reader page (EPUB.js included) in headless Chromium at phone size against a generated EPUB: renders, reads metadata and contents, tap zones turn pages, locations and percentage, jump to chapter, text selection, highlight drawn and removed, dark theme and text size applied, resume at saved position, non-EPUB file reports an error. 23 of 23 pass (includes font family, line height, margins applied to the container, AMOLED black). It also caught that body padding made the next page leak into the margin; margins now live on the container. This found and fixed two real bugs (tap zones measured against the wrong width; no error for a bad file).

## Not automatically tested (needs a device)
- The migration on the phone's real SQLite engine (op-sqlite). Same SQL is tested on Node's SQLite, and the migration verifies row counts itself and rolls back if anything differs.
- How the hard-copy bookplate, ribbon and seal look on a real screen.
- How the progress tree, calendar grid, badges and welcome animation look and feel on a real screen (tests check their data and text, not pixels).
- Time-zone and midnight behaviour on the phone; streaks and calendars use the phone's local time.
- op-sqlite native module on Android (the adapter is 10 lines; the SQL itself is tested).
- File picker and file copy.
- Reading the stored book file into the WebView on a real phone (`fetch` of a `file://` URI plus `FileReader`). If this fails the reader shows "Could not read the book file" with the reason.
- Android WebView behaviour specifically (the browser test used desktop Chromium engine): long-press text selection handles and page-turn feel.
- A truncated (not just non-zip) EPUB: handled by a 40 second timeout that shows an error, not tested.
- Visual layout (jest renders the tree but nothing draws pixels), spine rotation, animations, safe-area insets, keyboard behaviour in sheets.
- The Gradle build itself.

## Manual checklist for the first APK
1. Launch: empty-state screen with an Import button, lamp glow visible.
2. Import 2 EPUBs and 1 PDF at once. Spines appear on a shelf. Import the same file again: it is skipped.
3. Tap a spine: sheet opens. Set author, genres, mood, rating, favourite, status Reading. Save. Book appears under Currently Reading and Favourites.
4. Shelves > create "Test", add a book from its sheet, use the arrows to reorder, delete the shelf: books remain.
5. Force-close and reopen: everything is still there.
6. Discover: pick a mood, try each feedback button, Surprise me.
7. Journal: create, edit, delete an entry linked to a book.
8. Profile: change theme, toggle Reduce motion, choose genres, Reset taste profile.
9. Search box filters shelves; grid toggle works.
10. Rotate the phone and check nothing breaks.

## Manual checklist additions for the reader
11. Open an imported EPUB: it opens within a few seconds, shows pages, toolbar appears on centre tap.
12. Turn pages by tapping edges and swiping. Close and reopen: same page.
13. Contents jumps to a chapter. Star adds a bookmark; Notes lists it.
14. Long-press a word, drag, pick a colour: text stays highlighted after reopening the book. Add a note, edit it, delete it.
15. Aa: switch dark / sepia, make text bigger; setting is remembered on next open.
16. Read to the end: book moves to Finished.
17. Import a renamed non-EPUB file as .epub: you see "could not be opened", not an endless spinner.
