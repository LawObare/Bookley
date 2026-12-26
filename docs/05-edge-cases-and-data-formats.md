# 05 — Edge Cases, Data Formats & Microcopy Specification

**Status:** Locked (Grilling Session 6)  
**Focus:** Real-world PDF resilience, SHA-256 deduplication, portable backup schemas, quiet literary microcopy, and build readiness.

---

## 1. Password-Protected & Corrupt PDFs

### Password-Protected PDFs
- When `pdfjs-dist` raises a password exception, display a clean, centered inline prompt modal:
  - **Heading (Fraunces):** *"This book is locked"*
  - **Input (Figtree):** Password field with show/hide toggle (`Eye` / `EyeSlash` Phosphor icon).
  - **Action:** Primary **Vibrant Berry** (`#BE185D`) `Unlock` button and quiet `Cancel` link.
  - **Wrong password state:** Inline message paired with `WarningCircle` icon in Error (`#C62828`) — never color alone.
- **Security rule:** Passwords remain strictly **in memory for the current reading session** and are never written to IndexedDB, localStorage, or disk.

### Corrupt, Unreadable, or Non-PDF Files
- Render `error-pdf.svg` (recolored Storyset `rafiki`) with quiet literary copy and a single clear action (`Back to Shelf`).
- Non-PDF files dropped onto the window are rejected gracefully with a quiet non-blocking notice rather than crashing or hanging the ingestion pipeline.

---

## 2. SHA-256 Deduplication

- During upload/drop, Bookley computes a **SHA-256 fingerprint** of the PDF bytes *before* writing to binary storage.
- If a book with the same fingerprint already exists on the device:
  1. Skip writing a duplicate copy.
  2. Open the existing book at its saved `currentPage`.
  3. Show a quiet, dismissible notice: *"Already on your shelf — opened your copy."*
- This keeps reading progress, bookmarks, and handwritten notes consolidated on a single record.

---

## 3. Backup & Cross-Device Transfer Formats

### Per-Book Notes Export (`.bookley.json`)
Lightweight portable JSON designed to pair cleanly with PDFs transferred between Ubuntu and Android via **KDE Connect, LocalSend, or USB**:

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-12-25T15:06:00.000Z",
  "book": {
    "fingerprint": "sha256:...",
    "title": "The Elements of Typographic Style",
    "author": "Robert Bringhurst",
    "pageCount": 398,
    "currentPage": 42
  },
  "bookmarks": [
    { "id": "bm-1", "pageNumber": 42, "label": "Rhythm & Proportion", "createdAt": "..." }
  ],
  "annotations": [
    {
      "id": "an-1",
      "pageNumber": 42,
      "kind": "note",
      "color": "#263B5E",
      "payload": { "x": 0.14, "y": 0.31, "size": "S", "tiltDeg": -0.7, "text": "Key ratio 1.20" },
      "createdAt": "...",
      "updatedAt": "..."
    }
  ]
}
```

### Full Library Backup
- Triggered from a quiet **Library Settings** menu.
- Exports all book metadata, bookmarks, annotations, and user preferences (with an optional PDF binary bundle) so a full shelf can move smoothly between desktop and mobile.

### Import Merge Rule
- Match books by `book.fingerprint` (SHA-256) and annotations by `id`.
- When both local and imported copies share an annotation `id`, keep whichever has the newer `updatedAt` timestamp—never wipe local additions silently.

---

## 4. Quiet Literary Microcopy Guide (Zero Emojis)

| Surface / State | Illustration (`rafiki`) | Headline (Fraunces) | Body Copy (Figtree) | Primary Action |
| --- | --- | --- | --- | --- |
| First-launch Library | `empty-library.svg` | *Your shelf is quiet* | Drop a PDF anywhere or choose a book from your device to begin reading. | `Add PDF` |
| Empty Search / Filter | `empty-search.svg` | *Nothing matches that title* | Try a different word or clear your search to see your full shelf. | `Clear Search` |
| Empty Notes / Drawer | `empty-notes.svg` | *Clean margins so far* | Select text to highlight or switch to Note mode to write between the lines. | *(none)* |
| Corrupt / Invalid PDF | `error-pdf.svg` | *This file could not be opened* | It may be damaged or not a valid PDF document. | `Back to Shelf` |
| Error Boundary / 404 | `error-not-found.svg` | *A missing page* | Something went off track, but your library and notes are safe. | `Return to Shelf` |

---

## 5. Build Readiness Summary

Specifications `01` through `05` are now locked as the source of truth for implementation:
- **Phase 1:** Scaffold (React 19 + TS + Vite 6 + Tailwind v4), design tokens, self-hosted fonts, Phosphor icons, and Storyset `rafiki` recolored SVGs.
- **Phase 2:** Unified `StorageDriver` (OPFS/Dexie + Tauri/Capacitor adapters), SHA-256 PDF ingestion, metadata/cover extraction, and `.bookley.json` backup export/import.
- **Phase 3:** Minimal personal library UI (shelf grid, Continue Reading strip, drag-and-drop upload, context menu, quiet literary empty states).
- **Phase 4:** Open-book reader (`pdfjs-dist` windowed LRU + text layer, `grabfold` + optional WebGL curl, mobile single-page / desktop spread toggle, minimal outer whitespace, textbook zoom-locks-drag, TOC/bookmarks panel).
- **Phase 5:** Caveat Brush interlinear notes (inline micro-bar + drag nudge), Diginotes hand-drawn highlights/strikethrough/underline/circles, freehand pen, eraser, and undo/redo.
- **Phase 6:** Tauri v2 desktop build + Capacitor Android project + automated tests & offline verification.
