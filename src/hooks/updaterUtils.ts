export const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/LawObare/Bookley/releases/latest';
export const RELEASES_URL_PREFIX = 'https://github.com/LawObare/Bookley/releases/';
export const RELEASES_LATEST_PAGE_URL =
  'https://github.com/LawObare/Bookley/releases/latest';

export type DesktopInstallKind =
  | 'appimage'
  | 'deb'
  | 'nsis'
  | 'msi'
  | 'flatpak'
  | 'snap'
  | 'other';
export type UpdaterMode = 'tauri' | 'android' | 'none';

export interface AndroidReleaseUpdate {
  version: string;
  downloadUrl: string;
  releaseUrl: string;
}

export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^[vV]/, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isNewerVersion(remote: string, current: string): boolean {
  const r = parseSemver(remote);
  const c = parseSemver(current);
  if (!r || !c) return false;
  for (let i = 0; i < 3; i += 1) {
    if (r[i] !== c[i]) return r[i] > c[i];
  }
  return false;
}

export function isAllowedReleaseUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    url.startsWith(RELEASES_URL_PREFIX) &&
    /^https:\/\/github\.com\/LawObare\/Bookley\/releases\/[A-Za-z0-9:/._~-]+$/.test(url)
  );
}

export function parseAndroidReleaseUpdate(
  payload: unknown,
  currentVersion: string,
): AndroidReleaseUpdate | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  if (record.draft === true || record.prerelease === true) return null;
  if (typeof record.tag_name !== 'string') return null;

  const version = record.tag_name.trim().replace(/^v/i, '');
  if (!isNewerVersion(version, currentVersion)) return null;

  const releaseUrl = isAllowedReleaseUrl(record.html_url)
    ? record.html_url
    : RELEASES_LATEST_PAGE_URL;

  let downloadUrl = releaseUrl;
  if (Array.isArray(record.assets)) {
    for (const asset of record.assets) {
      if (!asset || typeof asset !== 'object') continue;
      const item = asset as Record<string, unknown>;
      if (
        typeof item.name === 'string' &&
        item.name.toLowerCase().endsWith('.apk') &&
        isAllowedReleaseUrl(item.browser_download_url)
      ) {
        downloadUrl = item.browser_download_url;
        break;
      }
    }
  }

  return { version, downloadUrl, releaseUrl };
}

export function buildDesktopFallbackUrl(
  version: string,
  installKind: DesktopInstallKind,
): string {
  const parsed = parseSemver(version);
  if (!parsed) return RELEASES_LATEST_PAGE_URL;
  const clean = parsed.join('.');
  if (installKind === 'deb') {
    return `${RELEASES_URL_PREFIX}download/v${clean}/Bookley_${clean}_amd64.deb`;
  }
  if (installKind === 'appimage') {
    return `${RELEASES_URL_PREFIX}download/v${clean}/Bookley_${clean}_amd64.AppImage`;
  }
  if (installKind === 'nsis') {
    return `${RELEASES_URL_PREFIX}download/v${clean}/Bookley_${clean}_x64-setup.exe`;
  }
  return `${RELEASES_URL_PREFIX}tag/v${clean}`;
}

export function buildDebInstallCommand(version: string): string | null {
  const parsed = parseSemver(version);
  if (!parsed) return null;
  const clean = parsed.join('.');
  return `curl -fLO ${RELEASES_URL_PREFIX}download/v${clean}/Bookley_${clean}_amd64.deb && sudo apt install ./Bookley_${clean}_amd64.deb`;
}
