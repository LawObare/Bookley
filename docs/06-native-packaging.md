# 06 — Native Packaging (Linux, Windows & Android)

Bookley ships offline-first with **zero hosting required**. All fonts, icons, illustrations, bookshelf props, and PDF.js workers are bundled locally inside `dist/`.

---

## Ubuntu / Linux Desktop (Tauri v2)

### Prerequisites
- Rust & Cargo (`rustc` + `cargo`)
- Ubuntu 24.04 / Debian build dependencies:
  ```bash
  sudo apt-get install -y \
    build-essential \
    pkg-config \
    libwebkit2gtk-4.1-dev \
    libayatana-appindicator3-dev \
    librsvg2-dev \
    libssl-dev \
    patchelf
  ```
- Node.js `22+`

### Development
```bash
npm run tauri:dev
```

### Build `.AppImage` and `.deb` Installables
On Ubuntu 24.04+, pass `NO_STRIP=true` so `linuxdeploy` does not fail while stripping `.relr.dyn` ELF sections:

```bash
NO_STRIP=true npm run tauri:build
```

If FUSE is unavailable in your environment, add `APPIMAGE_EXTRACT_AND_RUN=1`:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 NO_STRIP=true npm run tauri:build
```

Generated bundles (with `LICENSE` embedded via `bundle.licenseFile`):
- `src-tauri/target/release/bundle/appimage/Bookley_0.1.1_amd64.AppImage`
- `src-tauri/target/release/bundle/deb/Bookley_0.1.1_amd64.deb`

To run the AppImage:
```bash
chmod +x Bookley_0.1.1_amd64.AppImage && ./Bookley_0.1.1_amd64.AppImage
```

To install the `.deb`:
```bash
sudo apt install ./Bookley_0.1.1_amd64.deb
```

PDFs are stored directly in `AppData/books/<bookId>.pdf` via `TauriFsStorageDriver` (`@tauri-apps/plugin-fs`).

### In-App Auto-Updater (Tauri v2)
Desktop builds embed `@tauri-apps/plugin-updater` and `@tauri-apps/plugin-process` pointing at:
`https://github.com/LawObare/Bookley/releases/latest/download/latest.json`

- Signing keypair is stored locally outside the repo at `~/.config/bookley/tauri-updater.key` (private, `chmod 600`) and `~/.config/bookley/tauri-updater.env`, with the public key embedded in `src-tauri/tauri.conf.json`. Back up the private key and password offline.
- GitHub Actions uses `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets to emit `.AppImage.sig`, `.deb.sig`, and `_x64-setup.exe.sig` and assemble a unified `latest.json` in the `release` job on every tagged release.
- `latest.json` populates `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64` (kept for backwards compatibility with `v0.1.1`–`v0.1.3` AppImage clients), `windows-x86_64-nsis`, and `windows-x86_64`.
- Desktop builds check silently on launch (AppImage, `.deb`, NSIS, and MSI support signed **Update & Restart**, with Flatpak/Snap only checking manually via the footer), and Capacitor Android performs a read-only GitHub Releases API check (`https://api.github.com/repos/LawObare/Bookley/releases/latest`) with a **Download APK** banner. Both expose **Check for updates** in the Library footer.

---

## Windows Desktop (Tauri v2)

Tauri v2 merges [`src-tauri/tauri.windows.conf.json`](../src-tauri/tauri.windows.conf.json) automatically on Windows to build an NSIS installer (`targets: ["nsis"]`) without modifying the Linux targets in `src-tauri/tauri.conf.json`.

### Prerequisites (Local Windows Build)
- Node.js `24+`
- Rust & Cargo (MSVC toolchain) and Visual Studio Build Tools (C++ workload)
- WebView2 (pre-installed on Windows 10/11)

### Build NSIS Installer
```powershell
npm run tauri:build -- --bundles nsis
```

Output: `src-tauri/target/release/bundle/nsis/Bookley_<version>_x64-setup.exe` (and `.sig` when Tauri updater signing environment variables are set).

- PDFs are stored locally under `%APPDATA%/app.bookley.reader/books/<bookId>.pdf` via `TauriFsStorageDriver`.
- Unsigned Windows installers trigger a one-time Microsoft Defender SmartScreen prompt on first launch (**More info -> Run anyway**).
- Signed in-app updates read `windows-x86_64-nsis` / `windows-x86_64` from `latest.json`.

### Flatpak / Flathub
Packaging assets live under `packaging/flatpak/`:
- `app.bookley.reader.yml` (Flatpak manifest targeting `org.gnome.Platform` 48)
- `app.bookley.reader.desktop`
- `app.bookley.reader.metainfo.xml`

Validate metadata locally:
```bash
appstreamcli validate --pedantic packaging/flatpak/app.bookley.reader.metainfo.xml
```

Build a local `.flatpak` bundle (after building `src-tauri/target/release/bookley` and installing `flatpak-builder` + GNOME 48 SDK):
```bash
flatpak-builder --force-clean --repo=flatpak-repo flatpak-build packaging/flatpak/app.bookley.reader.yml
flatpak build-bundle flatpak-repo Bookley_0.1.1_x86_64.flatpak app.bookley.reader
```

### Snap / Ubuntu App Center
`snap/snapcraft.yaml` targets `base: core24` with the `gnome` extension and strict confinement. Register the `bookley` name on [snapcraft.io](https://snapcraft.io), connect the GitHub repository for automated store builds, or build locally with:
```bash
snapcraft
```

---

## Android (Capacitor 9)

### Prerequisites
- **Node.js `24+`** (required by `@capacitor/cli` v9)
- **JDK 21** (full JDK with `javac`, e.g., Temurin 21)
- **Android SDK** with `platform-tools`, `platforms/android-37.0`, and `build-tools/37.0.0` (`ANDROID_HOME` configured)

### One-Time Project Setup
```bash
npm run cap:android
```

Apply Bookley's pre-generated adaptive launcher icons:
```bash
cp -r src-tauri/icons/android/* android/app/src/main/res/
```

Add the PDF `"Open with Bookley"` intent filter inside the main `<activity>` in `android/app/src/main/AndroidManifest.xml`:
```xml
<intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="content" android:mimeType="application/pdf" />
    <data android:scheme="file" android:mimeType="application/pdf" />
</intent-filter>
```

### Sync Web Assets & Build APK
```bash
npm run cap:sync
cd android && ./gradlew assembleDebug --no-daemon
```

- Output: `android/app/build/outputs/apk/debug/app-debug.apk` (debug-signed for local testing / sideloading; install with `adb install -r app-debug.apk` or copy to the phone and tap to install).

### Signed Release APK (Seamless In-Place Upgrades)
Use [scripts/prepare-android.mjs](../scripts/prepare-android.mjs) to apply Bookley's adaptive icons, PDF intent filter, `versionCode`/`versionName`, and env-var-driven `signingConfigs.release` block idempotently:

```bash
node scripts/prepare-android.mjs
(set -a && source "$HOME/.config/bookley/keystore.env" && set +a && cd android && ./gradlew assembleRelease --no-daemon)
```

Output: `android/app/build/outputs/apk/release/app-release.apk` (R8-minified and signed with the persistent release key at `~/.config/bookley/bookley-release.keystore`). Never commit `.keystore` or `keystore.env` files — keep an offline backup so future versions can upgrade in place without uninstalling.

### Versioned GitHub Releases
Publishing a tagged release (`v0.2.0`, `v0.2.1`, etc.) triggers [.github/workflows/release.yml](../.github/workflows/release.yml), which builds Linux `.AppImage`/`.deb` (plus `.AppImage.sig` and `.deb.sig`), Windows NSIS `.exe` (plus `.exe.sig`), and signed Android `.apk`, assembles the unified `latest.json`, computes `SHA256SUMS.txt`, and publishes them on GitHub Releases:

1. Create a release branch from `main`, bump `version` in `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/tauri.conf.json`, `snap/snapcraft.yaml`, and `packaging/flatpak/app.bookley.reader.metainfo.xml`, and add notes to `CHANGELOG.md` (`LicensesModal.tsx` and the updater read `__APP_VERSION__` from `package.json` automatically).
2. Open a pull request against `main`, get it approved, and squash-merge it (because `main` is protected by the `Protect main branch` ruleset).
3. Pull the merged `main`, then create and push the annotated release tag:
   ```bash
   git checkout main && git pull --ff-only origin main
   git tag -a v0.2.0 -m "Bookley v0.2.0" && git push origin v0.2.0
   ```

### Android Storage & Plugins
- PDFs are written in `1.5 MiB` chunks to `Directory.Data/books/<bookId>.pdf` via `CapacitorFsStorageDriver` (`@capacitor/filesystem`) and streamed via `Capacitor.convertFileSrc(uri)` to avoid large Base64 bridge allocations.
- Exports use `@capacitor/share` with automatic fallback to `Documents/Bookley/`.
- Hardware/gesture Back navigation and `"Open with Bookley"` intents use `@capacitor/app`.
- Theme-synced status bar styling uses `@capacitor/status-bar`.
