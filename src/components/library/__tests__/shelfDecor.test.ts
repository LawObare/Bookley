import { describe, expect, it } from 'vitest';
import {
  clampDecorX,
  DECOR_X_MAX,
  DECOR_X_MIN,
  DEFAULT_DECOR_X_SPREAD,
  partitionShelfBooksIntoTiers,
  pickDefaultDecorX,
  resolveFreeDecorX,
} from '../ShelfDecor';

describe('ShelfDecor placement helpers', () => {
  it('clamps horizontal positions into safe interior bounds', () => {
    expect(clampDecorX(-0.5)).toBe(DECOR_X_MIN);
    expect(clampDecorX(1.25)).toBe(DECOR_X_MAX);
    expect(clampDecorX(0.423456)).toBe(0.4235);
    expect(clampDecorX(Number.NaN)).toBe(DEFAULT_DECOR_X_SPREAD[0]);
    expect(clampDecorX(Number.POSITIVE_INFINITY)).toBe(DEFAULT_DECOR_X_SPREAD[0]);
  });

  it('resolves saved x positions and spreads legacy entries without x', () => {
    expect(resolveFreeDecorX({ x: 0.35 }, 0)).toBe(0.35);
    expect(resolveFreeDecorX({ x: 2 }, 0)).toBe(DECOR_X_MAX);
    expect(resolveFreeDecorX({}, 0)).toBe(DEFAULT_DECOR_X_SPREAD[0]);
    expect(resolveFreeDecorX({}, 2)).toBe(DEFAULT_DECOR_X_SPREAD[2]);
    expect(resolveFreeDecorX({}, 7)).toBe(DEFAULT_DECOR_X_SPREAD[2]);
  });

  it('picks non-overlapping default positions for up to 5 props', () => {
    const placed: Array<{ x: number }> = [];
    for (let i = 0; i < 5; i += 1) {
      const next = pickDefaultDecorX(placed);
      for (const prev of placed) {
        expect(Math.abs(prev.x - next)).toBeGreaterThanOrEqual(0.1);
      }
      placed.push({ x: next });
    }
    expect(pickDefaultDecorX(placed)).toBe(0.5);
  });

  it('packs mobile shelves by real worst-case open width and reserves prop clearance', () => {
    const makeBooks = (count: number, pageCount = 600) =>
      Array.from({ length: count }, (_, i) => ({ id: `book-${i + 1}`, pageCount }));

    // 4 thick books + 1 plant on a 328px mobile shelf wraps Book 4 onto tier 2 with the plant
    const fourTiers = partitionShelfBooksIntoTiers(makeBooks(4), {
      shelfWidth: 328,
      freeDecorCount: 1,
    });
    expect(fourTiers).toHaveLength(2);
    expect(fourTiers[0].books).toHaveLength(3);
    expect(fourTiers[1].startIdx).toBe(3);
    expect(fourTiers[1].books).toHaveLength(1);

    // 3 thick books + 1 plant wraps Book 3 onto tier 2 so turning it open never hits the plant
    const threeTiers = partitionShelfBooksIntoTiers(makeBooks(3), {
      shelfWidth: 328,
      freeDecorCount: 1,
    });
    expect(threeTiers).toHaveLength(2);
    expect(threeTiers[0].books).toHaveLength(2);
    expect(threeTiers[1].books).toHaveLength(1);

    // 2 thick books + 1 plant stays cleanly on 1 tier
    const twoTiers = partitionShelfBooksIntoTiers(makeBooks(2), {
      shelfWidth: 328,
      freeDecorCount: 1,
    });
    expect(twoTiers).toHaveLength(1);
    expect(twoTiers[0].books).toHaveLength(2);

    // Desktop shelf keeps 10 medium books on a single tier
    const desktopTiers = partitionShelfBooksIntoTiers(makeBooks(10, 300), {
      shelfWidth: 1040,
      freeDecorCount: 1,
    });
    expect(desktopTiers).toHaveLength(1);
    expect(desktopTiers[0].books).toHaveLength(10);
  });
});
