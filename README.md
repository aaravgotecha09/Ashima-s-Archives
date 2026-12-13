# Ashima's Archive: The Complete Edition

A private, offline-first reading app for Android: a wooden-library bookshelf for your own EPUB and PDF files, a reading journal, an immersive library room, and a recommendation engine that runs entirely on the phone.

No accounts, no ads, no paid services, no API keys. The release build declares no internet permission.

## Status: Milestone 11 Complete

The full application is now complete, including PDF reading, scanner, reading mode, reminders, advanced reader settings, offline smart recommendations, companion features, audio features, and the immersive library room.

## Features

- **Library & Bookshelves**: Immersive wooden-library room with depth, parallax shelves, and drag-and-drop book reordering. Three themes, varied lighting, and custom wallpaper.
- **Reading**: Fully featured EPUB reader (bookmarks, highlights, notes, multi-colour themes) and PDF reader (vertical scroll, zoom, bookmarks).
- **Physical Books**: Add books you own on paper, track progress by page, and scan them using the in-app scanner (OCR + Barcode).
- **Gamification**: Streaks, XP, levels, achievement tree, quests, goals, Wrapped reports, Book DNA.
- **Companion Features**: Reading pet, Character room, Book moodboard, Vocabulary vault.
- **Accessibility & Settings**: Reading mode (auto-DND), reading reminders, advanced reader settings (font, spacing, margins), accessibility pass (screen reader, reduced motion).
- **Offline Intelligence**: Recommender (content-based), monthly/yearly reports, quote discovery.
- **Audio**: Text-to-speech for e-books and local audiobook player.
- **Safety**: Secure database migrations (version 5), full backup and restore functionality.

## Build the APK with GitHub Actions

1. Push this folder to a GitHub repository (`git init -b main`, `git add -A`, `git commit -m "Ashima's Archive Complete"`, `git remote add origin ...`, `git push -u origin main`).
2. Open the repository on GitHub, go to the **Actions** tab, choose **Build Android APK**, and press **Run workflow**.
3. When the run turns green, download the **ashimas-archive-release-apk** from "Artifacts".
4. Copy the APK to the phone and install it (allow installs from unknown sources if requested).

## Build Locally (requires environment setup)

Requires Node 22.13+, JDK 17, Android SDK 37.

```bash
npm ci
cd android
./gradlew assembleRelease
```
