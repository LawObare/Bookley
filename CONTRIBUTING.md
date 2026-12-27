# Contributing to Bookley

Thank you for helping improve Bookley. By submitting a pull request or patch, you agree that your contributions are licensed under the **GNU General Public License v3.0 only (`GPL-3.0-only`)** — see [LICENSE](./LICENSE).

---

## Table of Contents

- [Protected `main` Branch Rules](#protected-main-branch-rules)
- [Step-by-Step Contribution Workflow](#step-by-step-contribution-workflow)
- [Development Environment Setup](#development-environment-setup)
- [Codebase Architecture Map](#codebase-architecture-map)
- [Testing and Verification](#testing-and-verification)
- [Engineering, UI, and Privacy Standards](#engineering-ui-and-privacy-standards)
- [Commit and Pull Request Title Standards](#commit-and-pull-request-title-standards)
- [Adding Props, Fonts, Illustrations, or Dependencies](#adding-props-fonts-illustrations-or-dependencies)
- [Reporting Bugs, Proposing Features, and Security](#reporting-bugs-proposing-features-and-security)

---

## Protected `main` Branch Rules

The `main` branch is protected by an active GitHub repository ruleset (**Protect main branch**). External contributions must satisfy every rule below (repository admins retain bypass permissions for maintainer-authored pull requests):

| Rule | What It Means for You |
| --- | --- |
| **Pull request required** | Direct pushes to `main` are blocked. Every change must land through a pull request targeting `main`. |
| **1 approving review required** | At least one approving review is required before a PR can merge. (GitHub prevents PR authors from approving their own PRs.) |
| **Dismiss stale reviews on push** | Pushing additional commits after a PR has been approved dismisses the approval and requires re-review. |
| **Conversation resolution required** | Every review comment thread must be marked resolved before merging. |
| **Linear history required** | Merge commits on `main` are blocked. Rebase your branch onto the latest `main` rather than merging `main` into your branch. |
| **Squash merge only** | Standard merge commits and rebase merges are disabled. Each PR is squash-merged into a single commit on `main`, so **your PR title becomes the commit message on `main`**. |
| **No force pushes or branch deletion** | History rewrites (`git push --force`) and deleting `main` are blocked. |

Because the PR title becomes the permanent squashed commit message on `main`, **every PR title must follow [Conventional Commits](#commit-and-pull-request-title-standards)**.

---

## Step-by-Step Contribution Workflow

### 1. Fork and Clone

If you do not have write access to `LawObare/Bookley`, fork the repository on GitHub first, then clone your fork:

```bash
git clone https://github.com/<your-username>/Bookley.git
cd Bookley
git remote add upstream https://github.com/LawObare/Bookley.git
```

If you have direct repository access, clone directly and create feature branches from `origin/main`.

### 2. Sync `main` and Create a Feature Branch

Always start from an up-to-date `main` branch:

```bash
git checkout main
git pull --ff-only upstream main
git checkout -b feat/your-short-topic
```

Use descriptive branch prefixes:

- `feat/<topic>` — new feature or capability
- `fix/<topic>` — bug fix
- `docs/<topic>` — documentation or screenshots only
- `refactor/<topic>` — behavior-preserving code cleanup
- `test/<topic>` — tests only
- `chore/<topic>` — tooling, dependencies, or release prep
- `ci/<topic>` — GitHub Actions workflow changes

### 3. Make Focused Changes and Clean Commits

Keep each PR focused on a single concern so review stays fast and clean. Write small, logical commits with Conventional Commit messages as you work.

### 4. Verify Locally

Run the full check suite before pushing:

```bash
npm run typecheck && npm run test && npm run build && cargo check --manifest-path src-tauri/Cargo.toml
```

If you edited `packaging/flatpak/app.bookley.reader.metainfo.xml`, also run:

```bash
appstreamcli validate --pedantic packaging/flatpak/app.bookley.reader.metainfo.xml
```

### 5. Keep History Linear (Rebase, Do Not Merge)

If `main` has moved forward while you were working, rebase your branch instead of creating a merge commit:

```bash
git fetch upstream
git rebase upstream/main
```

Re-run local checks after rebasing, then push your feature branch (`--force-with-lease` only if you rebased a branch that was already pushed):

```bash
git push -u origin feat/your-short-topic
```

### 6. Open a Pull Request

Open a PR targeting `main` and fill out [`.github/PULL_REQUEST_TEMPLATE.md`](./.github/PULL_REQUEST_TEMPLATE.md):

- Use a **Conventional Commit PR title** (for example: `fix(reader): keep lookup pill clear of selection handles`).
- Summarize the **what** and **why**, list verification commands executed, and attach before/after screenshots for UI changes.
- Verify no unrelated files, temporary profiles, or secrets are included.

### 7. Address Review Feedback and Squash-Merge

- Push requested fixes as commits on the same branch (note: pushing dismisses prior approvals, so request a fresh review afterward).
- Reply to and resolve every review thread once addressed.
- Once approved and checks pass, the PR is **squash-merged** into `main`, preserving a clean linear history.
- Delete the merged feature branch and sync your local `main`.

---

## Development Environment Setup

### Web / Frontend (Required)
- **Node.js `22+`** for Vite, Vitest, and Tauri frontend work.
- **Node.js `24+`** for Capacitor 9 CLI commands (`npx cap ...`).
- Install dependencies with `npm ci` (or `npm install` when updating dependencies).

### Linux Desktop — Tauri v2 (Optional for Frontend-Only PRs)
- **Rust & Cargo** (stable toolchain via `rustup`).
- System packages on Ubuntu 24.04 / Debian:
  ```bash
  sudo apt-get update
  sudo apt-get install -y \
    build-essential \
    pkg-config \
    libwebkit2gtk-4.1-dev \
    libayatana-appindicator3-dev \
    librsvg2-dev \
    libssl-dev \
    patchelf
  ```
- Run desktop dev mode with `npm run tauri:dev`.
- Build release bundles with `NO_STRIP=true npm run tauri:build`.

### Android — Capacitor 9 (Optional)
- **Node.js `24+`**, **JDK 21** (full JDK with `javac`), and **Android SDK** with `platform-tools`, `platforms/android-37.0`, and `build-tools/37.0.0`.
- See [docs/06-native-packaging.md](./docs/06-native-packaging.md) for full setup, signing, and troubleshooting details.
- Never commit `.keystore`, `.jks`, or `keystore.env` files.

---

## Codebase Architecture Map

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | Top-level routing between Library and lazy-loaded Reader, history stack, Android Back button & PDF intent listener |
| `src/components/library/` | `LibraryView`, `StandingBookshelf`, `CoverGrid`, `ShelfDecor` (52 SVG props + tier packing), `BookContextMenu`, `ShelfCustomizeModal`, `LicensesModal` |
| `src/components/common/` | Shared UI primitives (`ErrorBoundary`, `EmptyState`, `CircularProgress`) |
| `src/reader/` | `ReaderView`, `PdfPageCanvas`, `pageBitmapCache`, `PageAnnotationLayer`, `WritingDock`, `ReaderDrawer`, `ReaderSearchBar`, `ReaderSettingsPopover`, `SelectionLookupPopover`, `touchTextSelect`, `mobileGestureUtils`, `webLookup`, `pdfEngine`, `pdfSearch`, `outlineUtils`, `grabfoldAdapter`, `annotationUtils`, `readerUtils` |
| `src/db/` | Dexie schema (`schema.ts`), platform PDF binary storage drivers (`storage.ts`), PDF import & clothbound fallback (`importPdf.ts`), JSON backup/export (`backup.ts`) |
| `src/hooks/` | `useLibrary`, `useShelfCustomization`, `useTheme`, and silent desktop `useAppUpdater` |
| `src/assets/` | Bundled SVG shelf props (`decor/` + `ATTRIBUTION.md`), empty/error illustrations, and wordmark font |
| `src/styles/` | Design tokens and global reader/text-layer CSS (`global.css`) |
| `src-tauri/` | Tauri v2 Rust host, hardened CSP (`tauri.conf.json`), updater capabilities, and desktop/mobile icons |
| `packaging/flatpak/` | Flatpak manifest (`app.bookley.reader.yml`), XDG `.desktop` entry, and AppStream metadata |
| `snap/` | Snapcraft `core24` packaging configuration |
| `scripts/` | `prepare-android.mjs` (reproducible icons, PDF intent filter, versioning, and env-driven release signing) |
| `docs/` | Architecture, color system, interaction specs, mobile spec, edge cases, packaging guide, and README screenshots |
| `.github/workflows/` | `release.yml` (checks, Linux AppImage/deb + signed `latest.json`, signed Android APK, SHA-256 checksums, GitHub Release publish) |

---

## Testing and Verification

### Automated Checks

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Type-check all TypeScript sources (`tsc --noEmit`) |
| `npm run test` | Run all Vitest unit tests (`jsdom` environment) |
| `npm run build` | Type-check and produce production bundle in `dist/` |
| `cargo check --manifest-path src-tauri/Cargo.toml` | Verify Tauri v2 Rust crate compiles cleanly |
| `appstreamcli validate --pedantic packaging/flatpak/app.bookley.reader.metainfo.xml` | Validate Flathub/AppStream metadata |

### Unit Testing Conventions
- Place specs in sibling `__tests__/` directories (for example, `src/reader/__tests__/touchTextSelect.test.ts`).
- Keep complex logic (geometry, zoom clamping, tier packing, arrow routing, backup remapping, chunked buffers, hit-testing) in pure helper functions so they are straightforward to unit-test without spinning up a browser.
- Ensure tests never require network access or native Android/Tauri globals.

### Manual QA Checklist (for UI and Reader Changes)
- **Desktop Light & Dark Modes:** Verify contrast, focus rings, *Original* / *Sepia* / *Smart* paper modes, and hover-only affordances.
- **Reader Annotations & Zoom:** Test switching tools without resizing the stage, zooming in/out without dark/blackout flashes, fast page turns, and anchored lookup arrows remaining clear of text.
- **Mobile Viewport (`390×844`):** Verify single-page layout, bottom `<` / `>` controls while zoomed, direct touch-sweep Highlight/Markup without OS handle collisions, soft-keyboard-safe Note composer, and multi-tier shelf wrapping with zero prop overlap.

---

## Engineering, UI, and Privacy Standards

- **Offline-first:** Do not add CDN fonts, remote scripts, analytics, telemetry, or mandatory API keys. Bundle UI assets, icons, props, and workers locally.
- **Calm, uncluttered UI:** Avoid nested card clutter, noisy badges, or emoji in UI copy, code, commit messages, or documentation. Preserve visible focus rings, clear `aria-label`s, and `prefers-reduced-motion` handling.
- **Mobile and desktop parity:** Respect safe-area insets (`.safe-pt`, `.safe-pb`), `100dvh`, touch target sizing, DPR caps (`computeOptimalCanvasDpr`), and hover gating (`sm:group-hover:` / `md:group-hover:`).
- **Dynamic Capacitor imports:** Guard `@capacitor/*` imports behind async runtime checks (`Capacitor.isNativePlatform()`) so web, Tauri, and `jsdom` unit tests never fail at import time.
- **Network & CSP discipline:** Keep outbound endpoints strictly minimal and documented in [SECURITY.md](./SECURITY.md) and `src-tauri/tauri.conf.json`. Sanitize any external HTML returned from lookup services before rendering.
- **Never commit secrets or generated junk:** Keep keystores, signing keys, `keystore.env`, temporary browser profiles, and `android/` build artifacts out of git.

---

## Commit and Pull Request Title Standards

Use **Conventional Commits** (`<type>(<scope>): <imperative summary>`) for commits and PR titles. Remember: because `main` uses squash merging, **the PR title becomes the commit message on `main`**.

| Type | When to Use |
| --- | --- |
| `feat` | A new user-facing feature |
| `fix` | A bug fix |
| `docs` | Documentation, screenshots, or PR template updates |
| `refactor` | Code restructuring without behavior changes |
| `perf` | Performance improvements |
| `style` | Visual/CSS or formatting tweaks without logic changes |
| `test` | Adding or updating tests |
| `chore` | Version bumps, lockfiles, dependencies, maintenance |
| `ci` | GitHub Actions workflow changes |

Examples:
- `fix(reader): keep lookup arrows outside word and note boxes`
- `feat(library): add worst-case shelf tier packing for mobile`
- `docs(readme): add installation steps and feature screenshots`
- `test(storage): cover chunked buffer splitting`

### Pre-PR Self-Review Checklist
- Branched cleanly from the latest `main` (no direct pushes or merge commits).
- PR title follows Conventional Commits.
- Diff contains only changes related to the PR scope.
- `npm run typecheck`, `npm run test`, and `npm run build` pass (plus `cargo check` / `appstreamcli validate` when applicable).
- Documentation and screenshots updated if user-facing behavior changed.

---

## Adding Props, Fonts, Illustrations, or Dependencies

Before adding any third-party asset or package:

1. Confirm its exact creator, source URL, and license, ensuring compatibility with `GPL-3.0-only` redistribution (or documenting any explicitly approved exception).
2. Add every new bookshelf prop to [`src/assets/decor/ATTRIBUTION.md`](./src/assets/decor/ATTRIBUTION.md).
3. Update [`THIRD_PARTY_LICENSES.md`](./THIRD_PARTY_LICENSES.md) and [`src/components/library/LicensesModal.tsx`](./src/components/library/LicensesModal.tsx).
4. Prefer local bundled SVG/WOFF2 assets over remote URLs so offline behavior never regresses.

---

## Reporting Bugs, Proposing Features, and Security

- **Bug reports:** Open a GitHub issue with your Bookley version (`v0.1.1`, etc.), platform/OS (Linux AppImage/deb/distro or Android version + device), clear steps to reproduce, expected vs. actual behavior, and a screenshot if visual.
- **Feature proposals:** Open an issue describing the reader/library problem first before writing a large PR so design trade-offs (offline-first, mobile parity, calm UI) can be aligned early.
- **Security vulnerabilities:** Do **not** open a public issue with exploit details. Follow [SECURITY.md](./SECURITY.md) to report privately via GitHub Security Advisories.
