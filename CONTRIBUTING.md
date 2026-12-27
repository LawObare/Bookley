# Contributing to Bookley

Thanks for helping improve Bookley. By contributing, you agree that your contributions are licensed under the **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [LICENSE](./LICENSE).

---

## Prerequisites

- **Node.js:** `22+` for Vite/Tauri development; **`24+`** for Capacitor 9 CLI commands (`npx cap ...`).
- **Rust & Cargo:** required for Tauri v2 desktop builds (`webkit2gtk-4.1`, `gtk+-3.0`, `pkg-config` on Ubuntu/Linux).
- **Android builds (optional):** JDK 21 and Android SDK (API 37 + build-tools). See [docs/06-native-packaging.md](./docs/06-native-packaging.md).

---

## Local Setup

```bash
npm install
npm run dev
```

Before opening a pull request, run the full check suite:

```bash
npm run typecheck && npm run test && npm run build && cargo check --manifest-path src-tauri/Cargo.toml
```

---

## Engineering Conventions

- **Offline-first:** Do not add CDN fonts, remote scripts, analytics, or mandatory API keys. Bundle all UI assets, icons, props, and workers locally inside `src/assets/` or `dist/`.
- **Minimal, calm UI:** Keep headers quiet, avoid visual clutter (nested cards, glowing badges, emoji in UI/code), and preserve accessible focus rings, `aria-label`s, and `prefers-reduced-motion` support.
- **Mobile & desktop parity:** Test touch targets, safe-area insets (`.safe-pt`, `.safe-pb`), `100dvh`, and hover-only affordances (`md:opacity-0 md:group-hover:opacity-100`).
- **Dynamic Capacitor imports:** Guard `@capacitor/*` imports inside async runtime checks (`Capacitor.isNativePlatform()`) so web, Tauri, and `jsdom` unit tests never break at import time.
- **Unit tests:** Place Vitest specs in sibling `__tests__/` directories and cover pure helpers and edge cases.

---

## Commit Style

Use **Conventional Commits** (`feat`, `fix`, `refactor`, `perf`, `style`, `test`, `docs`, `chore`) with a clear module scope, e.g.:

- `fix(reader): clamp note editor above soft keyboard`
- `feat(shelf): add free floor placement for props`
- `test(storage): cover chunked buffer splitting`

Keep commits tightly scoped so changes are easy to review and bisect.

---

## Third-Party Assets & Licensing

- Verify the exact license and creator of any font, SVG, illustration, or library before adding it.
- Record all new props in [src/assets/decor/ATTRIBUTION.md](./src/assets/decor/ATTRIBUTION.md) and update [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) and [LicensesModal.tsx](./src/components/library/LicensesModal.tsx).
- Do not introduce assets whose licenses are incompatible with GPL-3.0 redistribution without clearly documenting the exception and getting maintainer approval.
