# 02 — Brand Identity & Functional Color System

**Status:** Locked (Grilling Session 6 — Palette & IA Reset)  
**Design Ethos:** *Berry-Plum & Warm Alabaster* — derived from an **Analogous Warm Jewel Harmony (`338°–350°`)** paired with crisp, airy neutrals following IxDF UI color palette principles. Zero teal/parchment clichés.

---

## 1. Brand Identity & Color Scheme Harmony

### Chosen Color Scheme: Analogous Warm Jewel (`338°–350°`) on Warm Alabaster
- **Primary Brand Accent (`338°`):** **Vibrant Berry** — `#BE185D` (Light) / `#F472B6` (Dark).
- **Deep Brand Anchor (`346°`):** **Deep Plum-Wine** — `#881337` (Light hover/icon) / `#FB7185` (Dark emphasis).
- **Neutral Surface Family (`60%`):** **Warm Alabaster** — `#FAF8F7` canvas, `#F2EEEC` desk, `#FFFFFF` / `#FCFBFA` crisp paper (Dark: `#141213` desk, `#1C191A` surface, `#242021` paper).
- **Structural Ink Family (`30%`):** **Deep Plum-Espresso** — `#231A1D` primary ink, `#504448` secondary ink, `#6E6166` muted metadata.

### Why Analogous Warm Jewel + Crisp Alabaster?
- **Effortless blending:** Berry (`338°`) and Deep Plum-Wine (`346°`) sit side-by-side on the color wheel, blending harmoniously without optical vibration or jarring clashes.
- **No AI clichés:** Leaves behind generic teal/parchment and SaaS indigo/violet gradients for a distinct, tactile literary palette.
- **Crisp breathing room:** Pairing high-chroma berry with 60% clean Warm Alabaster lets the 10% accent pop unmistakably on buttons, circular progress rings, and active navigation without ever flooding the screen.

---

## 2. Color Psychology (What Readers Feel)

| Role | Color & Hue | How It Makes Readers Feel |
| --- | --- | --- |
| **Primary Accent (10%)** | **Vibrant Berry** (`338°`, `#BE185D` / `#F472B6`) | **Expressive, creative, and inviting**—sparks joy when opening a book, marking progress, or adding a highlight, while staying unmistakable among competitor icons. |
| **Deep Brand Anchor** | **Deep Plum-Wine** (`346°`, `#881337`) | Evokes **literary richness, clothbound volumes, and warm dark-wood bookshelves**—grounding the bright berry with classic editorial weight. |
| **Dominant Neutrals (60%)** | **Warm Alabaster** (`#FAF8F7` light / `#141213` dark) | **Clean, modern, airy, and restful**—eliminates yellowed heaviness and avoids harsh pure `#FFFFFF` / `#000000` screen glare. |
| **Structural Ink (30%)** | **Deep Plum-Espresso** (`#231A1D` / `#504448`) | **Warm editorial authority**—razor-sharp legibility that subtly harmonizes with the berry-plum brand rather than cold gray-black. |

---

## 3. Strict 60 / 30 / 10 Budget

> **Hard rule:** Never place oversized solid color banners or hero blocks covering > 10% of the viewport. Vibrant Berry (`#BE185D` / `#F472B6`) is reserved strictly for:
> - Primary CTAs (`Add PDF`, `Continue Reading`, `Unlock`)
> - Circular progress ring arcs
> - Active tab underline / active navigation indicator
> - Bookmark ribbon & focus rings

- **~60% Dominant (Calm Neutrals):** Warm Alabaster canvas (`#FAF8F7` / `#1C191A`), desk (`#F2EEEC` / `#141213`), open book paper (`#FCFBFA` / `#242021`).
- **~30% Secondary (Structure & Ink):** Typography (`#231A1D` / `#504448`), hairline dividers (`#E4DDD9` / `#332D2F`), bookshelf wood tones (`#3B282A` / `#2A1D1F` in Bookshelf View).
- **~10% Accent (Intentional Focus):** Vibrant Berry (`#BE185D` / `#F472B6`) & Deep Plum-Wine (`#881337`).

---

## 4. Logo & App Icon Specification
- **Shape:** Rounded-square app icon resembling a cloth-bound hardcover book.
- **Base surface:** **Deep Plum-Wine** (`#881337`) with subtle matte hardcover framing (no glossy gradients or glowing shadows).
- **Center mark:** Minimal open-page fold silhouette in **Warm Alabaster** (`#FAF8F7`).
- **Signature detail:** A notched bookmark ribbon dropping from the top center crease in **Vibrant Berry** (`#BE185D` / `#F472B6`).
- **Wordmark (in-app header):** Standalone `Bookley` set in **Mustard Comics** (bundled locally from `src/assets/fonts/MustardComics.otf`, no icon in the header). Bespoke app icon is reserved for desktop/Android app icon & favicon.

---

## 5. Separated Semantic Color Tokens

### Neutral Ramp — Light Mode (Warm Alabaster)
| Token | Hex | Role |
| --- | --- | --- |
| `--neutral-0` | `#FCFBFA` | Book paper surface (open page) & crisp inputs |
| `--neutral-50` | `#FAF8F7` | **60% dominant** app canvas |
| `--neutral-100` | `#F2EEEC` | Reader desk surface & subtle hover fills |
| `--neutral-200` | `#E4DDD9` | `1px` hairline borders & dividers |
| `--neutral-300` | `#CEC3BF` | Strong borders & progress ring track |
| `--neutral-500` | `#6E6166` | Muted metadata, captions, placeholders |
| `--neutral-700` | `#504448` | Secondary ink & inactive icons |
| `--neutral-900` | `#231A1D` | Primary reading & UI ink (never pure `#000000`) |

### Neutral Ramp — Dark Mode (Evening Plum-Charcoal)
| Token | Hex | Role |
| --- | --- | --- |
| `--neutral-950` | `#141213` | **60% dominant** reader desk |
| `--neutral-900` | `#1C191A` | App & chrome surface |
| `--neutral-850` | `#242021` | Book paper surface (Smart Dark Paper) |
| `--neutral-800` | `#332D2F` | `1px` hairline borders & dividers |
| `--neutral-400` | `#A99DA1` | Secondary text & metadata |
| `--neutral-100` | `#F3EEEC` | Primary UI ink (never pure `#FFFFFF`) |

### Brand Anchors
| Role | Light Mode | Dark Mode | Usage Rule |
| --- | --- | --- | --- |
| **Primary — Vibrant Berry (`338°`)** | `#BE185D` | `#F472B6` | Primary CTAs, circular progress ring arc, active nav, focus rings |
| Primary Hover | `#9D174D` | `#F9A8D4` | Hover state |
| Primary Pressed | `#831843` | `#EC4899` | Active/pressed state |
| Primary Soft Tint | `#FBE8F0` | `#311924` | Subtle active tool / selected row backing |
| Text on Primary | `#FFFFFF` | `#190B12` | Button labels & icons on primary fill |
| **Deep Anchor — Plum-Wine (`346°`)** | `#881337` | `#FB7185` | App icon base, bookmark ribbon contrast, deep emphasis |
| **Bookshelf Wood (Standing Spines View)** | `#3B282A` | `#2A1D1F` | Shelf back & ledge surface evoking warm espresso-mahogany |

### Semantic States (Always Paired with Phosphor Icon + Label)
| State | Foreground | Soft Background | Never Color Alone |
| --- | --- | --- | --- |
| **Success** | `#1B7A4E` | `#E3F4EC` | `CheckCircle` icon + text |
| **Warning** | `#B26A00` | `#FDF1DC` | `Warning` icon + text |
| **Error** | `#C62828` | `#FDE8E8` | `WarningCircle` icon + text |
| **Info** | `#1D5B9B` | `#E5F0FA` | `Info` icon + text |

### Curated Book Annotation Inks & Highlighters
**5 Fountain & Pen Inks** (used for Caveat Brush interlinear notes, freehand scribbles, underlines, and circles):
1. **Blue-Black Fountain:** `#263B5E`
2. **Berry Red:** `#A8244D`
3. **Forest Ink:** `#2F5D46`
4. **Graphite Pencil:** `#4A4346`
5. **Warm Sepia:** `#7A4E2D`

**4 Archival Highlighter Tints** (rendered with `mix-blend-mode: multiply` over light paper):
1. **Warm Amber:** `#F2D27A`
2. **Blush Rose:** `#F2B6C6`
3. **Sage Leaf:** `#B8D8BA`
4. **Soft Lavender:** `#D2BEE6`

---

## 6. WCAG Contrast Verification Targets

> Minimum **4.5:1** for body text and **3.0:1** for large text, icons, and UI boundaries.

| Pair (Foreground on Background) | Approx. Ratio | Status |
| --- | --- | --- |
| `#231A1D` on `#FAF8F7` (primary ink on light canvas) | ~15.4:1 | Pass (AAA) |
| `#231A1D` on `#FCFBFA` (primary ink on book paper) | ~16.2:1 | Pass (AAA) |
| `#504448` on `#FAF8F7` (secondary ink on light canvas) | ~8.7:1 | Pass (AAA) |
| `#6E6166` on `#FAF8F7` (muted metadata on light canvas) | ~5.5:1 | Pass (AA+) |
| `#FFFFFF` on `#BE185D` (button text on Vibrant Berry) | ~6.1:1 | Pass (AA+) |
| `#FFFFFF` on `#881337` (text/mark on Deep Plum-Wine) | ~9.8:1 | Pass (AAA) |
| `#F3EEEC` on `#1C191A` (primary ink on dark surface) | ~15.0:1 | Pass (AAA) |
| `#A99DA1` on `#1C191A` (secondary text on dark surface) | ~6.3:1 | Pass (AA) |
| `#190B12` on `#F472B6` (button text on dark Berry) | ~7.1:1 | Pass (AAA) |

*(Grayscale Hierarchy Check: Every screen must be verified in grayscale to confirm spacing, weight, and value carry the hierarchy without hue alone.)*

---

## 7. Dark Mode PDF Paper Treatments

1. **Smart Dark Paper (default):** Warm plum-charcoal inversion matched to `#242021` book surface so white PDF pages melt into the evening desk.
2. **Warm Sepia Dim:** Softly dimmed warm paper with zero inversion—preserves original photos, charts, and diagrams.
3. **Original Paper:** Standard dimmed PDF brightness on the `#141213` dark desk for exact color accuracy.

---

## 8. Typography & Iconography (100% Locally Bundled)

- **Logo Wordmark:** **Mustard Comics** (standalone `Bookley` in the header, bundled locally from `src/assets/fonts/MustardComics.otf`).
- **Display & Titles:** **Bricolage Grotesque Variable** (quirky, playful indie-bookshop grotesk, bundled offline via `@fontsource-variable/bricolage-grotesque`).
- **UI & Controls:** **Nunito Variable** (warm, rounded humanist sans-serif, bundled offline via `@fontsource-variable/nunito`).
- **Handwritten Notes:** **Caveat Brush** (bundled offline via `@fontsource/caveat-brush`).
- **Type Scale — Minor Third (`1.20` ratio, base `16px`):**
  - `xs`: `0.833rem` (`13.3px`) — metadata, page numbers, quiet labels
  - `base`: `1rem` (`16px`) — body UI, drawer items
  - `lg`: `1.2rem` (`19.2px`) — section subheadings, book titles
  - `xl`: `1.44rem` (`23px`) — view headers
  - `2xl`: `1.728rem` (`27.6px`) — screen mastheads
  - `3xl`: `2.074rem` (`33.2px`) — empty-state display headline
- **Icons:** `@phosphor-icons/react` (`regular` default, `fill` for active nav/bookmark/selection states). **Zero emojis.**

### Storyset `rafiki` SVG Recoloring Map
When fetched locally via `mcp-storyset` in style **`rafiki`**, SVG fills are remapped to the Berry-Plum system:
- Primary illustration accent → `#BE185D` (Vibrant Berry)
- Secondary deep accent → `#881337` (Deep Plum-Wine)
- Linework / ink → `#231A1D` (Deep Plum-Espresso)
- Soft backdrop shapes → `#F0ECEA` (Warm Alabaster Tint)
