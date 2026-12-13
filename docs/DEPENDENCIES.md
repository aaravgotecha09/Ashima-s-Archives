# Dependencies, compatibility and licences

Checked on 12 Dec 2026 against the npm registry. All are MIT, free, and need no keys or accounts.

| Package | Version | Licence | Last published | Why | Notes |
| --- | --- | --- | --- | --- | --- |
| react-native | 0.89.0 | MIT | current | Framework | Official template. Needs Node >= 22.13. |
| react | 19.3.0 | MIT | current | UI | Pinned by RN 0.89. |
| @op-engineering/op-sqlite | 19.0.7 | MIT | 2026-12-03 | SQLite | Maintained, supports new architecture, no peer deps required (wasm peer is optional). |
| @react-native-documents/picker | 12.1.0 | MIT | 2026-11-16 | Import EPUB/PDF, copy to private storage | Peer: RN >= 0.79. |
| react-native-safe-area-context | 5.11.1 | MIT | current | Insets for edge-to-edge Android | Part of the official template. |
| react-native-webview | 14.0.1 | MIT | 2026-11-04 | Hosts the EPUB reader page | Its Gradle file declares an old AGP in its own buildscript (common in RN libraries); standard for RN builds but not yet confirmed on this project's Gradle. Typing needs `WebView<object>` (see ReaderScreen). |
| epubjs (bundled, dev dependency) | 0.3.93 | BSD-2-Clause | 2023-09 | EPUB rendering | Not updated since 2023 but stable and widely used. Inlined into the app, never loaded from a CDN. |
| jszip (bundled, dev dependency) | 3.10.2 | MIT or GPL-3.0 (used under MIT) | 2026-09 | EPUB.js needs it to unzip | Inlined. |

Dev only: typescript, jest, eslint, @types/node (to run SQLite tests with Node's built-in `node:sqlite`).

## Planned for later milestones (not installed yet, verify again before adding)

| Package | Milestone | Why | To verify |
| --- | --- | --- | --- |
| react-native-pdf 7.0.5 + react-native-blob-util 1.2.0 | 2b | PDF rendering | **Highest risk.** react-native-pdf's Gradle file pins AGP 7.4.2 and pulls its PDF engine from JitPack (an extra, sometimes flaky repository). Both MIT, last published 2026-08 and 2026-11. Will be added only after the first green build, so a failure can be isolated. Fallback if it will not build: PDF.js inside the existing WebView (no extra native code) |
| react-native-vision-camera 5.2.5 (+ react-native-nitro-image, react-native-nitro-modules) | M4C | Camera and barcode scanning | MIT, published 2026-11. Peer modules add native code: highest-risk addition after the PDF library |
| @react-native-ml-kit/text-recognition 2.0.0 | M4C | On-device cover OCR | MIT, published 2025-09, wraps Google ML Kit (free, offline, Latin script) |
| @notifee/react-native | M5 | Local notifications | Licence and RN 0.89 compatibility |

Anything that fails verification will be replaced, not forced in.
