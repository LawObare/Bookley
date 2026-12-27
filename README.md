# Bookley

Offline-first personal PDF book reader and customizable library for **Linux desktop** (Tauri v2) and **Android** (Capacitor 9). Zero accounts, zero cloud hosting, zero telemetry — your books and notes stay on your device.

---

## Features

### Library & Customizable Bookshelves
- **3D Standing Bookshelf & Cover Grid:** Switch between a recessed 3D wooden bookcase (click/tap once to turn a book out at an angle; click/tap again to open) and a clean Cover Grid view.
- **User-Defined Shelves:** Create, rename, and safely remove custom category shelves (e.g., Coding, Design, Fiction) alongside a General shelf for uncategorized books.
- **52 Offline Bookshelf Props:** Decorate shelves with 12 plants, 16 desk & study objects, and 24 curios & collectibles (up to 5 per shelf) in 5 wood finishes (Mahogany, Oak, Walnut, Chalk White, Charcoal) with an optional warm dark-mode evening lamp glow.
- **Free Anywhere-on-Shelf Placement:** Drag props with mouse or touch anywhere along any shelf tier (left, center, right, or snapped cleanly between books with 3D cover clearance), or tap any prop for quick left/right nudge controls.
- **Clothbound Hardcovers & Custom Covers:** Automatically detects plain text-only page-1 PDFs and substitutes a classic clothbound hardcover; upload custom cover images or pick hardcover colors per book.
- **Local Backup & Export:** Quiet footer actions for full-library backup/restore (`.json`, cross-device fingerprint remapping) and per-book `.bookley.json` notes export via each book's menu or Reader drawer.

### Reader & Annotations
- **Physical Page Turns:** Powered by Grabfold with **Soft Fold** (default DOM fold) and optional **3D Curl** (GPU WebGL), plus optional subtle page-turn rustle sound (off by default).
- **Two-Page Spread & Single-Page Modes:** Landscape-aware responsive layout keeps phones in single-page mode in both portrait and landscape while desktops support two-page spreads or single-page reading.
- **6 Handwritten Note Styles & 6 Sizes:** Self-hosted offline fonts (*Brush*, *Pen*, *Neat*, *Margin*, *Cursive*, *Scrawl*) from `2XS` to `XL`, with draggable positioning, starting-point anchor dots, and **Publisher-style resizable text boxes** (drag side handles on desktop, one-tap width presets on mobile).
- **Hand-Drawn Highlights, Markups, Pen & Eraser:** Standard, Pastel, and Vibrant highlighter palettes (`mix-blend-mode: multiply` keeps PDF text dark and crisp), strike/underline/circle markups, `perfect-freehand` ink pen, and a rounded hover-to-erase (desktop) / drag-to-erase (touch) rubber with debounced undo/redo.
- **Context-Aware Zero-Key Lookup:** Select text to surface a floating lookup button (no API key required). Combines Free Dictionary API, Wiktionary, and Wikipedia with context-aware meaning ranking, collapsible alternate meanings, and one-click note insertion that auto-underlines the word and links it with a hand-drawn arrow.
- **Docked Contents & Notes Panels:** Resizable left Contents outline and right Notes & Bookmarks panel on desktop (mobile bottom sheet on phones), with collapsible chapter groups (collapsed by default), search, and page/kind filters.
- **Reading Modes & Themes:** Light and Dark UI themes paired with *Original* (preserves illustration colors), *Sepia*, and *Smart* dark-paper modes.

---

## Controls Quick Reference

### Desktop Keyboard Shortcuts
| Key | Action |
| --- | --- |
| `1` – `6` | Switch tool: Read, Note, Highlight, Markup, Pen, Eraser |
| `←` / `→`, `PageUp` / `PageDown`, `Space` / `Shift+Space` | Previous / next page |
| `B` | Toggle bookmark on current page |
| `Ctrl/Cmd + F` | Search text in book |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` | Undo / redo annotation |
| `Ctrl/Cmd + +` / `-` / `0` | Zoom in / out / reset to 100% |
| `Esc` | Dismiss active popover, lookup, search, modal, or close Reader |

### Mobile Touch Gestures
- **Pinch or double-tap** in Read mode to zoom (`1x` – `2.5x`).
- **Tap left / right edge** (`18%`) to turn pages; **tap center** to hide or show reader chrome.
- **Long-press and drag OS handles** in Highlight/Markup mode, then tap the floating pill to commit.
- **Tap a shelf prop** for `←` / `→` nudge controls, or drag anywhere along the shelf floor.
- **Use the `⋮` menu** on a turned book to move it `Left` / `Right` or across shelves.
- **Hardware/gesture Back button** dismisses overlays and modals before leaving the Reader or exiting.

---

## Architecture & Local Storage

Bookley selects the best local binary PDF storage driver per platform while keeping metadata, annotations, bookmarks, and shelves in IndexedDB (`Dexie`):

| Platform | Driver | PDF Location |
| --- | --- | --- |
| Linux Desktop (Tauri v2) | `TauriFsStorageDriver` | `AppData/books/<bookId>.pdf` |
| Android (Capacitor 9) | `CapacitorFsStorageDriver` | `Directory.Data/books/<bookId>.pdf` (chunked `1.5 MiB` writes + `convertFileSrc` streaming) |
| Browser | `OpfsStorageDriver` | Origin Private File System (`books/<bookId>.pdf`) |
| Fallback | `IdbStorageDriver` | IndexedDB (`db.bookFiles`) |

All fonts, icons, illustrations, bookshelf props, and the PDF.js worker are bundled locally inside `dist/`.

---

## Development

```bash
npm install
npm run dev
```

Verify types, unit tests, production bundle, and Tauri Rust config:

```bash
npm run typecheck && npm run test && npm run build && cargo check --manifest-path src-tauri/Cargo.toml
```

---

## Building Installables

See [docs/06-native-packaging.md](./docs/06-native-packaging.md) for full prerequisites and troubleshooting.

- **Linux (`.AppImage` & `.deb`):**
  ```bash
  NO_STRIP=true npm run tauri:build
  ```
  Outputs are written to `src-tauri/target/release/bundle/appimage/` and `src-tauri/target/release/bundle/deb/`.

- **Android (`.apk`, Capacitor 9 — requires Node 24+, JDK 21, Android SDK API 37):**
  ```bash
  npm run cap:sync
  cd android && ./gradlew assembleDebug --no-daemon
  ```
  Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Documentation

- [docs/01-product-and-architecture.md](./docs/01-product-and-architecture.md)
- [docs/02-brand-and-color-system.md](./docs/02-brand-and-color-system.md)
- [docs/03-ui-and-interaction-spec.md](./docs/03-ui-and-interaction-spec.md)
- [docs/04-mobile-and-microinteractions.md](./docs/04-mobile-and-microinteractions.md)
- [docs/05-edge-cases-and-data-formats.md](./docs/05-edge-cases-and-data-formats.md)
- [docs/06-native-packaging.md](./docs/06-native-packaging.md)
- [CHANGELOG.md](./CHANGELOG.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [SECURITY.md](./SECURITY.md)

---

## License

Bookley's source code is licensed under the **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [LICENSE](./LICENSE).

Third-party fonts, illustrations, icon sets, online data sources, and runtime libraries are documented in [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) and [src/assets/decor/ATTRIBUTION.md](./src/assets/decor/ATTRIBUTION.md). Note that `src/assets/fonts/MustardComics.otf` (*Mustard Comics* © 2021 Allea Sweet / GlyphStyle) is a third-party personal-use font **excluded from GPL-3.0**; commercial redistribution requires a GlyphStyle commercial license or replacing the wordmark font.
