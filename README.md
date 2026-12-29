<div align="center">
  <img src="./src-tauri/icons/128x128.png" alt="Bookley app icon" width="76" height="76" />
  <h1>Bookley</h1>
  <p><strong>Offline-first personal PDF book reader and customizable 3D library for Linux, Windows, and Android.</strong></p>
  <p>Zero accounts. Zero cloud hosting. Zero telemetry. Your books, shelves, and annotations stay strictly on your device.</p>
  <p>
    <a href="https://github.com/LawObare/Bookley/releases/latest"><strong>Latest Release (v0.1.8)</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="#installation-and-upgrading">Install</a>
    &nbsp;&middot;&nbsp;
    <a href="#screenshots-and-feature-tour">Screenshots</a>
    &nbsp;&middot;&nbsp;
    <a href="#features">Features</a>
    &nbsp;&middot;&nbsp;
    <a href="./CONTRIBUTING.md">Contributing</a>
    &nbsp;&middot;&nbsp;
    <a href="./LICENSE">GPL-3.0-only</a>
  </p>
</div>

<p align="center">
  <img src="./docs/screenshots/library-shelves-light.png" alt="Bookley light mode library with two full 3D wooden bookshelves, varied book spines, offline props, and a turned front cover preview" width="100%" />
</p>

---

## Table of Contents

- [What Is Bookley?](#what-is-bookley)
- [Screenshots and Feature Tour](#screenshots-and-feature-tour)
- [Installation and Upgrading](#installation-and-upgrading)
  - [Linux Desktop — AppImage (Recommended)](#linux-desktop--appimage-recommended)
  - [Linux Desktop — Debian / Ubuntu (`.deb`)](#linux-desktop--debian--ubuntu-deb)
  - [Linux Desktop — Flatpak and Snap](#linux-desktop--flatpak-and-snap)
  - [Windows Desktop (`.exe`)](#windows-desktop-exe)
  - [Android (`.apk`)](#android-apk)
  - [Verifying Downloads](#verifying-downloads)
  - [Running Locally and Building from Source](#running-locally-and-building-from-source)
- [Features](#features)
  - [Customizable 3D Bookshelves and Library](#customizable-3d-bookshelves-and-library)
  - [Physical Page-Turn Reader](#physical-page-turn-reader)
  - [Handwritten Notes, Highlights, Markups, Pen, and Eraser](#handwritten-notes-highlights-markups-pen-and-eraser)
  - [Zero-Key In-App Lookup and Linked Ink Arrows](#zero-key-in-app-lookup-and-linked-ink-arrows)
  - [Docked Contents and Notes Panels](#docked-contents-and-notes-panels)
  - [Mobile and Android Experience](#mobile-and-android-experience)
  - [Backup, Export, Auto-Updates, and Privacy](#backup-export-auto-updates-and-privacy)
- [Controls and Shortcuts Quick Reference](#controls-and-shortcuts-quick-reference)
- [Architecture and Local Storage](#architecture-and-local-storage)
- [Development and Verification](#development-and-verification)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

---

## What Is Bookley?

Bookley is a calm, tactile PDF reader built to feel like keeping real books on your own wooden shelf. You import PDF files directly from your computer or phone, organize them across custom category shelves decorated with offline props, turn physical pages with realistic fold or curl physics, and write in the margins using self-hosted handwriting fonts, translucent highlighters, ballpoint markups, and a pressure-aware pen.

Bookley is designed around three principles:

- **Offline-first ownership:** Every book PDF, cover image, shelf layout, bookmark, highlight, ink stroke, and note is stored locally on your device. There are no accounts, no sign-in walls, no backend servers, and no subscriptions.
- **Quiet reading focus:** Interfaces stay minimal so prose and illustrations lead. All fonts, icons, illustrations, 52 decorative shelf props, and the PDF.js worker are bundled directly inside the application.
- **Private by default:** Zero analytics or telemetry. Network requests occur only when you explicitly look up a word/passage (Dictionary, Wiktionary, or Wikipedia) or when desktop and Android builds perform read-only update checks against GitHub Releases.

| Platform | Runtime | Installer / Package |
| --- | --- | --- |
| **Linux Desktop** (x86_64) | Tauri v2 (Rust + WebKitGTK 4.1) | `.AppImage` (auto-updates), `.deb`; Flatpak & Snap manifests |
| **Windows Desktop** (x64) | Tauri v2 (Rust + WebView2) | `.exe` NSIS installer (auto-updates) |
| **Android** (API 26+) | Capacitor 9 | Signed `.apk` (supports seamless in-place upgrades) |
| **Local Web** | Vite + React 19 | Browser-hosted via OPFS / IndexedDB |

---

## Screenshots and Feature Tour

### Dark Mode Bookshelves with Evening Shelf Lamp
Warm espresso mahogany shelving in Dark Mode with the optional overhead evening shelf lamp glow casting soft light onto book spines, props, and turned front covers.

<p align="center">
  <img src="./docs/screenshots/library-shelves-dark.png" alt="Bookley dark mode library featuring mahogany shelves with warm evening shelf lamp glow and a turned cover preview" width="100%" />
</p>

### Shelf Customization and 52 Offline Props
Rename shelves, switch between five wood finishes (*Mahogany*, *Oak*, *Walnut*, *White*, and *Charcoal*), toggle the Dark Mode evening lamp glow, and decorate each shelf with up to 5 offline SVG props.

<p align="center">
  <img src="./docs/screenshots/shelf-customize.png" alt="Bookley Customize Shelf modal showing wood finish swatches, Dark Mode evening shelf glow toggle, and offline plant props catalog" width="100%" />
</p>

### Highlights, Markups, Fountain Pen, and Linked Notes
Highlight with Standard, Pastel, and Vibrant palettes while keeping underlying PDF text crisp and dark (`mix-blend-mode: multiply`), draw tight BIC-inspired circles and underlines, sketch margin brackets with the fountain pen, and link handwritten notes back to underlined words with collision-free curved arrows.

<p align="center">
  <img src="./docs/screenshots/reader-annotations.png" alt="Bookley two-page spread reader with lavender, yellow, and mint highlights, a red circle markup, a fountain pen bracket, a handwritten note linked to an underlined word by a curved arrow, a bookmark ribbon, and the highlighter palette" width="100%" />
</p>

### Handwritten Note Editor and Docked Notes Panel
Edit any note in place with 6 self-hosted handwriting styles (*Brush*, *Pen*, *Neat*, *Margin*, *Cursive*, *Scrawl*), 6 sizes (`2XS` to `XL`), and classic ink colors while browsing search-filtered, page-grouped annotations and bookmarks in the resizable side panel.

<p align="center">
  <img src="./docs/screenshots/reader-notes-panels.png" alt="Bookley reader showing the Contents panel, inline 6-font handwritten note editor, and expanded Notes and Bookmarks side panel with search and filters" width="100%" />
</p>

### Zero-Key In-App Lookup and Dark Mode Sepia Paper
Select any word or passage to fetch instant in-app definitions, pronunciations, similar terms, and Wikipedia summaries without creating an API key. Pair Dark Mode chrome with *Sepia*, *Original*, or *Smart* reading paper.

<p align="center">
  <img src="./docs/screenshots/reader-lookup-dark.png" alt="Bookley dark mode reader with warm sepia paper and the live in-app Dictionary and Wikipedia lookup card for palimpsest" width="100%" />
</p>

### Mobile Android Responsive Bookshelves
On phones, shelves wrap automatically into balanced multi-tier wooden bookcases using worst-case open-cover widths so four or more books never squeeze together or collide with shelf props.

<p align="center">
  <img src="./docs/screenshots/mobile-shelf.png" alt="Bookley Android mobile dark mode bookshelf showing responsive multi-tier wrapping, turned front cover preview, and a potted plant between books" width="320" />
</p>

---

## Installation and Upgrading

Pre-built installables for every release are published on the [GitHub Releases](https://github.com/LawObare/Bookley/releases/latest) page.

### Direct Downloads (v0.1.8)

| Platform | Package | Notes |
| --- | --- | --- |
| **Linux (x86_64)** | [Bookley_0.1.8_amd64.AppImage](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_amd64.AppImage) | Recommended — portable, auto-updates in-app |
| **Debian / Ubuntu** | [Bookley_0.1.8_amd64.deb](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_amd64.deb) | System package (install via `apt`) |
| **Windows (x64)** | [Bookley_0.1.8_x64-setup.exe](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_x64-setup.exe) | NSIS installer, auto-updates in-app |
| **Android (8.0+)** | [Bookley_0.1.8_android.apk](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_android.apk) | Release-signed, upgrades in place |
| **Checksums** | [SHA256SUMS.txt](https://github.com/LawObare/Bookley/releases/download/v0.1.8/SHA256SUMS.txt) | SHA-256 verification hashes |

### Linux Desktop — AppImage (Recommended)

The AppImage is portable, requires no root access, and includes Bookley's silent in-place auto-updater backed by signed `latest.json` manifests.

**One-command download and launch:**
```bash
curl -fLO https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_amd64.AppImage && chmod +x Bookley_0.1.8_amd64.AppImage && ./Bookley_0.1.8_amd64.AppImage
```

**Or via browser:** Download [Bookley_0.1.8_amd64.AppImage](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_amd64.AppImage), right-click the file -> **Properties** -> enable **Executable as Program**, then double-click to launch.

> **Note for Ubuntu 24.04+ / systems without FUSE 2:** If the AppImage complains about `libfuse.so.2`, install `libfuse2t64` (`sudo apt install libfuse2t64`) or run it directly with:
> ```bash
> ./Bookley_0.1.8_amd64.AppImage --appimage-extract-and-run
> ```

Future updates are checked quietly on launch and via **Check for updates** in the Library footer.

### Linux Desktop — Debian / Ubuntu (`.deb`)

**One-command download and install:**
```bash
curl -fLO https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_amd64.deb && sudo apt install ./Bookley_0.1.8_amd64.deb
```

**Or via browser:** Download [Bookley_0.1.8_amd64.deb](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_amd64.deb), then run `sudo apt install ./Bookley_0.1.8_amd64.deb` in the folder where it was saved (using `apt install ./` resolves system dependencies cleanly instead of opening the `.deb` in Archive Manager).

To upgrade later, `.deb` installs support signed in-app auto-updates via **Update & Restart** (prompting for your system password via `pkexec`), with direct **Download .deb** and **Copy apt command** fallbacks if authentication is canceled or unavailable. Your library and annotations are preserved in your user data directory.

### Linux Desktop — Flatpak and Snap

Packaging definitions are included in this repository under [`packaging/flatpak/`](./packaging/flatpak/) (targeting `org.gnome.Platform` 48) and [`snap/snapcraft.yaml`](./snap/snapcraft.yaml) (`core24`, strict confinement). See [docs/06-native-packaging.md](./docs/06-native-packaging.md) for local build and validation commands (`appstreamcli validate --pedantic`).

### Windows Desktop (`.exe`)

1. Download [Bookley_0.1.8_x64-setup.exe](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_x64-setup.exe) (Windows 10/11, 64-bit) and run it to install per-user (no administrator password required).
2. Because this release installer is not yet Authenticode code-signed, Windows Defender SmartScreen may display *"Windows protected your PC"* on first run. Click **More info -> Run anyway** to continue.
3. Future updates are checked quietly on launch and via **Check for updates** in the Library footer, using signed manifests in `latest.json` (`windows-x86_64-nsis` / `windows-x86_64`). Your books and annotations stay in `%APPDATA%\app.bookley.reader\`.

### Android (`.apk`)

1. Tap [Bookley_0.1.8_android.apk](https://github.com/LawObare/Bookley/releases/download/v0.1.8/Bookley_0.1.8_android.apk) directly on your Android device (Android 8.0 / API 26 or newer) to start downloading.
2. Open the downloaded file from notifications or your Files app. If prompted, allow your browser or file manager to install unknown apps, then tap **Install**.
3. To open PDFs directly from other apps, choose **Open with -> Bookley** from any file manager, mail client, or chat app.

**Upgrading:** Bookley checks quietly for newer releases on launch and via **Check for updates** in the Library footer, showing a **Download APK** banner when an update is available. Release APKs are signed with the same persistent release keystore, so installing a newer version over an older release upgrades in place while keeping your imported PDFs, shelves, bookmarks, and annotations intact.

### Verifying Downloads

Every release includes [SHA256SUMS.txt](https://github.com/LawObare/Bookley/releases/download/v0.1.8/SHA256SUMS.txt) covering the `.AppImage`, `.deb`, `.exe`, and `.apk` assets. Run this in the same directory as your downloaded installer:

```bash
curl -fLO https://github.com/LawObare/Bookley/releases/download/v0.1.8/SHA256SUMS.txt && sha256sum -c SHA256SUMS.txt --ignore-missing
```

### Running Locally and Building from Source

- **Web dev server:**
  ```bash
  npm install
  npm run dev
  ```
- **Linux desktop bundles (`.AppImage` & `.deb`):**
  ```bash
  NO_STRIP=true npm run tauri:build
  ```
  Outputs are written to `src-tauri/target/release/bundle/appimage/` and `src-tauri/target/release/bundle/deb/`.
- **Android APK (requires Node.js 24+, JDK 21, and Android SDK API 37.0):**
  ```bash
  npm run cap:sync
  node scripts/prepare-android.mjs
  cd android && ./gradlew assembleDebug --no-daemon
  ```
  Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`. For signed release APKs, see [docs/06-native-packaging.md](./docs/06-native-packaging.md#signed-release-apk-seamless-in-place-upgrades).

---

## Features

### Customizable 3D Bookshelves and Library
- **3D Standing Bookcase and Cover Grid:** Switch between recessed 3D wooden bookshelves (click/tap once to turn a book out and preview its cover; click/tap again to open) and a flat Cover Grid view.
- **User-Defined Category Shelves:** Create, rename, and safely remove custom shelves (for example, *Design & Craft*, *Classics & Literature*, or *Coding*) alongside a *General* shelf for uncategorized books. When uploading PDFs, choose the destination shelf (defaulting to your last-used shelf) or create a new shelf inline — or use any shelf's quiet `+` button to import directly onto it. Deleting a shelf requires a two-step inline confirmation and keeps your books safely in *General*.
- **5 Wood Finishes and Evening Lamp Glow:** Customize shelves with *Espresso Mahogany*, *Honey Oak*, *Classic Walnut*, *Chalk White*, or *Charcoal*, plus an optional warm Dark Mode evening shelf lamp glow.
- **52 Offline Bookshelf Props:** Decorate shelves with up to 5 props each across **Plants** (12), **Desk & Study** (16), and **Curios & Collectibles** (24) — all bundled locally as SVGs with varied relative heights and proportions.
- **Anywhere-on-Shelf Prop Placement:** Drag props with mouse or touch anywhere along a shelf floor (left, center, right, or snapped cleanly between books with 3D cover clearance) via Pointer Events, or tap any prop to nudge it left/right with one tap.
- **Clothbound Hardcovers and Custom Covers:** Plain text-only page-1 PDFs are detected automatically and styled as classic clothbound hardcovers instead of illegible thumbnails. Upload custom cover art or pick hardcover colors per book from the book menu.
- **Library Search and Status:** Filter shelves live by title or author and track *Unread*, *Reading*, and *Finished* status without cluttering spines with progress bars (reading progress appears inside the book details view).

### Physical Page-Turn Reader
- **Grabfold Physics:** Turn pages with **Soft Fold** (default DOM fold) or optional **3D Curl** (GPU WebGL), plus an optional subtle page-turn rustle sound (disabled by default).
- **Spread and Single-Page Layouts:** Read in classic two-page spread or single-page layout on desktop, while phones and compact landscape viewports automatically stay in single-page mode.
- **Zero-Flash Zoom and Smooth Swipes:** A bounded LRU page bitmap cache (`sharedPageBitmapCache`) blits cached frames synchronously on frame 1 alongside double-buffered offscreen canvas rendering and paper-matched backdrops — eliminating dark/blackout flashes when zooming. Background neighbor page pre-rendering and active-flip render deferral keep fast swipes smooth.
- **Outline, Search, and Bookmarks:** Navigate embedded PDF tables of contents, run lazy full-book text search (`Ctrl/Cmd + F`), and toggle named bookmarks with a cloth ribbon indicator (rename them anytime from the ribbon popover or inline inside the Bookmarks panel).
- **Reading Themes:** Pair Light and Dark UI themes with *Original* (true-to-color illustrations), *Sepia*, or *Smart* dark-paper modes.

### Handwritten Notes, Highlights, Markups, Pen, and Eraser
- **6 Self-Hosted Handwriting Styles & 6 Sizes:** Choose from *Brush* (`Caveat Brush`), *Pen* (`Kalam`), *Neat* (`Patrick Hand`), *Margin* (`Mynerve`), *Cursive* (`Marck Script`), and *Scrawl* (`Reenie Beanie`) across `2XS`, `XS`, `S`, `M`, `L`, and `XL`.
- **Publisher-Style Resizable Note Boxes:** Notes show a subtle starting-point anchor dot, can be clicked to move or edit in Read mode, and resize cleanly to multi-line text boxes (hover-only side handles on desktop so resting notes stay borderless; one-tap width presets on mobile).
- **3 Highlighter Palettes:** Standard (*Bright Yellow*, *Orange*, *Green*, *Blue*, *Pink*), Pastel (*Lavender*, *Mint*, *Peach*, *Lemon*, *Sky*, *Rose*), and Vibrant (*Electric Purple*, *Bright Cyan*, *Coral*, *Warm Gold*, *Cool Gray*). `mix-blend-mode: multiply` keeps PDF text dark and readable under every color.
- **Classic Ballpoint Markups:** Hand-drawn **Strike**, **Underline**, and tight **Circle** markups tuned in classic BIC-inspired ballpoint colors (Deep Blue `#284283`, Bic Blue `#5980D4`, Violet `#5703EF`, Red `#C8102E`, Green `#007A33`, Charcoal `#1D1D1B`, Heavy Black `#0A0A0A`).
- **Fountain Pen & Rounded Rubber Eraser:** Sketch margin brackets or diagrams with `perfect-freehand`, erase effortlessly with a rounded hover-to-erase (desktop) / drag-to-erase (touch) rubber across 3 sizes, and step through debounced undo/redo history.

### Zero-Key In-App Lookup and Linked Ink Arrows
- **No API Key Required:** Select any word or short phrase to surface a floating lookup button (plus a one-tap **Copy** button on mobile).
- **Multi-Source Results:** Fetches definitions, phonetics, examples, and synonyms from Free Dictionary API, Wiktionary, and Wikipedia with context-aware meaning ranking and collapsible alternate meanings.
- **One-Click Arrowed Notes:** Insert any lookup meaning straight onto the page as a handwritten note. Bookley automatically underlines the selected word, measures the real rendered note box, and connects them with a curved hand-drawn ink arrow kept strictly outside both bounding boxes (suppressing cramped micro-arrows when they would overlap).

### Docked Contents and Notes Panels
- **Resizable Desktop Sidebars:** Keep **Contents** on the left and **Notes & Bookmarks** on the right (automatically presented as a bottom sheet on mobile).
- **Built for Large Books:** Chapter/page groups start collapsed by default so long annotated books stay scannable. Filter by current page, Notes, Highlights, or Markups, or search across annotation text.

### Mobile and Android Experience
- **Native 60fps Pinch-to-Zoom (`100%`–`300%`):** Anchored cleanly to the active page canvas with synchronous aspect-ratio sizing so zooming never pops to the top-left corner.
- **Always-Available Page Navigation:** Bottom `<` / `>` controls remain reachable at every zoom level, and the zoom readout pill shifts cleanly into the top header bar while zoomed in so page text stays unobstructed.
- **Restored Grabfold Page Flips on Mobile:** Real *Soft Fold* and *3D Curl* flips work smoothly at `100%` zoom, cancelling cleanly on two-finger pinch and locking stage dimensions against soft-keyboard resize jumps.
- **Direct Touch-Sweep Highlighting & Markup:** Highlight and mark up PDF lines with a single finger using a visual reading-order word-box engine while suppressing competing OS selection handles (`.textLayer.no-select`).
- **Keyboard-Docked Note Composer:** Create and edit notes reliably above the soft keyboard with clear `Delete | Note | Save` actions and backdrop debounce.
- **Responsive Multi-Tier Shelves:** Mobile shelves pack books by worst-case open-cover widths with floor-prop clearance so shelves wrap neatly across tiers without squeezing covers or overlapping props.
- **Native Android Integration:** Chunked `1.5 MiB` PDF storage with `convertFileSrc` streaming, share-sheet exports with `Documents/Bookley/` fallback, theme-synced status bar, hardware Back button dismissal, and `"Open with Bookley"` PDF intent handling.

### Backup, Export, Auto-Updates, and Privacy
- **Quiet Library Backup & Restore:** Export and restore full-library JSON backups (including shelves, prop placements, bookmarks, highlights, notes, and preferences) with cross-device PDF fingerprint remapping via the quiet Library footer.
- **Per-Book Notes Export:** Export or import individual `.bookley.json` annotation bundles from any book menu or the Reader drawer footer.
- **Encrypted PDF Passwords:** Passwords for protected PDFs remain in memory only for the current session and are never written to disk, IndexedDB, or backups.
- **Hardened Desktop Security:** Production Tauri builds enforce a strict Content Security Policy restricting outbound connections strictly to local IPC, the three lookup endpoints, and release update metadata. See [SECURITY.md](./SECURITY.md).

---

## Controls and Shortcuts Quick Reference

### Desktop Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `1` – `6` | Switch tool: Read, Note, Highlight, Markup, Pen, Eraser |
| `Left` / `Right`, `PageUp` / `PageDown`, `Space` / `Shift+Space` | Previous / next page |
| `B` | Toggle bookmark on current page |
| `Ctrl/Cmd + F` | Search text in book |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` | Undo / redo annotation |
| `Ctrl/Cmd + +` / `-` / `0` | Zoom in / out / reset to `100%` |
| `Esc` | Dismiss active popover, lookup, search, modal, or close Reader |

### Mobile Touch Gestures

- **Pinch or double-tap** in Read mode to zoom smoothly between `100%` and `300%`; drag with one finger to pan while zoomed.
- **Use bottom `<` / `>` buttons** at any zoom level to turn pages, or **tap left / right edge** at `100%` zoom.
- **Tap the center** of a page in Read mode to hide or show reader chrome.
- **Sweep directly with one finger** in Highlight or Markup mode to highlight or mark up words without OS handle interference.
- **Tap any note** in Read mode to edit or move it using the keyboard-docked note sheet.
- **Drag any shelf prop** anywhere along a shelf floor, or **tap a prop** for `Left` / `Right` nudge controls.
- **Use the `...` menu** on a turned book cover to move it left/right, reassign shelves, change cover art, export notes, or view progress details.
- **Hardware / gesture Back** dismisses popovers, sheets, and modals before closing the Reader or exiting the app.

---

## Architecture and Local Storage

Bookley selects the fastest reliable local binary PDF driver per platform while storing metadata, shelves, bookmarks, and annotations in IndexedDB (`Dexie`):

| Platform | Driver | PDF Location |
| --- | --- | --- |
| Linux & Windows Desktop (Tauri v2) | `TauriFsStorageDriver` | `AppData/books/<bookId>.pdf` |
| Android (Capacitor 9) | `CapacitorFsStorageDriver` | `Directory.Data/books/<bookId>.pdf` (chunked `1.5 MiB` writes + `convertFileSrc` streaming) |
| Browser | `OpfsStorageDriver` | Origin Private File System (`books/<bookId>.pdf`) |
| Fallback | `IdbStorageDriver` | IndexedDB (`db.bookFiles`) |

### Core Stack
- **UI & State:** React 19, TypeScript, Tailwind CSS v4, Framer Motion, Phosphor Icons, Dexie (`dexie-react-hooks`)
- **PDF & Reading:** PDF.js (`pdfjs-dist`), Grabfold (`grabfold`), `perfect-freehand`
- **Packaging:** Tauri v2 (Rust), Capacitor 9 (Android), Flatpak, Snapcraft

### Repository Layout

```text
.
├── src/
│   ├── components/
│   │   ├── common/          # Shared ErrorBoundary, EmptyState, CircularProgress
│   │   └── library/         # StandingBookshelf, CoverGrid, ShelfDecor, LibraryView, modals
│   ├── reader/              # ReaderView, PdfPageCanvas, PageAnnotationLayer, WritingDock,
│   │                        # ReaderDrawer, SelectionLookupPopover, bitmap cache, touch select
│   ├── db/                  # Dexie schema, binary storage drivers, PDF import, JSON backups
│   ├── hooks/               # Library, theme, shelf customization, and desktop auto-updater hooks
│   ├── assets/              # Bundled shelf prop SVGs, illustrations, and wordmark font
│   └── styles/              # Design tokens and global reader/textLayer stylesheets
├── src-tauri/               # Tauri v2 Rust host, CSP config, icons, and updater capabilities
├── packaging/flatpak/       # Flatpak manifest, desktop entry, and AppStream metadata
├── snap/                    # Snapcraft core24 packaging config
├── scripts/                 # Reproducible Android project configuration helper
├── docs/                    # Architecture specs, color system, mobile spec, packaging, screenshots
└── .github/                 # Release CI workflow and PR template
```

---

## Development and Verification

Start the local Vite dev server:

```bash
npm install
npm run dev
```

Run the full verification suite:

```bash
npm run typecheck && npm run test && npm run build && cargo check --manifest-path src-tauri/Cargo.toml
```

Validate Flatpak AppStream metadata:

```bash
appstreamcli validate --pedantic packaging/flatpak/app.bookley.reader.metainfo.xml
```

---

## Documentation

- [docs/01-product-and-architecture.md](./docs/01-product-and-architecture.md) — Product overview and architecture decisions
- [docs/02-brand-and-color-system.md](./docs/02-brand-and-color-system.md) — Brand palette, ink colors, and contrast system
- [docs/03-ui-and-interaction-spec.md](./docs/03-ui-and-interaction-spec.md) — Desktop UI and interaction specifications
- [docs/04-mobile-and-microinteractions.md](./docs/04-mobile-and-microinteractions.md) — Mobile layouts, gestures, and microinteractions
- [docs/05-edge-cases-and-data-formats.md](./docs/05-edge-cases-and-data-formats.md) — Edge cases, PDF handling, and JSON backup schemas
- [docs/06-native-packaging.md](./docs/06-native-packaging.md) — Linux (`.AppImage`, `.deb`, Flatpak, Snap), Android signing, and releases
- [CHANGELOG.md](./CHANGELOG.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [SECURITY.md](./SECURITY.md) · [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) · [src/assets/decor/ATTRIBUTION.md](./src/assets/decor/ATTRIBUTION.md)

---

## Contributing

Contributions are welcome. Note that the `main` branch is protected by a repository ruleset — all changes go through a pull request from a feature branch with at least one approving review, resolved review threads, linear history, and squash merging. Read [CONTRIBUTING.md](./CONTRIBUTING.md) for the full setup, branch workflow, and testing guide.

---

## License

Bookley's source code is licensed under the **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [LICENSE](./LICENSE).

Third-party fonts, illustrations, icon sets, online data sources, and runtime libraries are documented in [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) and [src/assets/decor/ATTRIBUTION.md](./src/assets/decor/ATTRIBUTION.md). Note that `src/assets/fonts/MustardComics.otf` (*Mustard Comics* © 2021 Allea Sweet / GlyphStyle) is a third-party personal-use font **excluded from GPL-3.0**; commercial redistribution requires a GlyphStyle commercial license or replacing the wordmark font.
