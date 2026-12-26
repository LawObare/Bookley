import { describe, expect, it } from 'vitest';
import {
  buildHandCirclePath,
  buildHandHighlightPath,
  buildHandStrikePath,
  buildHandUnderlinePath,
  buildInkSvgPath,
  deterministicNoteTilt,
  FOUNTAIN_INKS,
  getHighlightOpacity,
  getSvgPathFromStroke,
  HIGHLIGHTER_TINTS,
  mergeNearbyLineRects,
  normalizeDomRects,
} from '../annotationUtils';

describe('annotationUtils', () => {
  it('computes deterministic subtle note tilt within [-1.2, 1.2]', () => {
    const a1 = deterministicNoteTilt('note-alpha');
    const a2 = deterministicNoteTilt('note-alpha');
    const b = deterministicNoteTilt('note-beta');
    expect(a1).toBe(a2);
    expect(a1).toBeGreaterThanOrEqual(-1.2);
    expect(a1).toBeLessThanOrEqual(1.2);
    expect(b).toBeGreaterThanOrEqual(-1.2);
    expect(b).toBeLessThanOrEqual(1.2);
  });

  it('generates SVG paths for strokes and hand-drawn markups', () => {
    expect(getSvgPathFromStroke([])).toBe('');
    const strokePath = getSvgPathFromStroke([
      [10, 10],
      [20, 15],
      [30, 12],
    ]);
    expect(strokePath.startsWith('M ')).toBe(true);
    expect(strokePath.endsWith('Z')).toBe(true);

    const ink = buildInkSvgPath(
      [
        { x: 0.1, y: 0.2 },
        { x: 0.2, y: 0.25 },
        { x: 0.3, y: 0.22 },
      ],
      4,
      400,
      600,
    );
    expect(ink.length).toBeGreaterThan(10);

    const rect = { x: 0.1, y: 0.3, width: 0.4, height: 0.04 };
    expect(buildHandHighlightPath(rect, 'seed')).toContain('Z');
    expect(buildHandStrikePath(rect, 'seed')).toContain('C ');
    expect(buildHandUnderlinePath(rect, 'seed')).toContain('T ');
    expect(buildHandCirclePath(rect, 'seed')).toContain('C ');
  });

  it('normalizes DOM rects and merges adjacent same-line spans', () => {
    const container = { left: 100, top: 200, width: 500, height: 800 };
    const rects = normalizeDomRects(
      [
        { left: 150, top: 280, width: 60, height: 16 },
        { left: 214, top: 280, width: 80, height: 16 },
        { left: 150, top: 320, width: 100, height: 16 },
      ],
      container,
    );
    expect(rects).toHaveLength(2);
    expect(rects[0].x).toBeCloseTo(0.1, 3);
    expect(rects[0].width).toBeCloseTo((294 - 150) / 500, 3);
    expect(rects[1].y).toBeCloseTo(120 / 800, 3);
  });

  it('keeps separate lines apart when merging rects', () => {
    const merged = mergeNearbyLineRects([
      { x: 0.1, y: 0.1, width: 0.2, height: 0.02 },
      { x: 0.1, y: 0.2, width: 0.2, height: 0.02 },
    ]);
    expect(merged).toHaveLength(2);
  });

  it('defines all 16 highlighter tints across standard, pastel, and vibrant groups', () => {
    expect(HIGHLIGHTER_TINTS).toHaveLength(16);
    expect(HIGHLIGHTER_TINTS.filter((t) => t.group === 'standard')).toHaveLength(5);
    expect(HIGHLIGHTER_TINTS.filter((t) => t.group === 'pastel')).toHaveLength(6);
    expect(HIGHLIGHTER_TINTS.filter((t) => t.group === 'vibrant')).toHaveLength(5);
    expect(getHighlightOpacity('#FEF08A', false)).toBeGreaterThan(getHighlightOpacity('#FFED29', false));
    expect(getHighlightOpacity('#FFED29', true)).toBeLessThan(0.5);
  });

  it('defines the 7 BIC ballpoint pen ink colors for markups, pen, and notes', () => {
    const colors = FOUNTAIN_INKS.map((ink) => ink.color);
    expect(colors).toEqual([
      '#284283',
      '#5980D4',
      '#5703EF',
      '#C8102E',
      '#007A33',
      '#1D1D1B',
      '#0A0A0A',
    ]);
  });
});
