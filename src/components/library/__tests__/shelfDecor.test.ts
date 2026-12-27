import { describe, expect, it } from 'vitest';
import {
  clampDecorX,
  DECOR_X_MAX,
  DECOR_X_MIN,
  DEFAULT_DECOR_X_SPREAD,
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
});
