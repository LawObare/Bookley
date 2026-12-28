# Third-Party Licenses & Attributions

Bookley's source code is licensed under the **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [LICENSE](./LICENSE).

This document lists the third-party fonts, artwork, icon sets, online data sources, and software libraries bundled with or accessed by Bookley.

---

## Wordmark Font (Excluded from GPL-3.0)

- **`src/assets/fonts/MustardComics.otf`** — *Mustard Comics* © 2021 Allea Sweet / GlyphStyle, All Rights Reserved.
  - Licensed separately by GlyphStyle as **free for personal use only**.
  - This file is **excluded from Bookley's GPL-3.0-only license**. Any commercial redistribution or fork distributing this font file must obtain a commercial license from GlyphStyle (`https://www.glyphstyle.net`) or replace the wordmark font with an open-source font.

---

## Illustrations (Empty & Error States)

- **`src/assets/illustrations/empty-library.svg`** — Original Bookley neutral wooden-bookshelf vector artwork, licensed under `GPL-3.0-only`.
- **4 recolored `rafiki` SVGs in `src/assets/illustrations/`** (`empty-notes.svg`, `empty-search.svg`, `error-not-found.svg`, `error-pdf.svg`).
  - **Illustrations by Storyset** — [https://storyset.com](https://storyset.com) (Freepik License, free with attribution).

---

## Bookshelf Props (`src/assets/decor/`, 52 SVGs)

Per-file source and license metadata is listed in [src/assets/decor/ATTRIBUTION.md](./src/assets/decor/ATTRIBUTION.md).

- **Microsoft Fluent Emoji Flat** (`https://github.com/microsoft/fluentui-emoji`) — **MIT License** (35 props).
- **Google Noto Emoji** (`https://github.com/googlefonts/noto-emoji`) — **Apache License 2.0** (4 props: `bamboo`, `amphora`, `mantel-clock`, `teddy`).
- **Evergrow WithIcons Pastel** (`https://github.com/withevergrow/withicons`) — **MIT License** (2 props: `lamp`, `desk-lamp`).
- **Twitter / jdecked Twemoji** (`https://github.com/jdecked/twemoji`) — **CC-BY 4.0** (1 prop: `fern`).
- **SVG Repo** (`https://www.svgrepo.com`) — 10 individually verified props:
  - `globe` — Ahmad Fawaid — **Public Domain**
  - `bonsai` — maxicons — **CC Attribution 4.0 (CC-BY 4.0)**
  - `candle` — anlieve — **CC Attribution 4.0 (CC-BY 4.0)**
  - `snake-plant`, `pothos`, `cactus`, `mug`, `hourglass`, `inkwell`, `radio` — **SVG Repo License** (free for open-source and commercial projects; redistribution as a standalone icon pack prohibited; attribution appreciated).

---

## Bundled Typography (SIL Open Font License 1.1)

Bundled offline via Fontsource (`@fontsource*`):

- **Bricolage Grotesque Variable** (`@fontsource-variable/bricolage-grotesque`) — SIL OFL-1.1
- **Nunito Variable** (`@fontsource-variable/nunito`) — SIL OFL-1.1
- **Caveat Brush** (`@fontsource/caveat-brush`) — SIL OFL-1.1
- **Kalam** (`@fontsource/kalam`) — SIL OFL-1.1
- **Marck Script** (`@fontsource/marck-script`) — SIL OFL-1.1
- **Mynerve** (`@fontsource/mynerve`) — SIL OFL-1.1
- **Patrick Hand** (`@fontsource/patrick-hand`) — SIL OFL-1.1
- **Reenie Beanie** (`@fontsource/reenie-beanie`) — SIL OFL-1.1

---

## Online Lookup Services

When the user explicitly triggers an in-app word or passage lookup:

- **Wikipedia** & **Wiktionary** — Text content available under **Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)** (`https://creativecommons.org/licenses/by-sa/4.0/`).
- **Free Dictionary API** — `https://dictionaryapi.dev`.

---

## Runtime Libraries

### MIT License
- `react` & `react-dom`
- `framer-motion`
- `grabfold`
- `perfect-freehand`
- `@phosphor-icons/react`
- `@capacitor/core`, `@capacitor/app`, `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/status-bar`

### Apache License 2.0
- `pdfjs-dist` (PDF.js)
- `dexie` & `dexie-react-hooks`

### MIT OR Apache-2.0
- `tauri`, `tauri-plugin-fs`, `@tauri-apps/api`, `@tauri-apps/plugin-fs`
- `serde`, `serde_json`
