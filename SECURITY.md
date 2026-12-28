# Security & Privacy Policy

## Local-First Privacy Model

Bookley is designed to keep your reading library private by default:

- **No accounts, telemetry, or analytics.** Bookley collects no usage data and operates without a backend server.
- **Local storage only.** PDFs, custom covers, bookshelves, bookmarks, highlights, ink strokes, and notes are stored strictly on your device (`AppData/books/` on desktop, `Directory.Data/books/` on Android, OPFS/IndexedDB in browsers).
- **Session-only PDF passwords.** Passwords entered for encrypted PDFs are kept only in memory for the current session and are never persisted to disk, IndexedDB, or backups.
- **Limited outbound HTTPS requests only.** Bookley makes network requests strictly in two cases:
  - **User-initiated lookups** (only when you explicitly look up a word or passage):
    - `https://api.dictionaryapi.dev` (Free Dictionary API)
    - `https://en.wiktionary.org` (Wiktionary)
    - `https://en.wikipedia.org` (Wikipedia)
  - **Read-only update metadata checks** (sending no user data or identifiers):
    - Linux and Windows desktop (Tauri builds): `https://github.com/LawObare/Bookley/releases/latest/download/latest.json` (signatures verified against the public key embedded in `src-tauri/tauri.conf.json`)
    - Android (Capacitor builds): `https://api.github.com/repos/LawObare/Bookley/releases/latest` (read-only version and `.apk` download URL lookup)
- **HTML sanitization.** External lookup responses are sanitized before rendering in the lookup card.

## Desktop Hardening (Tauri v2)

Production desktop builds enforce a strict Content Security Policy in [src-tauri/tauri.conf.json](./src-tauri/tauri.conf.json) restricting `default-src` to `'self'` and allowing outbound `connect-src` only to local IPC and the three lookup endpoints above.

## Supported Versions

Only the latest release on `main` (`0.1.x`) receives security updates.

## Reporting a Vulnerability

If you discover a security vulnerability (for example, XSS via PDF metadata/outline/lookup responses, CSP bypass, or unsafe file handling):

1. **Do not** open a public issue with exploit details.
2. Report it privately using GitHub Security Advisories on the repository (`Security -> Report a vulnerability`), including steps to reproduce and affected version/platform.
3. Expect an acknowledgement and investigation as soon as possible, followed by a fix and release note once verified.
