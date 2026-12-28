import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const androidDir = path.join(rootDir, 'android');
const gradlePath = path.join(androidDir, 'app', 'build.gradle');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const iconsSrcDir = path.join(rootDir, 'src-tauri', 'icons', 'android');
const resDestDir = path.join(androidDir, 'app', 'src', 'main', 'res');

if (!fs.existsSync(androidDir)) {
  console.error('Missing android/ directory. Run `npx cap add android` first.');
  process.exit(1);
}

// 1. Resolve versionName & monotonically increasing versionCode
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const rawVersion = (process.env.BOOKLEY_VERSION || pkg.version || '0.1.0').replace(/^v/, '').trim();
const match = rawVersion.match(/^(\d+)\.(\d+)\.(\d+)/);
if (!match) {
  console.error(`Invalid semver version: "${rawVersion}"`);
  process.exit(1);
}
const [, major, minor, patch] = match.map(Number);
const versionCode = Math.max(1, major * 10000 + minor * 100 + patch);

// 2. Copy Bookley adaptive Android launcher icons (fail loudly if missing)
if (!fs.existsSync(iconsSrcDir)) {
  console.error(`Missing Bookley Android launcher icons at ${iconsSrcDir}.`);
  process.exit(1);
}
fs.cpSync(iconsSrcDir, resDestDir, { recursive: true, force: true });
const adaptiveIconSrc = path.join(iconsSrcDir, 'mipmap-anydpi-v26', 'ic_launcher.xml');
const adaptiveRoundDest = path.join(resDestDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml');
if (fs.existsSync(adaptiveIconSrc)) {
  fs.mkdirSync(path.dirname(adaptiveRoundDest), { recursive: true });
  fs.copyFileSync(adaptiveIconSrc, adaptiveRoundDest);
}
console.log('Copied Bookley adaptive icons into android/app/src/main/res/.');

// 3. Inject "Open with Bookley" PDF intent filter idempotently
let manifest = fs.readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android:mimeType="application/pdf"')) {
  const intentFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" android:mimeType="application/pdf" />
                <data android:scheme="file" android:mimeType="application/pdf" />
            </intent-filter>`;
  const launcherClose = '</intent-filter>';
  const idx = manifest.indexOf(launcherClose);
  if (idx === -1) {
    console.error('Could not locate MAIN/LAUNCHER intent-filter in AndroidManifest.xml');
    process.exit(1);
  }
  const insertPos = idx + launcherClose.length;
  manifest = `${manifest.slice(0, insertPos)}\n${intentFilter}${manifest.slice(insertPos)}`;
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Added application/pdf VIEW intent filter to AndroidManifest.xml.');
} else {
  console.log('PDF intent filter already present in AndroidManifest.xml.');
}

// 4. Update versionCode, versionName, and env-var-driven release signingConfig
let gradle = fs.readFileSync(gradlePath, 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${rawVersion}"`);

if (!gradle.includes('signingConfigs {')) {
  const signingBlock = `    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {`;
  if (!gradle.includes('    buildTypes {')) {
    console.error('Could not locate buildTypes block in android/app/build.gradle');
    process.exit(1);
  }
  gradle = gradle.replace('    buildTypes {', signingBlock);
}

if (!gradle.includes('signingConfig signingConfigs.release')) {
  const buildTypesIdx = gradle.indexOf('buildTypes {');
  if (buildTypesIdx === -1) {
    console.error('Could not locate buildTypes block in android/app/build.gradle');
    process.exit(1);
  }
  const beforeBuildTypes = gradle.slice(0, buildTypesIdx);
  const fromBuildTypes = gradle.slice(buildTypesIdx);
  const releaseBlock = /release\s*\{/;
  if (!releaseBlock.test(fromBuildTypes)) {
    console.error('Could not locate release buildType in android/app/build.gradle');
    process.exit(1);
  }
  gradle =
    beforeBuildTypes +
    fromBuildTypes.replace(
      releaseBlock,
      `release {\n            if (System.getenv("ANDROID_KEYSTORE_PATH")) {\n                signingConfig signingConfigs.release\n            }`,
    );
}

fs.writeFileSync(gradlePath, gradle, 'utf8');
console.log(`Configured android/app/build.gradle (versionName=${rawVersion}, versionCode=${versionCode}).`);
