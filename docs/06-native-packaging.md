# 06 — Native Packaging (Ubuntu Desktop & Android)

Bookley ships offline-first with **zero hosting required**. All fonts, icons, illustrations, bookshelf props, and PDF.js workers are bundled locally inside `dist/`.

---

## Ubuntu / Linux Desktop (Tauri v2)

### Prerequisites
- Rust & Cargo (`rustc` + `cargo`)
- `webkit2gtk-4.1`, `gtk+-3.0`, `pkg-config`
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
- `src-tauri/target/release/bundle/appimage/Bookley_0.1.0_amd64.AppImage`
- `src-tauri/target/release/bundle/deb/Bookley_0.1.0_amd64.deb`

To run the AppImage:
```bash
chmod +x Bookley_0.1.0_amd64.AppImage && ./Bookley_0.1.0_amd64.AppImage
```

To install the `.deb`:
```bash
sudo dpkg -i Bookley_0.1.0_amd64.deb
```

PDFs are stored directly in `AppData/books/<bookId>.pdf` via `TauriFsStorageDriver` (`@tauri-apps/plugin-fs`).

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

Output:
- `android/app/build/outputs/apk/debug/app-debug.apk` (debug-signed for local testing / sideloading; install with `adb install -r app-debug.apk` or copy to the phone and tap to install).

For Play Store or public distribution, create a release keystore and build a signed release bundle/APK (`./gradlew assembleRelease` or `./gradlew bundleRelease`) inside Android Studio (`npm run cap:open`).

### Android Storage & Plugins
- PDFs are written in `1.5 MiB` chunks to `Directory.Data/books/<bookId>.pdf` via `CapacitorFsStorageDriver` (`@capacitor/filesystem`) and streamed via `Capacitor.convertFileSrc(uri)` to avoid large Base64 bridge allocations.
- Exports use `@capacitor/share` with automatic fallback to `Documents/Bookley/`.
- Hardware/gesture Back navigation and `"Open with Bookley"` intents use `@capacitor/app`.
- Theme-synced status bar styling uses `@capacitor/status-bar`.
