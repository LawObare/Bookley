import type { BookRecord } from '@/db/schema';

/**
 * Returns high-contrast light or dark ink for any sampled spine/cover hex color.
 */
export function getContrastTextColor(hex: string): '#FAF8F7' | '#231A1D' {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return '#FAF8F7';
  }
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? '#231A1D' : '#FAF8F7';
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Computes standing spine width (proportional to page count) and subtle deterministic
 * height variation so the bookshelf feels organic and tactile.
 */
export function computeSpineDimensions(book: Pick<BookRecord, 'id' | 'pageCount'>): {
  width: number;
  height: number;
} {
  const pages = Math.max(1, book.pageCount || 100);
  // Maps ~50 pages -> ~34px, ~300 pages -> ~44px, ~800+ pages -> ~60px
  const normalized = Math.min(1, Math.log10(pages) / Math.log10(900));
  const width = Math.round(32 + normalized * 28);
  const height = 176 + (hashString(book.id) % 29); // 176..204px
  return { width, height };
}

export function getBookProgressPercent(book: Pick<BookRecord, 'shelf' | 'currentPage' | 'pageCount'>): number {
  if (book.shelf === 'finished') return 100;
  if (!book.pageCount || book.pageCount <= 0) return 0;
  if (book.shelf === 'unread' && book.currentPage <= 1) return 0;
  return Math.max(0, Math.min(100, Math.round((book.currentPage / book.pageCount) * 100)));
}
