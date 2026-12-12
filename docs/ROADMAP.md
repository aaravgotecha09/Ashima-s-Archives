# Roadmap: Ashima's Archive

Last updated at Milestone 4B. 17 milestones in total: 7 done, 10 remaining. The final release APK comes from **M11**.

Status words: Done = written and tested in the build sandbox (the real APK build and phone testing are still outstanding for everything, see GATE below). Pending = not started.

## GATE: first green GitHub Actions build
Milestones marked (native) add Android native code or libraries. A mistake there can break the whole APK, and the sandbox cannot run Gradle. They start only after you confirm that the current project builds and installs. Pure TypeScript milestones can run before the gate.

## All milestones

| # | Name | Status | Native? |
| --- | --- | --- | --- |
| M0 | Project foundation and APK build pipeline | Done | |
| M1 | Core library: shelf UI, SQLite, import, journal, taste profile, offline recommender | Done | |
| M2A | EPUB reader | Done | |
| M3 | Memory Cabinet, reading sessions, Quote Vault, reader typography | Done | |
| M4 | Stats and gamification, Wrapped, Book DNA, welcome animation | Done | |
| M4A | Library experience: 4 views, covers, shelf customization, preview, smart search | Done | |
| M4B | Physical Book Library (core): hard-copy books without a file | Done | |
| M2B | PDF reader | Pending | native |
| M4C | Physical Book Scanner: camera, ISBN barcode, OCR | Pending | native |
| M6 | Reading Mode and Do Not Disturb | Pending | native |
| M5 | Reading reminders | Pending | native |
| M7 | Reading experience II | Pending | |
| M8 | Smart (offline) features | Pending | |
| M9A | Companion features (pure) | Pending | |
| M9B | Listening: text-to-speech and audiobooks | Pending | native |
| M10 | Library room: 2.5D depth, drag and drop, expanding room | Pending | |
| M11 | Final polish, backup and export, release APK | Pending | |

Suggested order of work from here: the GATE (your first green build), then M2B, M4C, M6, M5, then M7, M8, M9A, M9B, M10, M11. Pure-code milestones (M7, M8, M9A, M10) can also run before the gate if you prefer.

## Details

### M0 Foundation (Done)
React Native 0.89 project, Gradle config, JS bundled into debug APK, GitHub Actions workflow with typecheck, tests, bundle, debug and release APK artifacts.

### M1 Core library (Done)
Wooden shelf UI with spines and lamp, 3 themes, import EPUB/PDF, automatic and custom shelves, book details (author, pages, status, rating, favourite, genres, moods, tags), journal, taste profile, Discover with reasons and feedback, Surprise me (Book Roulette), SQLite with versioned migrations.

### M2A EPUB reader (Done)
Paginated reader, tap and swipe page turns, saved position, contents, bookmarks, multi-colour highlights with notes, light/sepia/dark pages, text size, fully offline (EPUB.js bundled).

### M3 Memory Cabinet (Done)
Reading session timer, Memory Card per finished book (rating, date, favourite quote, thoughts, mood, reading time), Quote Vault with search, font choice, line spacing, margins, AMOLED black.

### M4 Stats and gamification (Done)
Streaks, XP and levels, progress tree, 19 achievements, weekly quests, monthly and yearly goals, 12-week calendar, library decorations, Reading Wrapped (monthly, yearly), Book DNA, timeline, "Welcome back, Ashima".

### M4A Library experience (Done)
Shelves, grid, list and cover-wall views; automatically generated covers and a cover designer (12 colours, 5 patterns, 12 symbols) with the spine colour taken from the cover; 5 woods, 4 wallpapers, 4 lighting moods; long-press preview card (title, author, rating, progress, add to shelf); natural-language shelf search ("that blue romance book"); free-text mood search ("something that makes me cry"); journal prompts.

### M4B Physical Book Library, core (Done)
Everything about hard-copy books except the camera:
- New format `physical` and ownership `owned`. Database migration 5 rebuilds the books table (needed because the format column only allows epub/pdf and a file is required). The migration runner gets a safe mode that turns foreign keys off around the rebuild, with a test proving shelf links, progress, highlights, cards and sessions survive. Verified in the sandbox: a naive rebuild deletes them.
- Add a physical book manually: title, author, genre, ISBN, total pages, cover design.
- Special physical-book indicator on spine, cover and list, plus the label "One of your hard-copy books".
- Manual progress: current page and total pages, percentage, optional finish.
- Favourites, custom shelves, recommender and search include physical books.
- Duplicate check: same ISBN, or same title and author.
- No file needed; reader button hidden for physical books; EPUB and PDF books untouched.
- A "Scan a Physical Book" entry point arrives with M4C. Until then the manual form is the only way, and there is no scan button that does nothing.
- Delivered: Add Physical Book form, migration 5 with the safe runner (see docs/DATABASE.md), ownership, current page and percentage, status auto-follows the page, hard-copy indicator and label, Hard-Copy Books shelf, shelves, favourites, smart search words, recommender and reread mode, duplicate detection by ISBN then title and author.

### M2B PDF reader (Pending, native)
react-native-pdf plus react-native-blob-util, or PDF.js in the existing WebView if the native route will not build. Page position, bookmarks, notes. Text highlighting in PDFs is limited.

### M4C Physical Book Scanner (Pending, native)
- "Scan a Physical Book" button and live camera.
- ISBN barcode scanning (on-device ML Kit via the camera library). Works offline for reading the number.
- Cover OCR to suggest title and author (on-device ML Kit text recognition, free).
- Photo of the cover saved as the book's cover, spine colour taken from the photo.
- Review screen to correct title, author, genre, cover before saving. Manual entry if nothing is recognised.
- Duplicate check by ISBN, then title and author.
- Candidate libraries (checked 12 Dec 2026): react-native-vision-camera 5.2.5 (MIT, needs react-native-nitro-image and react-native-nitro-modules), @react-native-ml-kit/text-recognition 2.0.0 (MIT, last released Sept 2025).
- Decision needed from you: a barcode gives only the ISBN number. Turning an ISBN into a title and author needs either a lookup service online (Open Library is free and keyless, but it needs the internet permission the release build does not have today) or OCR from the cover. Default plan: no internet, OCR plus manual correction. Tell me if you want the optional online lookup.

### M6 Reading Mode and Do Not Disturb (Pending, native)
One-tap Reading Mode, automatic Do Not Disturb with the proper Android notification-policy permission (no Accessibility Service), allow calls, contact and repeat-caller exceptions, restore the previous state on exit, session timer, notification-free dashboard, optional dimming, scheduled Reading Mode, "return to reading" nudge.

### M5 Reading reminders (Pending, native)
Local notifications (notifee), daily reminder time and days, quiet hours, return-to-reading reminder. Optional: streak-at-risk reminder.

### M7 Reading experience II (Pending)
Page-turn animation and optional page-turn sound, customizable reading toolbar, custom reader colour themes, more bundled fonts, landscape and portrait verification, progress shown as estimated pages and chapters, distraction-free defaults.

### M8 Smart offline features (Pending)
Monthly reading report (extends Wrapped), quote discovery by theme (keyword and tag based), improved recommender using EPUB metadata and tags, "Book Matchmaker" from favourite characters you enter.
Not possible under your free and offline rule, so I will not fake them: asking questions about the book, a spoiler-safe book assistant, generated summaries, character relationship maps, AI-generated covers. These need a language or image model. Options if you want them later: a small on-device model (large download, slow, modest quality) or a keyed online service (breaks the no-API rule). The procedural cover designer from M4A is the offline substitute for AI covers.

### M9A Companion features, pure code (Pending)
Reading Companion pet that grows with reading, Character Room board, Book Moodboard collage (from cover colours and quotes), Vocabulary Vault (words and definitions you enter).

### M9B Listening (Pending, native)
Text-to-speech for EPUBs using the phone's built-in voices, and playback of audiobook files you import.

### M10 Library room (Pending)
2.5D depth and parallax shelves, drag and drop books between shelves, a room that expands as the library grows, animated book detail opening, custom shelf colours, covers extracted from EPUBs.
A true 3D engine is not planned: it would be heavy on mid-range phones. Tell me if you want me to evaluate it.

### M11 Final release (Pending)
Backup and export/import of all data (including physical books), accessibility pass, performance pass on large libraries, final test checklist on a real phone, release signing with a key you control, final APK. This is the milestone that delivers the complete app with every feature above that is feasible.
