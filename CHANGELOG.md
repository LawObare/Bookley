# Changelog

All notable changes to Bookley are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.8] - 2026-12-29

Fixes washed-out text under highlights by compositing highlight strokes directly on the PDF canvas.

### Fixed
- **Crisp Text Under Highlights**: Added `src/reader/highlightCanvas.ts` to composite highlight annotations directly onto the PDF `<canvas>` with Canvas 2D `multiply` (or `screen` for inverted `smart` dark paper), bypassing CSS `mix-blend-mode` drops on WebKitGTK and GPU-composited layers.
- **Clean Cache & Preview Sync**: Kept an un-highlighted `baseCanvasRef` in `PdfPageCanvas.tsx` (so `sharedPageBitmapCache` never bakes in highlights), avoided double-applying dark-paper filters, synced live eraser and touch-sweep highlight previews from `PageAnnotationLayer.tsx`, and kept the SVG highlight layer as a fallback when `ctx.filter` is unsupported.

### Changed
- **Direct Download Links**: Updated `README.md` links and commands to `v0.1.8`.

## [0.1.7] - 2026-12-28

Fixes Windows bookshelf drag-and-drop, page flip stability, random zoom panning, sidebar animations, and the empty-screen launch flash.

### Fixed
- **Empty-Screen Launch Flash**: Removed the default empty-array fallback in `useLiveQuery` (`src/hooks/useLibrary.ts`) and passed `isLoading` into `LibraryView` so `<EmptyState />` does not flash before IndexedDB resolves on startup.
- **Windows Book Dragging**: Disabled WebView2 native `dragDropEnabled` in `src-tauri/tauri.conf.json` and replaced HTML5 drag-and-drop on books in `StandingBookshelf.tsx` with Pointer Events, a floating drag pill preview, edge auto-scroll, and post-drag click suppression.
- **Page Flip Stability**: Moved `isPageTurning` to a ref, read `stageSizeRef.current` inside the WebGL `foldRenderer` to avoid recreating contexts on resize/sidebar toggle, debounced `ResizeObserver` updates by 140ms, and skipped redundant canvas paints via `lastRenderedKeyRef`.
- **Random Zoom Panning**: Added `overflowAnchor: 'none'` on the reader stage, anchored zoom to `[data-zoom-surface="true"]` for two-page spread clamping, cleared sticky desktop pans when `e.buttons === 0`, and added a `waitingForAllFingersUp` guard after releasing a mobile pinch gesture.

### Added
- **Smooth Sidebar & Sheet Animations**: Added `AnimatePresence` + `motion.div` open/close animations to desktop Contents and Notes panels (skipping transitions while resizing and respecting `prefers-reduced-motion`) and animated the mobile reader sheet backdrop and slide transition.

### Changed
- **Direct Download Links**: Updated `README.md` links and commands to `v0.1.7`.

## [0.1.6] - 2026-12-28

Restores the Bookley adaptive launcher icon in CI-built Android APKs.

### Fixed
- **Android Launcher Icon in CI Releases**: Anchored `.gitignore` rules to `/android`, `/ios`, and `/src-tauri/icons/ios` so `src-tauri/icons/android/` is tracked in Git instead of silently ignored during GitHub Actions builds (previous CI APKs `v0.1.1`-`v0.1.5` had fallen back to Capacitor's default icon).
- **Android Icon Preparation Guard**: Updated `scripts/prepare-android.mjs` to fail loudly if `src-tauri/icons/android/` is missing and to sync `mipmap-anydpi-v26/ic_launcher_round.xml` with `mipmap-anydpi-v26/ic_launcher.xml`.

### Changed
- **Direct Download Links**: Updated `README.md` links and commands to `v0.1.6`.

## [0.1.5] - 2026-12-28

Windows x64 NSIS installer builds with signed in-app auto-updates, unified multi-OS updater manifests, and tightened release URL validation.

### Added
- **Windows x64 NSIS Installer**: Added `src-tauri/tauri.windows.conf.json` (`targets: ["nsis"]`) and a `build-windows` (`windows-latest`) GitHub Actions job building `Bookley_<ver>_x64-setup.exe` and its `.sig` updater signature on every tagged release.
- **Unified Multi-OS Updater Manifest**: Moved `latest.json` assembly into the `release` job so a single manifest covers Linux (`linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64`) and Windows (`windows-x86_64-nsis`, `windows-x86_64`), and included `Bookley_*.exe` in `SHA256SUMS.txt`.
- **Windows Updater Detection & Fallback**: Extended `desktop_install_kind()`, `DesktopInstallKind`, and `useAppUpdater.ts` to recognize `nsis` and `msi` bundles, added direct NSIS fallback URL building with a **Download installer** label in `LibraryView.tsx`, and added unit tests covering Windows fallbacks and shell metacharacter rejection.

### Security
- **Hardened Release URL Allowlist**: Tightened `open_release_url()` in `src-tauri/src/lib.rs` and `isAllowedReleaseUrl()` in `src/hooks/updaterUtils.ts` to allow only safe ASCII URL characters under `https://github.com/LawObare/Bookley/releases/`, preventing Windows `cmd` shell metacharacters.

### Changed
- **Documentation**: Added Windows x64 installer instructions (including the unsigned SmartScreen note) and `v0.1.5` direct download links to `README.md`, and updated `SECURITY.md` and `docs/06-native-packaging.md`.

## [0.1.4] - 2026-12-28

Cross-platform in-app update support for Android and Linux `.deb` installs, multi-bundle updater signing in CI, and single-source-of-truth app versioning.

### Added
- **Android In-App Update Checks**: Added quiet post-launch and manual footer **Check for updates** checks on Capacitor Android via a read-only, preflight-free `GET` against `https://api.github.com/repos/LawObare/Bookley/releases/latest` (10s abort timeout), displaying a **Download APK** banner that opens the signed `.apk` in the system browser for seamless in-place upgrades.
- **Linux `.deb` Signed Auto-Updates**: Updated `.github/workflows/release.yml` to stage `Bookley_<ver>_amd64.deb.sig` alongside `Bookley_<ver>_amd64.AppImage.sig` and publish `linux-x86_64-deb`, `linux-x86_64-appimage`, and backwards-compatible `linux-x86_64` entries in `latest.json`. Added **Retry update**, **Download .deb**, and **Copy apt command** fallback actions in `LibraryView.tsx` if `pkexec` authentication is canceled or unavailable.
- **Desktop Install-Kind & Safe Release Opener**: Added desktop-only Tauri commands `desktop_install_kind` (`flatpak`, `snap`, `appimage`, `deb`, `other`) and allowlisted `open_release_url` (restricted to `https://github.com/LawObare/Bookley/releases/`) in `src-tauri/src/lib.rs`, keeping Flatpak and Snap on manual footer checks with **View release** links.
- **Updater Helpers & Tests**: Added `src/hooks/updaterUtils.ts` (strict semver comparison, release URL allowlisting, Android release parser, desktop fallback URL and `apt` command builders) with 11 unit tests in `src/hooks/__tests__/updaterUtils.test.ts`.

### Changed
- **Single Source of Truth for App Version**: Exposed `__APP_VERSION__` from `package.json` via `vite.config.ts` and `src/vite-env.d.ts`, consumed by both `useAppUpdater.ts` and `LicensesModal.tsx`.
- **Documentation & Mobile Footer**: Allowed the Library footer to wrap cleanly on narrow phone widths and synced `SECURITY.md`, `README.md` (`v0.1.4` direct install links and update docs), and `docs/06-native-packaging.md`.

## [0.1.3] - 2026-12-28

Shelf selection on PDF upload, 3D right-side bookshelf overlap fix, neutral empty-library illustration, and refreshed bookshelf screenshots.

### Added
- **PDF Upload Shelf Picker**: Choose the destination shelf (*General* or any custom shelf, defaulting to the last-used shelf) or create a new shelf inline via the **Add to shelf** modal when uploading PDFs, with password-locked PDFs preserving the selected shelf.
- **Per-Shelf Quick Upload**: Added a quiet `+` button beside each shelf's customize and delete controls to import PDFs directly onto that shelf.
- **Upload Shelf Helper & Tests**: Added optional `categoryId` forwarding through `useLibrary().importFiles()` and `resolveUploadCategoryId()` validation in `src/db/importPdf.ts` with unit tests in `src/db/__tests__/db.test.ts`.

### Fixed
- **Right-Side 3D Bookshelf Overlap**: Moved 3D perspective (`perspective: 1400px`, `perspectiveOrigin: 50% 32%`) from the shared shelf row container onto each individual book wrapper in `StandingBookshelf.tsx` and added subtle back-cover shading, eliminating right-side book direction flips and overlap.

### Changed
- **Neutral Empty-Library Illustration**: Replaced the previous Storyset character SVG (`src/assets/illustrations/empty-library.svg`) with original neutral wooden-bookshelf vector artwork matching Light and Dark modes, and updated `THIRD_PARTY_LICENSES.md` (`5` -> `4` Storyset illustrations).
- **Refreshed Documentation & Screenshots**: Refreshed all four bookshelf screenshots under `docs/screenshots/`, updated `README.md` with `v0.1.3` direct download links, one-line Linux install/launch/checksum commands, and upload shelf picker documentation.

## [0.1.2] - 2026-12-27

Named bookmarks in the reader and panels, plus expanded project documentation and feature screenshots.

### Added
- **Named Bookmarks**: Clicking the bookmark ribbon or pressing `B` immediately saves the page and opens a compact, non-intrusive `BookmarkPopover` to name or remove the bookmark (auto-focuses on desktop only so mobile stays calm until tapped). Clicking the filled ribbon or pressing `B` on an already-bookmarked page toggles the popover instead of accidentally deleting a named bookmark.
- **Inline Bookmark Renaming**: Added a rename (`PencilSimple`) action alongside `Remove` on every bookmark row in both the desktop **Notes & Bookmarks** panel and the mobile bottom sheet (`Enter` to save, `Escape` to cancel).
- **Bookmark Label Helper & Tests**: Added `MAX_BOOKMARK_LABEL_LENGTH` (`80`) and `normalizeBookmarkLabel()` with whitespace cleanup, length clamping, `"Page N"` fallback, and unit test coverage. Custom bookmark names persist with no schema migration across IndexedDB, full-library backups, and per-book JSON exports.

### Documentation
- Expanded `README.md` with 7 verified full-shelf and feature screenshots, complete installation/upgrade steps, comprehensive feature breakdown, and updated desktop/mobile controls.
- Expanded `CONTRIBUTING.md` to document the protected `main` branch ruleset, step-by-step PR workflow, dev setup, codebase map, testing/QA checklists, and Conventional Commits PR title standards.
- Added `.github/PULL_REQUEST_TEMPLATE.md` and synced `SECURITY.md` (documenting read-only `latest.json` update checks) and `docs/06-native-packaging.md`.

## [0.1.1] - 2026-12-27

Mobile reader and bookshelf overhaul, desktop auto-updater, smoother page turns, and zero-flash zoom transitions.

### Added
- **Desktop Auto-Updater**: Silent Tauri v2 updater (`tauri-plugin-updater` and `tauri-plugin-process`) backed by signed `latest.json` manifests, with a quiet Library footer check and top notification bar.
- **Automated Releases & Linux Store Packaging**: GitHub Actions release pipeline producing signed Linux AppImage + `.sig` + `latest.json`, `.deb`, signed Android APK, and `SHA256SUMS.txt`; Flatpak manifest, validated AppStream metadata, XDG `.desktop` entry, `core24` Snapcraft config, and reproducible `scripts/prepare-android.mjs`.
- **Reader Caching & Mobile Actions**: Bounded LRU page bitmap cache (`sharedPageBitmapCache`) with background neighbor page pre-rendering and a one-tap `Copy` button in the mobile selection action pill.

### Fixed
- **Zoom Blackout Flashes & Swipe Smoothness**: Eliminated dark/blackout flashes during zoom in/out via synchronous frame-1 bitmap blitting, double-buffered offscreen canvas rendering, and matching paper backdrops; smoothed fast page-flip swipes by deferring heavy PDF.js re-renders during active Grabfold turns.
- **Lookup Arrows & Note Polish**: Kept lookup-note ink arrows strictly outside both underlined word and rendered note bounding boxes (measuring real rendered note boxes and suppressing overlapping micro-arrows), and hid resting side resize bars on handwritten notes.
- **Mobile Highlighting, Notes & Page Flips**: Rebuilt mobile Highlight/Markup on a direct touch-sweep visual word-box engine with native selection suppression (`.textLayer.no-select`); restored Grabfold page flips on mobile (`Soft Fold` / `3D Curl`) with pinch-cancel and soft-keyboard resize lock; fixed mobile Note creation/editing with a keyboard-docked composer sheet and backdrop debounce.
- **Mobile Zoom Anchoring, Chrome & Bookshelves**: Fixed zoom pop-to-top-left by anchoring to the active `[data-page-canvas]` with synchronous `fallbackRatio` sizing; moved the mobile zoom pill into the top header bar and prevented overlapping selection context menus/cards; fixed mobile 4-book shelf squeezing and plant prop overlap via worst-case width tier packing.

## [0.1.0] - 2026-12-27

Initial release of Bookley — offline-first personal PDF reader and customizable library for Linux desktop and Android.

### Added
- **Library & Bookshelves**
  - 3D Standing Bookshelf view with recessed wooden interior, click/tap-to-turn cover preview, and Cover Grid view.
  - User-defined category shelves with create, rename, move-book, and two-step delete confirmation.
  - 5 wood finishes (Mahogany, Oak, Walnut, Chalk White, Charcoal) and optional warm Dark Mode evening shelf lamp glow.
  - 52 offline-bundled SVG props across Plants (12), Desk & Study (16), and Curios & Collectibles (24), up to 5 per shelf.
  - Free anywhere-on-shelf prop placement via Pointer Events (desktop mouse and mobile touch) with 3D bookend gap snapping and `←`/`→` nudge controls.
  - Clothbound hardcover fallback for text-only page-1 PDFs, plus custom cover upload and hardcover color picker.
  - Full-library backup export/import (cross-device PDF fingerprint remapping) and per-book `.bookley.json` notes export, tucked into a quiet Library footer.
  - Quiet `About & Licenses` modal accessible from the Library footer.
- **Reader & Annotations**
  - Grabfold spread/single PDF reader with Soft Fold and optional GPU WebGL 3D Curl, plus optional page-turn rustle sound (off by default).
  - Lazy full-book text search (`Ctrl/Cmd + F`), embedded PDF table of contents outline, and bookmarks with ribbon indicator.
  - Resizable docked Contents and Notes & Bookmarks panels on desktop (bottom sheet on mobile) with chapter groups collapsed by default, search, and filters.
  - 6 self-hosted offline handwriting styles (*Brush*, *Pen*, *Neat*, *Margin*, *Cursive*, *Scrawl*) and 6 sizes (`2XS`–`XL`), starting-point anchor dots, draggable repositioning, and Publisher-style resizable note boxes.
  - Standard, Pastel, and Vibrant highlighter palettes (`mix-blend-mode: multiply`), hand-drawn strike/underline/circle markups, `perfect-freehand` fountain pen, rounded hover-to-erase / drag-to-erase rubber, and undo/redo history.
  - Dark paper modes: *Original* (true-to-color illustrations), *Sepia*, and *Smart*.
  - Zero-key in-app lookup (Free Dictionary API, Wiktionary, Wikipedia) with context-aware meaning ranking, collapsible alternate meanings, floating selection lookup icon, one-click note insertion with auto-underline and live curved ink arrow, and CC BY-SA 4.0 attribution.
- **Mobile & Android**
  - Landscape-aware single-page layout (`isCompactViewport`) and DPR-capped canvas rendering (`computeOptimalCanvasDpr`).
  - Safe-area inset support, `100dvh` viewport height, `theme-color` meta and Capacitor `StatusBar` syncing.
  - Pinch-to-zoom, double-tap zoom (`1x`–`1.75x`), floating zoomed `< | % | >` navigation, edge-tap page turning, and center-tap immersive chrome hiding.
  - Touch-safe Highlight/Markup selection preservation with floating `SelectionApplyButton`, non-colliding below-selection lookup button, and `visualViewport`-clamped soft-keyboard-safe note editor with touch width presets.
  - Horizontally scrollable `WritingDock` and always-visible mobile delete/resize controls.
  - Chunked `1.5 MiB` Capacitor PDF storage with `convertFileSrc` streaming, awaitable Share-sheet export with `Documents/Bookley/` fallback, Android hardware Back button dismissal, and `"Open with Bookley"` PDF intent filter.
- **Native Packaging, Licensing & Documentation**
  - Tauri v2 Linux `.AppImage` and `.deb` bundling with hardened CSP and embedded `LICENSE`.
  - Capacitor 9 Android configuration with adaptive Bookley icons and PDF `VIEW` intent filter.
  - GNU `GPL-3.0-only` `LICENSE`, `THIRD_PARTY_LICENSES.md`, updated `src/assets/decor/ATTRIBUTION.md`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, and refreshed `docs/06-native-packaging.md`.
