import { describe, expect, it } from 'vitest';
import {
  computeSpineDimensions,
  getBookProgressPercent,
  getContrastTextColor,
} from '../colorUtils';

describe('getContrastTextColor', () => {
  it('picks dark ink for light covers and light ink for dark covers', () => {
    expect(getContrastTextColor('#F5F0E9')).toBe('#231A1D');
    expect(getContrastTextColor('#881337')).toBe('#FAF8F7');
    expect(getContrastTextColor('#231D30')).toBe('#FAF8F7');
  });

  it('handles short hex and falls back cleanly on invalid input', () => {
    expect(getContrastTextColor('#fff')).toBe('#231A1D');
    expect(getContrastTextColor('not-a-color')).toBe('#FAF8F7');
  });
});

describe('computeSpineDimensions', () => {
  it('scales thickness with page count and keeps heights in range', () => {
    const thin = computeSpineDimensions({ id: 'book-a', pageCount: 60 });
    const thick = computeSpineDimensions({ id: 'book-b', pageCount: 800 });
    expect(thick.width).toBeGreaterThan(thin.width);
    expect(thin.height).toBeGreaterThanOrEqual(176);
    expect(thin.height).toBeLessThanOrEqual(204);
  });
});

describe('getBookProgressPercent', () => {
  it('computes accurate percentages for unread, reading, and finished', () => {
    expect(getBookProgressPercent({ shelf: 'unread', currentPage: 1, pageCount: 300 })).toBe(0);
    expect(getBookProgressPercent({ shelf: 'reading', currentPage: 150, pageCount: 300 })).toBe(50);
    expect(getBookProgressPercent({ shelf: 'finished', currentPage: 10, pageCount: 300 })).toBe(100);
  });
});
