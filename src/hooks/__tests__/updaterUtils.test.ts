import { describe, expect, it } from 'vitest';
import {
  RELEASES_LATEST_PAGE_URL,
  buildDebInstallCommand,
  buildDesktopFallbackUrl,
  isAllowedReleaseUrl,
  isNewerVersion,
  parseAndroidReleaseUpdate,
  parseSemver,
} from '../updaterUtils';

describe('parseSemver & isNewerVersion', () => {
  it('parses valid semver strings with or without leading v', () => {
    expect(parseSemver('0.1.3')).toEqual([0, 1, 3]);
    expect(parseSemver('v1.12.4')).toEqual([1, 12, 4]);
    expect(parseSemver(' V2.0.1 ')).toEqual([2, 0, 1]);
  });

  it('rejects invalid or prerelease version strings', () => {
    expect(parseSemver('0.1.3-beta.1')).toBeNull();
    expect(parseSemver('0.1')).toBeNull();
    expect(parseSemver('vv1.0.0')).toBeNull();
    expect(parseSemver('latest')).toBeNull();
  });

  it('compares major, minor, and patch numbers accurately', () => {
    expect(isNewerVersion('0.1.4', '0.1.3')).toBe(true);
    expect(isNewerVersion('0.2.0', '0.1.9')).toBe(true);
    expect(isNewerVersion('1.0.0', '0.99.99')).toBe(true);
    expect(isNewerVersion('0.1.10', '0.1.9')).toBe(true);
    expect(isNewerVersion('0.1.3', '0.1.3')).toBe(false);
    expect(isNewerVersion('0.1.2', '0.1.3')).toBe(false);
    expect(isNewerVersion('0.1.4-rc.1', '0.1.3')).toBe(false);
    expect(isNewerVersion('0.1.4', 'invalid')).toBe(false);
  });
});

describe('isAllowedReleaseUrl', () => {
  it('allows Bookley GitHub release URLs without whitespace or control chars', () => {
    expect(
      isAllowedReleaseUrl(
        'https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_android.apk',
      ),
    ).toBe(true);
    expect(
      isAllowedReleaseUrl('https://github.com/LawObare/Bookley/releases/tag/v0.1.4'),
    ).toBe(true);
  });

  it('rejects foreign origins, javascript URLs, and whitespace/control characters', () => {
    expect(isAllowedReleaseUrl('https://evil.example/Bookley_0.1.4_android.apk')).toBe(false);
    expect(isAllowedReleaseUrl('javascript:alert(1)')).toBe(false);
    expect(
      isAllowedReleaseUrl(
        'https://github.com/LawObare/Bookley/releases/tag/v0.1.4 && whoami',
      ),
    ).toBe(false);
    expect(
      isAllowedReleaseUrl('https://github.com/LawObare/Bookley/releases/tag/v0.1.4\n'),
    ).toBe(false);
    expect(
      isAllowedReleaseUrl('https://github.com/LawObare/Bookley/releases/tag/v0.1.4&calc'),
    ).toBe(false);
    expect(
      isAllowedReleaseUrl('https://github.com/LawObare/Bookley/releases/tag/%COMSPEC%'),
    ).toBe(false);
    expect(isAllowedReleaseUrl(null)).toBe(false);
  });
});

describe('parseAndroidReleaseUpdate', () => {
  it('extracts the signed APK asset download URL for a newer release', () => {
    const result = parseAndroidReleaseUpdate(
      {
        tag_name: 'v0.1.4',
        draft: false,
        prerelease: false,
        html_url: 'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
        assets: [
          {
            name: 'Bookley_0.1.4_amd64.deb',
            browser_download_url:
              'https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_amd64.deb',
          },
          {
            name: 'Bookley_0.1.4_android.apk',
            browser_download_url:
              'https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_android.apk',
          },
        ],
      },
      '0.1.3',
    );
    expect(result).toEqual({
      version: '0.1.4',
      downloadUrl:
        'https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_android.apk',
      releaseUrl: 'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
    });
  });

  it('falls back to html_url when no APK asset is present', () => {
    const result = parseAndroidReleaseUpdate(
      {
        tag_name: 'v0.1.4',
        draft: false,
        prerelease: false,
        html_url: 'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
        assets: [],
      },
      '0.1.3',
    );
    expect(result).toEqual({
      version: '0.1.4',
      downloadUrl: 'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
      releaseUrl: 'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
    });
  });

  it('ignores spoofed asset URLs and falls back safely', () => {
    const result = parseAndroidReleaseUpdate(
      {
        tag_name: 'v0.1.4',
        html_url: 'https://evil.example/fake',
        assets: [
          {
            name: 'Bookley_0.1.4_android.apk',
            browser_download_url: 'https://evil.example/fake.apk',
          },
        ],
      },
      '0.1.3',
    );
    expect(result).toEqual({
      version: '0.1.4',
      downloadUrl: RELEASES_LATEST_PAGE_URL,
      releaseUrl: RELEASES_LATEST_PAGE_URL,
    });
  });

  it('returns null for drafts, prereleases, equal, or older versions', () => {
    expect(
      parseAndroidReleaseUpdate({ tag_name: 'v0.2.0', draft: true }, '0.1.3'),
    ).toBeNull();
    expect(
      parseAndroidReleaseUpdate({ tag_name: 'v0.2.0', prerelease: true }, '0.1.3'),
    ).toBeNull();
    expect(parseAndroidReleaseUpdate({ tag_name: 'v0.1.3' }, '0.1.3')).toBeNull();
    expect(parseAndroidReleaseUpdate({ tag_name: 'v0.1.2' }, '0.1.3')).toBeNull();
    expect(parseAndroidReleaseUpdate(null, '0.1.3')).toBeNull();
  });
});

describe('buildDesktopFallbackUrl & buildDebInstallCommand', () => {
  it('builds direct installer URLs for deb and appimage and tag pages otherwise', () => {
    expect(buildDesktopFallbackUrl('v0.1.4', 'deb')).toBe(
      'https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_amd64.deb',
    );
    expect(buildDesktopFallbackUrl('0.1.4', 'appimage')).toBe(
      'https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_amd64.AppImage',
    );
    expect(buildDesktopFallbackUrl('v0.1.5', 'nsis')).toBe(
      'https://github.com/LawObare/Bookley/releases/download/v0.1.5/Bookley_0.1.5_x64-setup.exe',
    );
    expect(buildDesktopFallbackUrl('0.1.5', 'msi')).toBe(
      'https://github.com/LawObare/Bookley/releases/tag/v0.1.5',
    );
    expect(buildDesktopFallbackUrl('0.1.4', 'flatpak')).toBe(
      'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
    );
    expect(buildDesktopFallbackUrl('0.1.4', 'snap')).toBe(
      'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
    );
    expect(buildDesktopFallbackUrl('0.1.4', 'other')).toBe(
      'https://github.com/LawObare/Bookley/releases/tag/v0.1.4',
    );
    expect(buildDesktopFallbackUrl('invalid', 'deb')).toBe(RELEASES_LATEST_PAGE_URL);
  });

  it('builds a safe apt upgrade command only for valid semver versions', () => {
    expect(buildDebInstallCommand('v0.1.4')).toBe(
      'curl -fLO https://github.com/LawObare/Bookley/releases/download/v0.1.4/Bookley_0.1.4_amd64.deb && sudo apt install ./Bookley_0.1.4_amd64.deb',
    );
    expect(buildDebInstallCommand('0.1.4; rm -rf /')).toBeNull();
  });
});
