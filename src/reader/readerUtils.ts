import type { DarkPaperMode, PageLayoutMode } from '@/db/schema';

export function clampPage(page: number, pageCount: number): number {
  if (pageCount <= 0) return 1;
  return Math.max(1, Math.min(Math.round(page), pageCount));
}

/**
 * Returns the 1-indexed pages currently visible.
 * - `single`: always `[p]`
 * - `spread`: page 1 (cover) solo `[1]`, then pairs `[2,3]`, `[4,5]`, ..., last page solo if even.
 */
export function getVisiblePages(
  currentPage: number,
  pageCount: number,
  layout: PageLayoutMode,
): number[] {
  if (pageCount <= 0) return [1];
  const p = clampPage(currentPage, pageCount);
  if (layout === 'single' || pageCount === 1 || p === 1) {
    return [p];
  }
  const left = p % 2 === 0 ? p : p - 1;
  const right = left + 1;
  return right <= pageCount ? [left, right] : [left];
}

export function getNextPage(
  currentPage: number,
  pageCount: number,
  layout: PageLayoutMode,
): number {
  if (pageCount <= 1) return 1;
  const visible = getVisiblePages(currentPage, pageCount, layout);
  const lastVisible = visible[visible.length - 1];
  return Math.min(pageCount, lastVisible + 1);
}

export function getPrevPage(
  currentPage: number,
  pageCount: number,
  layout: PageLayoutMode,
): number {
  if (pageCount <= 1) return 1;
  const visible = getVisiblePages(currentPage, pageCount, layout);
  const firstVisible = visible[0];
  if (firstVisible <= 1) return 1;
  if (layout === 'single') return firstVisible - 1;
  const prevTarget = firstVisible - 1;
  return getVisiblePages(prevTarget, pageCount, 'spread')[0];
}

/**
 * Returns a deduplicated list of neighbor pages around the active spread/page for LRU pre-rendering.
 */
export function getPrefetchWindow(
  visiblePages: number[],
  pageCount: number,
  radius = 2,
): number[] {
  if (pageCount <= 0 || visiblePages.length === 0) return [];
  const min = Math.max(1, Math.min(...visiblePages) - radius);
  const max = Math.min(pageCount, Math.max(...visiblePages) + radius);
  const result: number[] = [];
  for (let p = min; p <= max; p += 1) {
    if (!visiblePages.includes(p)) {
      result.push(p);
    }
  }
  return result;
}

export function getDarkPaperFilter(isDark: boolean, mode: DarkPaperMode): string | undefined {
  if (!isDark || mode === 'original') return undefined;
  if (mode === 'sepia') {
    return 'sepia(0.28) brightness(0.92) contrast(0.96)';
  }
  return 'invert(0.88) hue-rotate(180deg) brightness(0.96) contrast(0.94)';
}

export function formatPageRange(visiblePages: number[], pageCount: number): string {
  if (visiblePages.length === 0) return `0 / ${pageCount}`;
  if (visiblePages.length === 1) return `${visiblePages[0]} / ${pageCount}`;
  return `${visiblePages[0]}–${visiblePages[visiblePages.length - 1]} / ${pageCount}`;
}

export const MAX_BOOKMARK_LABEL_LENGTH = 80;

/**
 * Normalizes a user-provided bookmark name, collapsing excess whitespace, bounding length,
 * and falling back to `"Page N"` when blank.
 */
export function normalizeBookmarkLabel(raw: string, pageNumber: number): string {
  const safePage = Math.max(1, Math.round(Number.isFinite(pageNumber) ? pageNumber : 1));
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return `Page ${safePage}`;
  return cleaned.slice(0, MAX_BOOKMARK_LABEL_LENGTH).trimEnd() || `Page ${safePage}`;
}

/**
 * Returns true on phones in portrait OR landscape so rotating a phone keeps single-page layout
 * instead of collapsing into a tiny desktop two-page spread.
 */
export function isCompactViewport(width: number, height: number): boolean {
  return width < 768 || (height < 520 && width < 1024);
}

/** Caps offscreen PDF canvas resolution on compact/high-DPR mobile screens to prevent OOM. */
export function computeOptimalCanvasDpr(
  devicePixelRatio: number,
  zoom: number,
  isCompact: boolean,
): number {
  const dpr = Math.max(1, devicePixelRatio || 1);
  if (isCompact) {
    return zoom > 1.5 ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
  }
  return zoom > 1.75 ? Math.min(dpr, 2) : Math.min(dpr, 2.5);
}

/**
 * Computes synchronous CSS display dimensions for a PDF page before async `doc.getPage()` resolves,
 * using `fallbackRatio` so frame-1 zoomed mounting never collapses to 0x0 and clamps scroll to (0, 0).
 */
export function computePageDisplaySize(
  baseSize: { width: number; height: number } | null,
  fallbackRatio: number | undefined,
  targetW: number,
  targetH: number,
  zoom: number,
  fillContainer: boolean,
): { width: number; height: number } | null {
  if (targetW < 10 || targetH < 10) return null;
  const effectiveBase =
    baseSize ??
    (!fillContainer && fallbackRatio && Number.isFinite(fallbackRatio) && fallbackRatio > 0
      ? { width: fallbackRatio * 1000, height: 1000 }
      : null);
  if (!effectiveBase || effectiveBase.width <= 0 || effectiveBase.height <= 0) return null;
  const fitScale = Math.min(targetW / effectiveBase.width, targetH / effectiveBase.height);
  const cssScale = Math.max(0.25, fitScale * (fillContainer ? 1 : zoom));
  return {
    width: Math.floor(effectiveBase.width * cssScale),
    height: Math.floor(effectiveBase.height * cssScale),
  };
}

export class LruCache<K, V> {
  private readonly map = new Map<K, V>();
  private readonly maxSize: number;
  private readonly onEvict?: (key: K, value: V) => void;

  constructor(maxSize: number, onEvict?: (key: K, value: V) => void) {
    this.maxSize = Math.max(1, maxSize);
    this.onEvict = onEvict;
  }

  get size(): number {
    return this.map.size;
  }

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, value);
    while (this.map.size > this.maxSize) {
      const oldestKey = this.map.keys().next().value as K;
      const oldestValue = this.map.get(oldestKey) as V;
      this.map.delete(oldestKey);
      this.onEvict?.(oldestKey, oldestValue);
    }
  }

  delete(key: K): boolean {
    const value = this.map.get(key);
    const existed = this.map.delete(key);
    if (existed && value !== undefined) {
      this.onEvict?.(key, value);
    }
    return existed;
  }

  clear(): void {
    if (this.onEvict) {
      for (const [key, value] of this.map.entries()) {
        this.onEvict(key, value);
      }
    }
    this.map.clear();
  }
}
