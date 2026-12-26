# 04 — Mobile Ergonomics & Micro-Interactions Specification

**Status:** Locked (Session 8 — Pure 2-Space Architecture)  
**Focus:** Android thumb ergonomics, Library card density, Caveat Brush note editing, minimal Reading Settings popover, and keyboard shortcuts / accessibility.

---

## 1. Mobile Thumb Ergonomics (Android Primary; iOS Ready)

### Page Layout & Outer Whitespace
- **Full-screen Library (no bottom nav bar):** Mobile shows a crisp minimal header (`Bookley`, Search, `Standing Bookshelf ↔ Cover Grid` toggle, `Add PDF`) and `All / Reading / Finished` filter tabs—zero bottom tab bar consuming screen height.
- **Mobile reader (`< 768px`):** Strictly **Single-Page View only** with minimal **`8px–12px`** desk margin so the page uses nearly the entire screen width and height.
- **Desktop reader (`>= 768px`):** Uses **`16px–24px`** desk margin (~92% viewport filled) and lets the user switch between **Two-Page Spread** and **Single Page**.

### Tap Zone Map (Read Mode, Zoom = 100%)
```text
┌───────────┬───────────────────────────┬───────────┐
│           │                           │           │
│  Left 20% │         Center 60%        │ Right 20% │
│  Prev Pg  │      Toggle Top/Bottom    │  Next Pg  │
│           │      Auto-Hide Chrome     │           │
│           │                           │           │
└───────────┴───────────────────────────┴───────────┘
```
- **Left 20% edge tap:** Turn to previous page.
- **Right 20% edge tap:** Turn to next page.
- **Center 60% tap:** Gently toggle the paper-first auto-hide chrome (top bar + slim bottom dock).
- **Yield rules:** When **zoomed > 100%** or when an active markup tool (**Note / Pen / Eraser**) is selected, edge-tap and drag paging yield to panning and writing so accidental page flips never happen.

### Responsive TOC, Bookmarks & Notes Panel
- **Phone (`< 768px`):** Thumb-friendly **bottom sheet** with a draggable grab handle (`55%` default height, expandable to `85%`), switching cleanly between `Contents`, `Bookmarks`, and `Notes`.
- **Desktop / Tablet (`>= 768px`):** Calm **slide-over drawer** anchored to the right edge (`360px` wide, `1px` hairline left border, no heavy drop shadows).

### Touch Targets
- All mobile dock buttons, ink color dots, sheet tabs, and popover controls enforce a minimum **`44×44px`** interactive hit area (even when the visual icon or dot is smaller).

---

## 2. Library Card Metadata & Context Menu

### Cover-First Card Layout
- **Aspect ratio:** Realistic `2:3` book proportion with a subtle left spine crease highlight and grounded soft shadow.
- **Fallback cover:** If a PDF's Page 1 is blank or fails to rasterize, render a clean typographic hardcover in **Deep Plum-Wine** (`#881337`) or **Warm Espresso** (`#504448`) displaying the title in Fraunces.
- **Below cover (strictly restrained):**
  - **Title:** Fraunces `lg` (`16–18px`), `--neutral-900`, clamped cleanly to 2 lines max.
  - **Author:** Figtree `xs`, `--neutral-500`, 1 line max. Omitted cleanly when PDF metadata lacks an author (never show `"Unknown Author"`).
  - **Progress indicator:** Clean **Circular Progress Ring** displaying exact percentage (e.g., `55%`) in **Vibrant Berry** (`#BE185D` light / `#F472B6` dark) on a subtle `--neutral-300` track. Shown on active books in `Reading` and `Library`.

### Context Menu
Triggered via a subtle `DotsThree` Phosphor icon on hover/focus on desktop, or long-press / subtle trigger on mobile:
1. **Rename** — Inline edit for title and author.
2. **Mark as Finished / Move to Reading** — Moves the book between shelves without a modal.
3. **Export Notes (`.bookley.json`)** — Downloads a portable JSON snapshot of highlights, notes, and bookmarks for that book.
  4. **Delete Book** — Destructive action in **Error** `#C62828` (always paired with `Trash` icon + confirmation text).

---

## 3. Caveat Brush Interlinear Note Micro-Interactions

### Creating a Note
- In **Note** mode, tap anywhere between lines or in a margin.
- A blinking caret appears directly on the paper in **Caveat Brush**, rendered in the active ink color with a deterministic subtle tilt (`-1.2deg` to `+1.2deg`) and **zero sticky-note box chrome**.

### Selecting, Editing, Recoloring & Nudging
Tap an existing note once to select it:
- A **tiny inline micro-bar** floats directly above the note with:
  - **Size presets:** `S` (compact interlinear note for dense textbooks), `M` (standard margin note), `L` (emphasis note).
  - **5 Fountain Ink dots:** Blue-Black Fountain (`#263B5E`), Terracotta Red (`#A8382B`), Forest Ink (`#2F5D46`), Graphite Pencil (`#4A4640`), Warm Sepia (`#7A4E2D`).
  - **Delete:** `Trash` Phosphor icon.
- **Inline text editing:** Typing edits the note directly on the page.
- **Nudging position:** Dragging the note's edge/grab zone smoothly repositions its normalized `[x, y]` coordinates between lines without altering its text size or ink color.
- **Commit:** Tapping outside the note dismisses the micro-bar immediately, leaving only handwritten ink on the paper.

---

## 4. Minimal Reading Settings Popover

Opened from the `SlidersHorizontal` Phosphor icon in the auto-hide top bar. Contains strictly calm, essential controls:

1. **Theme:** `Light (Archival Paper)` / `Dark (Evening Study)`
2. **Dark Paper Mode** *(shown when Dark theme is active)*: `Smart Dark Paper` / `Warm Sepia Dim` / `Original Paper`
3. **Page Layout** *(Desktop `>= 768px` only)*: `Two-Page Spread` / `Single Page`
4. **Page Turn:** `Soft Fold` *(default shaded DOM)* / `3D WebGL Curl`
5. **Page-Turn Sound:** `Off` *(default)* / `Subtle Paper Rustle`
6. **Notes Backup:** `Export Notes` / `Import Notes` (`.bookley.json`)

---

## 5. Keyboard Shortcuts & Accessibility

| Shortcut | Action |
| --- | --- |
| `ArrowLeft` / `ArrowRight` | Previous / Next page |
| `PageUp` / `PageDown` | Previous / Next page |
| `Space` / `Shift + Space` | Next / Previous page (when not typing in a note or input) |
| `Ctrl/Cmd + F` | Open in-book text search |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` | Undo / Redo annotation |
| `B` | Toggle bookmark ribbon on current page |
| `1` – `6` | Switch tool: `Read`, `Note`, `Highlight`, `Strike/Circle`, `Pen`, `Eraser` |
| `Esc` | Dismiss selection bar, close popover/drawer, or return to Read mode |
| `Ctrl/Cmd + +` / `-` / `0` | Zoom in / Zoom out / Reset zoom to 100% |

### Accessibility
- **Focus rings:** Visible `2px` **Vibrant Berry** (`#BE185D` / `#F472B6`) outline (`:focus-visible`) with `2px` offset.
- **Screen readers:** Descriptive `aria-label` attributes on every icon-only button, dock tool, ink dot, and page-turn control.
- **Reduced motion:** Honors `prefers-reduced-motion: reduce` by swapping 3D WebGL curls and sliding folds for a calm, instant crossfade.
