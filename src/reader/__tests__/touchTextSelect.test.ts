import { describe, expect, it } from 'vitest';
import {
  buildFreeformSweepRect,
  extractWordTokenOffsets,
  findClosestIndexedSpan,
  pickNearestWordBox,
  type IndexedSpanRect,
} from '../touchTextSelect';

describe('touchTextSelect', () => {
  const spans: IndexedSpanRect[] = [
    { index: 0, left: 20, top: 100, right: 180, bottom: 118, text: 'First line text' },
    { index: 1, left: 200, top: 100, right: 320, bottom: 118, text: 'continues here' },
    { index: 2, left: 20, top: 132, right: 240, bottom: 150, text: 'Second line below' },
  ];

  it('finds direct span hits including 3px cushion', () => {
    expect(findClosestIndexedSpan(spans, 50, 110)?.index).toBe(0);
    expect(findClosestIndexedSpan(spans, 198, 109)?.index).toBe(1);
    expect(findClosestIndexedSpan(spans, 120, 152)?.index).toBe(2);
    expect(findClosestIndexedSpan([], 50, 50)).toBeNull();
  });

  it('prefers horizontal proximity on the same line over closer vertical span', () => {
    // At x=190, y=121: distance to line 1 is dx=10, dy=3 (score ~20.5)
    // vs line 2 is dx=0, dy=11 (score ~38.5)
    expect(findClosestIndexedSpan(spans, 190, 121)?.index).toBe(0);
    // Respects maxDistX and maxDistY bounds
    expect(findClosestIndexedSpan(spans, 500, 110)).toBeNull();
    expect(findClosestIndexedSpan(spans, 50, 300)).toBeNull();
  });

  it('extracts non-whitespace word token offsets', () => {
    expect(extractWordTokenOffsets('  Hello   world! \tBookley  ')).toEqual([
      { start: 2, end: 7 },
      { start: 10, end: 16 },
      { start: 18, end: 25 },
    ]);
    expect(extractWordTokenOffsets('   ')).toEqual([]);
  });

  it('picks containing word box or nearest center', () => {
    const boxes = [
      { start: 0, end: 5, left: 10, right: 50 },
      { start: 6, end: 11, left: 60, right: 110 },
    ];
    expect(pickNearestWordBox(boxes, 25)?.start).toBe(0);
    expect(pickNearestWordBox(boxes, 111)?.start).toBe(6); // within 2px pad
    expect(pickNearestWordBox(boxes, 53)?.start).toBe(0); // center 30 vs 85
    expect(pickNearestWordBox(boxes, 140)?.start).toBe(6);
    expect(pickNearestWordBox([], 25)).toBeNull();
  });

  it('builds freeform sweep rects for scanned PDFs with 10px minimum drag', () => {
    const container = { left: 50, top: 100, width: 400, height: 600 };
    expect(buildFreeformSweepRect(100, 200, 108, 200, container)).toBeNull();
    expect(buildFreeformSweepRect(100, 200, 200, 200, { left: 0, top: 0, width: 0, height: 0 })).toBeNull();

    const rect = buildFreeformSweepRect(250, 250, 150, 260, container);
    expect(rect).not.toBeNull();
    expect(rect!.x).toBeCloseTo(0.25, 4);
    expect(rect!.width).toBeCloseTo(0.25, 4);
    expect(rect!.height).toBeCloseTo(Math.max(14, 600 * 0.024) / 600, 4);
    expect(rect!.y).toBeCloseTo(0.25 - rect!.height / 2, 4);
  });
});
