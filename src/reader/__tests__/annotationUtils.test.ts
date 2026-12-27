import { describe, expect, it } from 'vitest';
import type { AnnotationRecord } from '@/db/schema';
import {
  applyEraserSegment,
  buildHandArrowPath,
  buildHandCirclePath,
  buildHandHighlightPath,
  buildHandStrikePath,
  buildHandUnderlinePath,
  buildInkSvgPath,
  computeResizedNoteBox,
  computeScaledInkWidth,
  computeScaledNoteFontPx,
  deterministicNoteTilt,
  eraseInkPoints,
  expandWordBoundsInText,
  FOUNTAIN_INKS,
  getHighlightOpacity,
  getNoteFontFamily,
  getSvgPathFromStroke,
  getUnionNormalizedRect,
  HIGHLIGHTER_TINTS,
  mergeNearbyLineRects,
  normalizeDomRects,
  NOTE_FONTS,
  NOTE_SIZES,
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

  it('splits an ink stroke cleanly into two fragments when dragged across the middle', () => {
    const line = [
      { x: 0.1, y: 0.5 },
      { x: 0.9, y: 0.5 },
    ];
    const fragments = eraseInkPoints(line, 250, 200, 250, 300, 20, 500, 500);
    expect(fragments).toHaveLength(2);
    expect(fragments[0][0].x).toBeCloseTo(0.1, 2);
    expect(fragments[0][fragments[0].length - 1].x).toBeLessThan(0.5);
    expect(fragments[1][0].x).toBeGreaterThan(0.5);
    expect(fragments[1][fragments[1].length - 1].x).toBeCloseTo(0.9, 2);

    // Whole short stroke erased completely
    const short = [
      { x: 0.48, y: 0.5 },
      { x: 0.52, y: 0.5 },
    ];
    expect(eraseInkPoints(short, 250, 250, 250, 250, 25, 500, 500)).toHaveLength(0);
  });

  it('sweeps highlights, markups, and notes while preserving untouched annotations', () => {
    const base = { bookId: 'b1', pageNumber: 1, createdAt: 't0', updatedAt: 't0' };
    const highlight: AnnotationRecord = {
      ...base,
      id: 'hl-1',
      kind: 'highlight',
      color: '#FFED29',
      payload: {
        kind: 'highlight',
        text: 'hello',
        rects: [{ x: 0.2, y: 0.2, width: 0.2, height: 0.05 }],
      },
    };
    const untouched: AnnotationRecord = {
      ...base,
      id: 'ul-1',
      kind: 'underline',
      color: '#284283',
      payload: {
        kind: 'underline',
        text: 'far',
        rects: [{ x: 0.1, y: 0.8, width: 0.2, height: 0.04 }],
      },
    };
    const note: AnnotationRecord = {
      ...base,
      id: 'note-1',
      kind: 'note',
      color: '#C8102E',
      payload: { kind: 'note', x: 0.6, y: 0.3, size: 'M', tiltDeg: 0, text: 'hi' },
    };

    const noteRects = new Map([['note-1', { x: 300, y: 150, width: 60, height: 24 }]]);
    const res = applyEraserSegment(
      [highlight, untouched, note],
      100,
      110,
      320,
      160,
      18,
      500,
      500,
      noteRects,
    );
    expect(res.changed).toBe(true);
    expect(res.next.map((a) => a.id)).toEqual(['ul-1']);

    const miss = applyEraserSegment([untouched], 10, 10, 40, 40, 12, 500, 500);
    expect(miss.changed).toBe(false);
    expect(miss.next).toHaveLength(1);
  });

  it('scales note font size and ink stroke width proportionally with page width', () => {
    expect(NOTE_SIZES.map((s) => s.id)).toEqual(['2XS', 'XS', 'S', 'M', 'L', 'XL']);
    expect(computeScaledNoteFontPx('2XS', 600)).toBe(9);
    expect(computeScaledNoteFontPx('2XS', 400)).toBe(6);
    expect(computeScaledNoteFontPx('XS', 600)).toBe(12);
    expect(computeScaledNoteFontPx('S', 600)).toBe(15);
    expect(computeScaledNoteFontPx('M', 600)).toBe(19);
    expect(computeScaledNoteFontPx('M', 1200)).toBe(38);
    expect(computeScaledNoteFontPx('M', 300)).toBe(9.5);
    expect(computeScaledNoteFontPx('L', 600)).toBe(24);
    expect(computeScaledNoteFontPx('XL', 600)).toBe(30);
    expect(computeScaledNoteFontPx('XL', 1200)).toBe(60);
    expect(computeScaledInkWidth(3.6, 600)).toBe(3.6);
    expect(computeScaledInkWidth(3.6, 1200)).toBe(7.2);
    expect(computeScaledInkWidth(3.6, 300)).toBe(1.8);
  });

  it('provides 6 handwriting styles with optical size balancing and brush fallback', () => {
    expect(NOTE_FONTS.map((f) => f.id)).toEqual([
      'brush',
      'ballpoint',
      'neat',
      'margin',
      'cursive',
      'scrawl',
    ]);
    expect(getNoteFontFamily(undefined)).toBe("'Caveat Brush', cursive");
    expect(getNoteFontFamily('cursive')).toBe("'Marck Script', cursive");
    expect(computeScaledNoteFontPx('S', 600, 'scrawl')).toBe(18.6);
    expect(computeScaledNoteFontPx('M', 600)).toBe(19);
  });

  it('respects non-square viewBox heights for isotropic hand-drawn shapes', () => {
    const rect = { x: 0.2, y: 0.5, width: 0.2, height: 0.03 };
    const squareHighlight = buildHandHighlightPath(rect, 's1', 1000);
    const portraitHighlight = buildHandHighlightPath(rect, 's1', 1333.33);
    expect(portraitHighlight).not.toBe(squareHighlight);
    expect(portraitHighlight).toContain('66');

    const portraitCircle = buildHandCirclePath(rect, 'c1', 1333.33);
    expect(portraitCircle).toContain('C ');
  });

  it('clamps partially off-edge rects accurately and skips oversized container rects', () => {
    const container = { left: 100, top: 200, width: 500, height: 800 };
    const rects = normalizeDomRects(
      [
        { left: 80, top: 240, width: 100, height: 20 }, // starts 20px left of container
        { left: 120, top: 220, width: 300, height: 600 }, // degenerate oversized wrapper
      ],
      container,
    );
    expect(rects).toHaveLength(1);
    expect(rects[0].x).toBe(0);
    expect(rects[0].width).toBeCloseTo(80 / 500, 3);
  });

  it('computes resized note box geometry for left and right edges within page bounds', () => {
    // Squeeze right edge inward keeps x pinned
    expect(computeResizedNoteBox('right', 0.2, 0.4, -0.15)).toEqual({ x: 0.2, width: 0.25 });
    // Widen right edge clamps at right page margin (0.98)
    expect(computeResizedNoteBox('right', 0.7, 0.2, 0.3)).toEqual({ x: 0.7, width: 0.28 });
    // Squeeze right edge below minimum clamps to MIN_NOTE_WIDTH (0.06)
    expect(computeResizedNoteBox('right', 0.3, 0.2, -0.5)).toEqual({ x: 0.3, width: 0.06 });

    // Squeeze left edge inward pins the right edge (0.2 + 0.4 = 0.6)
    expect(computeResizedNoteBox('left', 0.2, 0.4, 0.1)).toEqual({ x: 0.3, width: 0.3 });
    // Expand left edge beyond left margin clamps x >= 0.01 while pinning right edge
    expect(computeResizedNoteBox('left', 0.1, 0.3, -0.25)).toEqual({ x: 0.01, width: 0.39 });
    // Squeeze left edge past minimum width clamps to 0.06 while pinning right edge
    expect(computeResizedNoteBox('left', 0.2, 0.2, 0.5)).toEqual({ x: 0.34, width: 0.06 });
  });

  it('computes union rects and hand-drawn arrows pointing from underlined words to notes', () => {
    expect(getUnionNormalizedRect([])).toBeNull();
    const union = getUnionNormalizedRect([
      { x: 0.2, y: 0.3, width: 0.1, height: 0.02 },
      { x: 0.28, y: 0.32, width: 0.12, height: 0.03 },
    ]);
    expect(union?.x).toBeCloseTo(0.2, 6);
    expect(union?.y).toBeCloseTo(0.3, 6);
    expect(union?.width).toBeCloseTo(0.2, 6);
    expect(union?.height).toBeCloseTo(0.05, 6);

    const anchor = { x: 0.3, y: 0.4, width: 0.1, height: 0.02 };
    const above = buildHandArrowPath(anchor, { x: 0.28, y: 0.32 }, 'arrow-1', 1200);
    const below = buildHandArrowPath(anchor, { x: 0.28, y: 0.48 }, 'arrow-2', 1200);
    const right = buildHandArrowPath(anchor, { x: 0.52, y: 0.4 }, 'arrow-3', 1200);
    const left = buildHandArrowPath(anchor, { x: 0.05, y: 0.4, width: 0.15 }, 'arrow-4', 1200);

    for (const path of [above, below, right, left]) {
      expect(path).toBeTruthy();
      expect(path).toContain('Q ');
      expect(path).toContain('L ');
    }

    // Directly overlapping or touching anchor suppresses arrow cleanly
    expect(buildHandArrowPath(anchor, { x: 0.35, y: 0.39 }, 'arrow-close', 1200)).toBeNull();
    expect(
      buildHandArrowPath(anchor, { x: 0.28, y: 0.34, width: 0.2, height: 0.055 }, 'arrow-touch', 1200),
    ).toBeNull();

    // Tall multi-line note above keeps arrowhead strictly below note bottom (ny2)
    const tallAbove = buildHandArrowPath(
      anchor,
      { x: 0.28, y: 0.28, width: 0.22, height: 0.055 },
      'arrow-tall',
      1200,
    );
    expect(tallAbove).toBeTruthy();
    const endMatch = tallAbove!.match(/,\s*([\d.]+)\s+([\d.]+)\s+M/);
    expect(endMatch).not.toBeNull();
    const endY = Number(endMatch![2]);
    expect(endY).toBeGreaterThan((0.28 + 0.055) * 1200);
  });

  it('smartly snaps partial-word selections to whole words without bleeding into neighbors', () => {
    const snap = (text: string, sub: string) => {
      const idx = text.indexOf(sub);
      const { start, end } = expandWordBoundsInText(text, idx, idx + sub.length);
      return text.slice(start, end);
    };

    expect(snap('publishers revel in', 'evel')).toBe('revel');
    expect(snap('Getting Started with JavaScript.', 'etting Started with Jav')).toBe(
      'Getting Started with JavaScript',
    );
    expect(snap('JavaScript objects.', 'bjects')).toBe('objects');
    expect(snap('publishers revel in', ' revel ')).toBe('revel');
    expect(snap('server-side code', 'er-sid')).toBe('server-side');
    expect(snap("JavaScript's role", "vaScript'")).toBe("JavaScript's");
  });
});
