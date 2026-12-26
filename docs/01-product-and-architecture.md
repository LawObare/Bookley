# 01 — Product & Architecture Specification

**Status:** Draft (Grilling Session 2)  
**Product:** Bookley — Offline-first, zero-hosting PDF book reader for desktop and mobile.

---

## 1. Product Vision

Bookley turns uploaded PDFs—both **novels/non-fiction** and **dense textbooks/technical papers**—into tactile, open-book reading experiences. It runs completely offline with zero hosting fees, zero required accounts, and zero mock data on first launch.

### Target Platforms
- **Desktop (primary):** Ubuntu Linux (`.deb` / `.AppImage` via **Tauri v2**). Cross-platform ready for Windows (`.msi` / `.exe`) and macOS (`.dmg`).
- **Mobile (primary):** Android (`.apk` via **Capacitor**). Cross-platform ready for iOS via Capacitor plugins.
- **Browser Dev Mode:** Works locally in Vite during development using OPFS + IndexedDB.

### Core Principles
- **Zero hosting:** No `.vercel`, `.onrender`, or cloud backend required.
- **100% offline by design:** Fonts, icons, PDF.js worker, and empty-state SVGs are bundled locally.
- **No mock data:** First launch displays an empty personal shelf with a single clear upload action.
- **Independent per device (v1):** Each device owns its local library, with 1-click export/import backup files (`.bookley.json` for a single book's notes or a full backup bundle).

---

## 2. Zero-Hosting Native Architecture

```mermaid
flowchart LR
  subgraph Core["Shared Web Core (React 19 + TS + Vite 6 + Tailwind v4)"]
    UI["Library & Reader UI"]
    Engine["PDF Engine (pdfjs-dist) + Page Turn (grabfold)"]
    Annot["Normalized [0..1] Annotations & Notes"]
  end

  subgraph Driver["Unified StorageDriver Interface"]
    Tauri["Tauri FS Driver (Desktop: Ubuntu / Win / macOS)"]
    Cap["Capacitor Filesystem Driver (Mobile: Android / iOS)"]
    Web["OPFS + IndexedDB/Dexie Driver (Browser Dev Fallback)"]
  end

  UI --> Engine
  UI --> Annot
  Engine --> Driver
  Annot --> Driver
```

### Shared Stack
- **UI Framework:** React 19, TypeScript, Vite 6, Tailwind CSS v4.
- **Icons:** `@phosphor-icons/react` (`regular` weight default, `fill` for active bookmark/selection states). Zero emojis anywhere.
- **Fonts (self-hosted via `@fontsource`):** Fraunces, Figtree, Caveat Brush.
- **Illustrations:** Locally bundled, recolored **Storyset `rafiki`** SVGs (`src/assets/illustrations/`).

### Unified `StorageDriver`
A single TypeScript interface abstracts binary PDF storage and metadata persistence across targets:

| Target | Raw PDF Binary Store | Structured Metadata & Annotations |
| --- | --- | --- |
| **Desktop (Tauri v2)** | App data directory via Tauri FS (`books/<id>.pdf`) | IndexedDB (Dexie) |
| **Mobile (Capacitor)** | Device app storage via Capacitor Filesystem (`books/<id>.pdf`) | IndexedDB (Dexie) |
| **Browser Dev Fallback** | OPFS (`books/<id>.pdf`) with IndexedDB blob fallback | IndexedDB (Dexie) |

### Data Model Overview
- **`books`:** `id`, SHA-256 `fingerprint` (deduplication), `title`, `author`, `pageCount`, `coverBlob` (Page-1 WebP thumbnail), `coverColor` (dominant color sampled from Page 1 for auto-styled standing spines), `currentPage`, `lastReadAt`, `addedAt`, `shelf` (`'reading' | 'library' | 'finished'`), `storageKind`, `fileSize`.
- **`annotations`:** `id`, `bookId`, `pageNumber`, `kind` (`'note' | 'highlight' | 'strike' | 'underline' | 'circle' | 'ink'`), `color`, `payload` (stored in **normalized `[0..1]` page coordinates**), `createdAt`, `updatedAt`.
- **`bookmarks`:** `id`, `bookId`, `pageNumber`, `label`, `createdAt`.
- **`preferences`:** Theme (`light | dark`), dark-mode PDF paper treatment (`smart-dark | sepia-dim | original`), page-turn renderer (`dom-fold | webgl-curl`), default ink color, single/spread preference.

---

## 3. PDF Rendering & Page-Turn Engine

### PDF Rendering (`pdfjs-dist`)
- Local, bundled `pdf.worker.min.mjs` (zero CDN requests).
- **Windowed on-demand rendering:** Only render pages `current - 2` through `current + 3` at crisp HiDPI (`Math.min(devicePixelRatio, 2)`).
- **Bounded LRU cache:** Keep at most ~14 rendered page canvases in memory, with explicit cleanup on eviction so 500+ page textbooks stay light on mobile RAM.
- **Selectable text layer:** Transparent PDF.js text layer positioned over the canvas to enable word selection, highlighting, strikethrough, circling, copying, and full-document search (`Ctrl/Cmd + F`).
- **Native PDF features:** Table of Contents from embedded PDF outlines and clickable internal links.

### Smooth Page Turning (`grabfold`)
- Primary engine: **`grabfold`** (MIT, zero dependencies, TypeScript, `grabfold/react` adapter).
- Grab **anywhere** along a page edge to fold with realistic crease geometry, hover corner peeks, velocity flicks, and hard covers.
- **Responsive layout:**
  - Desktop / landscape tablet: **Two-page open-book spread** with subtle center spine shadow and proportional stacked page edges.
  - Mobile portrait: **Single-page view**.
- **Optional 3D GPU Curl:** `grabfold/webgl` offered as a toggleable **"3D Paper Curl (WebGL)"** preference, automatically falling back to the shaded DOM fold where WebGL is unavailable.
- Live DOM rendering keeps text selectable and annotations interactive at rest without cloning React trees.

### Textbook Zoom & Gesture Rule
- Supports pinch-to-zoom, `Ctrl/Cmd + Wheel`, and double-tap zoom with debounced HiDPI re-rendering.
- **Zoom locks page-turn drag:** Whenever zoom is **> 100%**, page-turn dragging is disabled so the user can pan freely across dense diagrams, equations, and footnotes.
- Pinching back to `100%` (or tapping subtle edge arrows / pressing arrow keys) resumes normal page turning.

---

## 4. Portability & Offline Asset Policy
- Every external dependency (fonts, PDF worker, icons, SVGs) is resolved from local disk at runtime.
- **Export / Import:**
  - Per-book notes export/import (`.bookley.json`) containing all annotations, notes, and bookmarks for that book (matched by SHA-256 fingerprint).
  - Full library backup/restore bundle for moving between Ubuntu and Android without a server.
