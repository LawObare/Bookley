# Changelog

All notable changes to Bookley are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
