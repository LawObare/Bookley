# 03 — UI & Information Architecture Specification

**Status:** Locked (Session 8 — Pure 2-Space Architecture)  
**Design Discipline:** **Two pure spaces — `Library` and `Open Book Reader`.** Zero left sidebar, zero bottom tab bar, zero standalone `Notes` or `Reading` tabs.

---

## 1. Anti-Clutter Principles

1. **No unnecessary chrome or duplicate tabs:** Dropping `Reading` and `Notes` as top-level tabs removes the `208px` desktop sidebar and `56px` mobile bottom bar completely—giving the entire screen to your books.
2. **Strict 60 / 30 / 10 palette:** Vibrant Berry (`#BE185D` / `#F472B6`) stays strictly on primary CTAs, circular progress rings, active filters, and bookmarks. Never place oversized color banners.
3. **No nested cards, pill spam, glowing dots, or emojis:** Flat editorial surfaces separated by whitespace and `1px` hairlines (`#E4DDD9` / `#332D2F`). All icons use `@phosphor-icons/react`.
4. **Locally bundled typography:** **Mustard Comics** (logo), **Bricolage Grotesque Variable** (headings & book titles), **Nunito Variable** (rounded UI), and **Caveat Brush** (handwritten notes) are bundled locally.

---

## 2. The Two Spaces

### Space 1: `Library` (Full Screen)
- **Single minimal top bar:**
  - Left: Standalone **`Bookley`** wordmark in **Mustard Comics** (no icon in the header).
  - Middle / Right: Inline search, filter tabs (`All` / `Reading` / `Finished`), **View Toggle** (`Standing Bookshelf` ↔ `Cover Grid`), quiet Theme & Backup icons, and one crisp **`Add PDF`** button (`#BE185D`).
- **View A — Tactile Bookshelf (Smart Auto-Styled Standing Spines):** Warm espresso-mahogany shelves (`#3B282A` / `#2A1D1F`) holding standing book spines automatically generated from each PDF:
  - **Color:** Sampled from the dominant color of PDF Page 1 (`coverColor`), auto-picking high-contrast light or dark spine text.
  - **Thickness & height:** Spine width scales proportionally to `pageCount`, with subtle natural height variation.
  - **Typography:** Vertical title set cleanly along the spine.
  - **2-step click-only 3D pull-out:** First click/tap turns the book smoothly in 3D (`rotateY(90°) → rotateY(34°)`) to show its angled **front cover** and spine in perspective (with a Circular Progress Ring if started). Second click/tap opens the book in the Reader. Clicking another spine, empty shelf space, or pressing `Esc` tucks it back.
  - **User-Defined Categorized & Customizable Shelves:** Users can create custom shelves (e.g., *Coding*, *Textbooks*, *Fiction*) and customize them via the `Customize Shelf` modal: 5 wood finishes (`Espresso Mahogany`, `Honey Oak`, `Classic Walnut`, `Chalk White`, `Matte Charcoal`), 4 plants (`Snake Plant`, draping `Trailing Pothos`, `Mini Cactus`, `Bonsai Tree`), 7 cozy reading objects (`Sleeping Cat`, `Steaming Mug`, `Vintage Lamp`, `Mini Globe`, `Hourglass`, `Scented Candle`, `Pen & Inkwell`), **Brass Library Plaques** on the front ledge (or clean headings), and warm Dark Mode evening shelf glow.
- **View B — Cover Grid:** Clean `2:3` book covers with a compact **Circular Progress Ring** (`42%`) on active books, quiet title/author, and 3-dot/long-press menu.
- **Shelf lifecycle:** Books auto-move to `Reading` on first open; only marked `Finished` manually via the book menu so flipping to a textbook's index never falsely finishes it.
- **Smart PDF title cleaning:** Uses valid PDF metadata (ignoring junk like `Microsoft Word`, `Untitled`, `.docx`), otherwise prettifies the filename—with 1-click inline Rename anytime.

### Space 2: `Reader` (Full-Screen Open Book)
- **Minimal outer desk margin:** **`8px–12px`** on mobile portrait and **`16px–24px`** on desktop (~92% of viewport filled by the book).
- **Responsive layout:**
  - **Mobile (`< 768px`):** Strictly **Single-Page View** only.
  - **Desktop (`>= 768px`):** **Two-Page Spread** (default) or **Single Page** toggle in Reading Settings.
- **Open-book craft:** Subtle center spine gutter shadow, layered paper-edge stacks, crisp `#FCFBFA` paper (Dark: Smart Dark Paper `#242021`), `grabfold` realistic page turns (+ optional `grabfold/webgl` 3D curl).
- **Paper-first auto-hide chrome:** Only the open book is visible at rest; tap center / hover edges to reveal the minimal top bar (Back, Title, Search, **Contents / Bookmarks / Notes** drawer toggle, Bookmark Ribbon in `#BE185D` / `#F472B6`, Settings popover) and slim bottom writing dock + scrubber.
- **In-book notes & bookmarks:** All highlights, bookmarks, and handwritten notes live right inside the book via its slide-over drawer (desktop) / bottom sheet (mobile).
- **In-book text search (`Ctrl/Cmd + F`):** Slim inline search bar drops from top-right with `Prev` / `Next` match arrows, turning directly to each matching page and softly highlighting hits.

---

## 3. Annotation & Note Experience

All annotations use **normalized `[0..1]` page coordinates** for exact alignment across desktop spreads, mobile portrait, and zoom levels.

- **Hero Tool — Typed Interlinear & Margin Notes (`Caveat Brush`):** Tap anywhere between lines or in a margin and type directly in the active ink color with subtle natural tilt (`-1.2deg..+1.2deg`) and zero sticky-note box chrome.
- **Text-Selection Markup Bar (Diginotes-Inspired):** Highlight (4 archival tints with `mix-blend-mode: multiply`), hand-drawn Strikethrough (`del`), hand-drawn Circle/Loop, wavy Underline, and Copy.
- **Secondary Freehand Pen & Eraser:** Smooth `perfect-freehand` strokes in 5 fountain inks, tap/sweep Eraser, and Undo/Redo (`Ctrl/Cmd + Z`).
- **Gesture Harmony:** Zooming `> 100%` locks page-turn drag so dense textbooks can be panned freely; Note/Pen/Eraser modes also pause page-turn drag.

---

## 4. Empty States & Error Pages (Storyset `rafiki` SVGs)

All 5 illustrations are bundled locally in `src/assets/illustrations/` and recolored to Vibrant Berry (`#BE185D`):

1. **`empty-library.svg`** — First-launch quiet shelf with a single `Add PDF` button.
2. **`empty-search.svg`** — No books match search or filter.
3. **`empty-notes.svg`** — No highlights, bookmarks, or handwritten notes in this book yet.
4. **`error-pdf.svg`** — Corrupted, unsupported, or unreadable PDF feedback.
5. **`error-not-found.svg`** — Unknown route / React `ErrorBoundary` crash recovery.

---

## 5. Related Specifications

- Mobile thumb ergonomics, Library card context menu, Caveat Brush note micro-interactions, Reading Settings popover, and keyboard shortcuts: [04-mobile-and-microinteractions.md](file:///home/lawobare/Desktop/Bookley/docs/04-mobile-and-microinteractions.md).
- Password/corrupt PDFs, SHA-256 deduplication, `.bookley.json` backup format, and literary microcopy: [05-edge-cases-and-data-formats.md](file:///home/lawobare/Desktop/Bookley/docs/05-edge-cases-and-data-formats.md).
