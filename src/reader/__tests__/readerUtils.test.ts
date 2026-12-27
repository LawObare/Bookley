import { describe, expect, it, vi } from 'vitest';
import {
  computeOptimalCanvasDpr,
  computePageDisplaySize,
  formatPageRange,
  getDarkPaperFilter,
  getNextPage,
  getPrefetchWindow,
  getPrevPage,
  getVisiblePages,
  isCompactViewport,
  LruCache,
  MAX_BOOKMARK_LABEL_LENGTH,
  normalizeBookmarkLabel,
} from '../readerUtils';

describe('readerUtils', () => {
  it('computes visible pages for single and spread layouts', () => {
    expect(getVisiblePages(1, 10, 'single')).toEqual([1]);
    expect(getVisiblePages(4, 10, 'single')).toEqual([4]);

    // Cover page 1 is solo in spread mode
    expect(getVisiblePages(1, 10, 'spread')).toEqual([1]);
    expect(getVisiblePages(2, 10, 'spread')).toEqual([2, 3]);
    expect(getVisiblePages(3, 10, 'spread')).toEqual([2, 3]);
    expect(getVisiblePages(10, 10, 'spread')).toEqual([10]);
  });

  it('steps next and previous pages cleanly across spreads', () => {
    expect(getNextPage(1, 10, 'spread')).toBe(2);
    expect(getNextPage(2, 10, 'spread')).toBe(4);
    expect(getNextPage(9, 10, 'spread')).toBe(10);
    expect(getNextPage(10, 10, 'spread')).toBe(10);

    expect(getPrevPage(10, 10, 'spread')).toBe(8);
    expect(getPrevPage(4, 10, 'spread')).toBe(2);
    expect(getPrevPage(2, 10, 'spread')).toBe(1);
    expect(getPrevPage(1, 10, 'spread')).toBe(1);

    expect(getNextPage(3, 5, 'single')).toBe(4);
    expect(getPrevPage(3, 5, 'single')).toBe(2);
  });

  it('computes bounded prefetch windows excluding visible pages', () => {
    expect(getPrefetchWindow([4, 5], 10, 2)).toEqual([2, 3, 6, 7]);
    expect(getPrefetchWindow([1], 3, 2)).toEqual([2, 3]);
  });

  it('returns correct dark paper CSS filters', () => {
    expect(getDarkPaperFilter(false, 'smart')).toBeUndefined();
    expect(getDarkPaperFilter(true, 'original')).toBeUndefined();
    expect(getDarkPaperFilter(true, 'sepia')).toContain('sepia(');
    expect(getDarkPaperFilter(true, 'smart')).toContain('invert(');
  });

  it('formats single and spread folio ranges', () => {
    expect(formatPageRange([1], 312)).toBe('1 / 312');
    expect(formatPageRange([42, 43], 312)).toBe('42–43 / 312');
  });

  it('evicts least-recently-used entries in LruCache', () => {
    const onEvict = vi.fn();
    const cache = new LruCache<number, string>(2, onEvict);
    cache.set(1, 'one');
    cache.set(2, 'two');
    // Touch key 1 so key 2 becomes LRU
    expect(cache.get(1)).toBe('one');
    cache.set(3, 'three');
    expect(cache.size).toBe(2);
    expect(cache.get(2)).toBeUndefined();
    expect(cache.get(1)).toBe('one');
    expect(cache.get(3)).toBe('three');
    expect(onEvict).toHaveBeenCalledWith(2, 'two');
  });

  it('detects compact phone viewports in both portrait and landscape', () => {
    expect(isCompactViewport(375, 812)).toBe(true);
    expect(isCompactViewport(844, 390)).toBe(true);
    expect(isCompactViewport(1024, 768)).toBe(false);
    expect(isCompactViewport(1440, 900)).toBe(false);
  });

  it('caps PDF canvas DPR cleanly on compact and zoomed screens', () => {
    expect(computeOptimalCanvasDpr(3, 1, true)).toBe(2);
    expect(computeOptimalCanvasDpr(3, 2, true)).toBe(1.5);
    expect(computeOptimalCanvasDpr(1, 1, true)).toBe(1);
    expect(computeOptimalCanvasDpr(3, 1, false)).toBe(2.5);
    expect(computeOptimalCanvasDpr(3, 2, false)).toBe(2);
  });

  it('computes synchronous frame-1 page display sizes from fallbackRatio and exact baseSize', () => {
    // Uses fallbackRatio before async PDF page metadata loads and scales cleanly with zoom
    const fit1 = computePageDisplaySize(null, 0.75, 360, 640, 1, false);
    const fitZoom = computePageDisplaySize(null, 0.75, 360, 640, 1.75, false);
    expect(fit1).toEqual({ width: 360, height: 480 });
    expect(fitZoom).toEqual({ width: 630, height: 840 });

    // Exact baseSize takes precedence over fallbackRatio once resolved
    expect(computePageDisplaySize({ width: 600, height: 900 }, 0.75, 360, 640, 1, false)).toEqual({
      width: 360,
      height: 540,
    });

    // Returns null when fillContainer lacks baseSize or viewport is too small
    expect(computePageDisplaySize(null, 0.75, 360, 640, 1, true)).toBeNull();
    expect(computePageDisplaySize(null, 0.75, 8, 640, 1.5, false)).toBeNull();
    expect(computePageDisplaySize(null, undefined, 360, 640, 1.5, false)).toBeNull();
  });

  it('normalizes bookmark labels with whitespace cleanup, bounds, and page fallback', () => {
    expect(normalizeBookmarkLabel('  Key   theorem  ', 12)).toBe('Key theorem');
    expect(normalizeBookmarkLabel('', 12)).toBe('Page 12');
    expect(normalizeBookmarkLabel('   \t\n  ', 7)).toBe('Page 7');

    const overlong = `  ${'a'.repeat(MAX_BOOKMARK_LABEL_LENGTH - 1)}   extra words  `;
    const clamped = normalizeBookmarkLabel(overlong, 4);
    expect(clamped.length).toBeLessThanOrEqual(MAX_BOOKMARK_LABEL_LENGTH);
    expect(clamped.endsWith(' ')).toBe(false);
    expect(clamped).toBe('a'.repeat(MAX_BOOKMARK_LABEL_LENGTH - 1));

    expect(normalizeBookmarkLabel('   ', 0)).toBe('Page 1');
    expect(normalizeBookmarkLabel('   ', -5)).toBe('Page 1');
    expect(normalizeBookmarkLabel('', Number.NaN)).toBe('Page 1');
  });
});
