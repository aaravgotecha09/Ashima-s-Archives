# Ashima's Archive

A private, offline-first reading app for Android: a wooden-library bookshelf for your own EPUB and PDF files,
a reading journal, and a recommendation engine that runs entirely on the phone.

No accounts, no ads, no paid services, no API keys. In the release build the app declares no internet permission.

## Status: Milestone 4B done (7 of 17 milestones)

The full plan, with every milestone, its status and which one produces the final APK, is in `docs/ROADMAP.md`. The final release APK comes from Milestone 11.

## What works in Milestone 1

- Wooden shelf library with generated book spines, brass bands, lamp glow, tap-lift and entrance animations. Three themes (Walnut, Midnight, Paper), shelf or grid layout, reduce-motion switch.
- Import EPUB and PDF files with the system file picker. Files are copied into private app storage.
- Automatic shelves (Currently Reading, Favourites, To Be Read, one per genre, Paused, Finished) plus custom shelves you create, rename, delete and reorder.
- Per book: title, author, pages, status, 1 to 5 rating, favourite, genres, moods, tags.
- Reading journal with book link, mood, rating and tags.
- Taste profile and Discover tab: mood picker, ranked suggestions with the real reasons, Like / Not for me / Already read / Hide / More like this, Surprise me.
- Everything persists in SQLite on the device.

## What works in Milestone 2a (EPUB reader)

- Open any imported EPUB from the book sheet ("Start reading" / "Continue reading (34%)").
- Paginated reading. Tap the right edge for the next page, the left edge for the previous page, the middle to show or hide the toolbar. Swipe also turns pages.
- Your position is saved on every page turn and restored next time. Progress percentage and chapter name are shown.
- Contents (table of contents) with jump-to-chapter.
- Bookmarks (star at the top), listed in Notes with jump and delete.
- Highlights: press and hold a word, drag to select, pick a colour. Optional notes on any highlight. Highlights are redrawn every time you open the book.
- Reading settings: page colour (light, sepia, dark) and text size, remembered between sessions.
- Opening a to-be-read book marks it Reading; reaching the end marks it Finished. If the author field is empty it is filled from the EPUB metadata.
- EPUB.js and JSZip are bundled inside the app; reading needs no internet.

## What works in Milestone 3

- Reading session timer: every time the reader is open it records a session; the toolbar shows minutes this session. Total reading time per book is kept.
- Memory Cabinet (new tab): finishing a book offers a Memory Card with your rating, completion date, favourite quote (pick a highlight or type one), thoughts, the mood you felt, and total reading time. Cards can be edited or deleted later; finished books without a card are listed.
- Quote Vault: every highlight from every book in one searchable list (text, notes, title, author).
- Reader typography: font (serif, sans, mono), text size, line spacing, side margins, plus a pure-black AMOLED page colour.

## What works in Milestone 4

All computed on the phone from your own reading data. The Profile tab is now **You** with four sections.

- Progress: level and XP, a progress tree that grows (seed, sprout, sapling, young tree, great tree, blooming tree), reading streak (a day counts after 5 minutes), monthly and yearly book goals you can change, weekly quests, a 12-week reading calendar, 19 collectible achievements that keep their unlock date, library decorations, and a timeline of finished books.
- Wrapped: monthly and yearly statistics (books, time, days read, longest session, top genre and mood, average rating, busiest weekday, favourite book).
- Book DNA: a reading personality such as "The Cosy Dreamer" with genre and mood shares, from your finished, rated and favourite books.
- Taste and settings: your previous Profile screen, plus the name used in the opening message ("Welcome back, Ashima").
- Library: unlocked decorations and your current streak appear in the header.
- XP is based on minutes read, not pages, because EPUBs have no fixed pages.

## What works in Milestone 4A

- Four library views: shelves, grid, list, cover wall.
- Generated covers for every book and a cover designer (colour, pattern, symbol); the spine takes its colour from the cover.
- Shelf style: wood (match theme, walnut, oak, cherry, ebony, pine), wallpaper (plain, stripes, dots, panelled), lighting (warm lamp, candlelight, moonlight, dimmed).
- Long-press a book for a preview card (title, author, rating, progress, add to shelf).
- Smart search in the Library: "blue romance", "unread fantasy", "my favourites". Free-text mood search in Discover: "something that makes me cry". Both are keyword rules, offline, not AI.
- Journal prompts from templates.

## What works in Milestone 4B: Physical (hard-copy) books

For books she owns on paper, with no EPUB or PDF.

- Library has an **Add Physical Book** button. Fields: title, author, genre, ISBN, publisher, publication year, total pages, current page, description, personal notes, and a cover (automatic, or design one with the cover designer).
- Stored as format PHYSICAL and ownership OWNED, with no file. Existing EPUB and PDF books are not affected.
- Progress: enter the current page and total pages; the percentage is calculated. Choose Not started, Reading or Finished; typing a page starts Reading automatically, and the last page finishes the book. Saved in SQLite.
- Same wooden shelves as digital books, with a hard-copy indicator (a brass "HC" bookplate and red ribbon on the spine, an "HC" seal on covers) and the label "One of your hard-copy books". They also appear on an automatic Hard-Copy Books shelf.
- Can be favourites, sit on custom shelves and in any genre shelf, and are found by smart search ("my hard copy fantasy").
- Recommendations include them (genres, ratings, reading history, page count). Discover has "Something new to read" and "Reread one I own". The engine only ever suggests books already in her library, so it never suggests a book she owns as a new purchase.
- Duplicate check: ISBN first (ISBN-10 and ISBN-13 are treated as the same), otherwise title and author. An ISBN match offers only "Open existing". A title and author match also offers "Add anyway" (it may be a different edition).
- Safe database migration (schema version 5). See `docs/DATABASE.md` for the schema changes and the safety design.
- Not yet: camera scanning of covers or barcodes (Milestone 4C). There is no scan button until it works.
- Hard copies do not record reading sessions or minutes, so they count toward finished books and goals but not toward reading time or streaks.

## Build the APK with GitHub Actions

Short version (full steps with screenshots-free detail in `docs/GUIDE.md`, section 4):

1. Push this folder to a GitHub repository (`git init -b main`, `git add -A`, `git commit`, `git remote add origin ...`, `git push -u origin main`).
2. Open the repository, tab **Actions**, workflow **Build Android APK**, **Run workflow** (it also runs on every push to `main`).
3. The workflow runs typecheck, all tests, a JavaScript bundle check, then Gradle. When green, download **ashimas-archive-debug-apk** (and **ashimas-archive-release-apk** if present) from the run's Artifacts.
4. Install the APK on the phone. Installing over an older build keeps your data; the database upgrades itself on first launch.

If a run fails, send the last ~80 lines of the failed step.

## Not built yet (so no buttons for it exist)

- Reading PDFs. They import and sit on the shelf; the book sheet says PDF reading is coming (Milestone 2b).
- Search inside a book, text-to-speech, page-turn animations.
- Reminders and Do Not Disturb.
- Reading the title and cover out of the EPUB. Titles come from the file name and you can edit them (author is filled automatically when empty).

## Build the APK with GitHub Actions (no Android Studio needed)

1. Create a free GitHub account if you do not have one, then create a new empty repository (any name, Private is fine). Do not add a README or licence.
2. Unzip the project. Open a terminal in the project folder (the one containing `package.json`) and run:

   ```
   git init -b main
   git add -A
   git commit -m "Ashima's Archive milestone 1"
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```

   When asked for a password, use a GitHub personal access token (GitHub > Settings > Developer settings > Tokens, "repo" scope), or use GitHub Desktop instead: File > Add local repository > Publish.
3. Open the repository on GitHub, go to the **Actions** tab, choose **Build Android APK** and press **Run workflow**. (It also runs automatically on every push to `main`.)
4. Wait about 10 to 20 minutes the first time. When the run turns green, open it and download **ashimas-archive-debug-apk** from "Artifacts" at the bottom. Unzip it to get `app-debug.apk`.
5. Copy the APK to the phone and open it. Android will ask you to allow installing from this source. Allow it for that one app (your browser or Files app).

The workflow also builds `ashimas-archive-release-apk`: a faster release-mode build, signed with the debug key, which has no internet permission. Prefer that one for daily use if it is present.

If the run fails: open the failed step, copy the last ~80 lines of the log, and send them over.

## Develop locally (optional)

Requires Node 22.13+, JDK 17, Android SDK 37.

```
npm ci
npm run typecheck
npm test
npm run bundle:check      # Metro production bundle, same as CI
npm run build:reader      # regenerate the offline reader page after editing reader/reader.js
cd android && ./gradlew assembleDebug
```

## Project layout

```
App.tsx                      app shell and bottom tabs
src/app/AppContext.tsx       opens the database, loads data, exposes theme and reload()
src/db/                      schema + migrations, repository (all SQL), op-sqlite adapter
src/domain/                  types, shelf-building logic (pure)
src/recommender/engine.ts    offline recommendation engine (pure)
src/import/                  file picker import, filename helpers
src/components/              spines, shelves, lamp, book sheet, shelf manager, UI primitives
src/screens/                 Library, Discover, Journal, Profile, Reader
src/reader/                  WebView protocol, file reading, generated offline reader page
reader/reader.js             code that runs inside the WebView (EPUB.js glue)
scripts/build-reader.js      inlines JSZip + EPUB.js + reader.js into src/reader/generated
e2e/                         browser test for the reader page (optional, needs Playwright)
src/theme/themes.ts          three palettes
__tests__/                   engine, database and shelf tests
docs/                        architecture, dependencies, recommender, testing
.github/workflows/           APK build
```

Start with `docs/GUIDE.md` (what is what, how to build, install and use). Other details are in `docs/`.
