# 06 — Native Packaging (Ubuntu Desktop & Android)

Bookley ships offline-first with **zero hosting required**. All fonts, icons, illustrations, and PDF.js workers are bundled locally inside `dist/`.

## Ubuntu / Linux Desktop (Tauri v2)

Prerequisites (already installed on this machine):
- Rust & Cargo (`rustc 1.99+`)
- `webkit2gtk-4.1`, `gtk+-3.0`, `pkg-config`

Run in development:
```bash
npm run tauri:dev
```

Build native `.deb` and `.AppImage` installers:
```bash
npm run tauri:build
```

Installers are written under `src-tauri/target/release/bundle/`.
PDFs are stored directly in `AppData/books/<bookId>.pdf` via `TauriFsStorageDriver` (`@tauri-apps/plugin-fs`).

## Android (Capacitor)

Prerequisites:
- OpenJDK 21 (installed)
- Android Studio / Android SDK (`ANDROID_HOME` configured)

One-time project setup:
```bash
npm run cap:android
```

Sync web assets after changes:
```bash
npm run cap:sync
```

Open in Android Studio to run on a phone/emulator or build a signed APK:
```bash
npm run cap:open
```

PDFs are stored directly in `Directory.Data/books/<bookId>.pdf` via `CapacitorFsStorageDriver` (`@capacitor/filesystem`).
