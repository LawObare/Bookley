import { describe, expect, it } from 'vitest';
import {
  computeSnapshotDimensions,
  getPaperBackdropColor,
  makePageBitmapKey,
} from '../pageBitmapCache';

describe('pageBitmapCache', () => {
  it('returns matching opaque paper backdrops for all theme and dark-paper modes', () => {
    expect(getPaperBackdropColor(false, 'original')).toBe('#FFFFFF');
    expect(getPaperBackdropColor(false, 'sepia')).toBe('#FFFFFF');
    expect(getPaperBackdropColor(false, 'smart')).toBe('#FFFFFF');
    expect(getPaperBackdropColor(true, 'original')).toBe('#FFFFFF');
    expect(getPaperBackdropColor(true, 'sepia')).toBe('#E6DDCC');
    expect(getPaperBackdropColor(true, 'smart')).toBe('#1E1D1D');
  });

  it('caps snapshot bitmap dimensions while preserving aspect ratio', () => {
    expect(computeSnapshotDimensions(800, 1000, 1100)).toEqual({ width: 800, height: 1000 });
    expect(computeSnapshotDimensions(1650, 2200, 1100)).toEqual({ width: 825, height: 1100 });
    expect(computeSnapshotDimensions(2200, 1100, 1100)).toEqual({ width: 1100, height: 550 });
    expect(computeSnapshotDimensions(0, 0, 1100)).toEqual({ width: 1, height: 1 });
  });

  it('formats stable book/page cache keys', () => {
    expect(makePageBitmapKey('book-abc', 12)).toBe('book-abc:12');
  });
});
