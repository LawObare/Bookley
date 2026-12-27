import { describe, expect, it } from 'vitest';
import {
  buildFreeformSweepRect,
  collectVisualWordRange,
  extractWordTokenOffsets,
  findClosestVisualWord,
  groupSpansIntoVisualLines,
  mergeSplitLineWords,
  type RawSpanBox,
  type VisualWordBox,
} from '../touchTextSelect';

describe('touchTextSelect', () => {
  it('groups out-of-order spans into visual lines and separates multi-column layouts', () => {
    const raw: RawSpanBox[] = [
      { index: 0, left: 260, top: 100, right: 360, bottom: 116, text: 'Right col' },
      { index: 1, left: 20, top: 130, right: 160, bottom: 146, text: 'Line two' },
      { index: 2, left: 110, top: 101, right: 180, bottom: 117, text: 'continues' },
      { index: 3, left: 20, top: 100, right: 100, bottom: 116, text: 'Left col' },
    ];

    const lines = groupSpansIntoVisualLines(raw, 48);
    expect(lines).toHaveLength(3);
    expect(lines[0].map((s) => s.text)).toEqual(['Left col', 'continues']);
    expect(lines[1].map((s) => s.text)).toEqual(['Right col']);
    expect(lines[2].map((s) => s.text)).toEqual(['Line two']);
  });

  it('merges kerning-split PDF word spans while preserving spaced words', () => {
    const merged = mergeSplitLineWords(
      [
        { left: 10, top: 100, right: 40, bottom: 116, text: 'Java' },
        { left: 41.5, top: 100, right: 80, bottom: 116, text: 'Script' },
        { left: 88, top: 100, right: 120, bottom: 116, text: 'guide' },
      ],
      2,
    );

    expect(merged).toEqual([
      { lineIndex: 2, wordIndex: 0, left: 10, top: 100, right: 80, bottom: 116, text: 'JavaScript' },
      { lineIndex: 2, wordIndex: 1, left: 88, top: 100, right: 120, bottom: 116, text: 'guide' },
    ]);
  });

  it('finds closest visual word with tight margin rejection and same-line bias', () => {
    const lines: VisualWordBox[][] = [
      [
        { lineIndex: 0, wordIndex: 0, left: 20, top: 100, right: 70, bottom: 116, text: 'Hello' },
        { lineIndex: 0, wordIndex: 1, left: 80, top: 100, right: 130, bottom: 116, text: 'world' },
      ],
      [
        { lineIndex: 1, wordIndex: 0, left: 20, top: 128, right: 70, bottom: 144, text: 'Next' },
        { lineIndex: 1, wordIndex: 1, left: 80, top: 128, right: 130, bottom: 144, text: 'line' },
      ],
    ];

    // Direct hit inside 3px cushion
    expect(findClosestVisualWord(lines, 50, 108)?.text).toBe('Hello');
    expect(findClosestVisualWord(lines, 132, 117)?.text).toBe('world');

    // Same-line horizontal bias (between 'Hello' and 'world', slightly below baseline)
    expect(findClosestVisualWord(lines, 75, 119)?.text).toBe('Hello');

    // Rejects blank margin / distant taps
    expect(findClosestVisualWord(lines, 200, 108)).toBeNull();
    expect(findClosestVisualWord(lines, 50, 180)).toBeNull();
    expect(findClosestVisualWord(lines, 145, 108, 8, 6)).toBeNull();
    expect(findClosestVisualWord(lines, 50, 92, 8, 6)).toBeNull();
  });

  it('collects visual word range forward, backward, and across lines', () => {
    const lines: VisualWordBox[][] = [
      [
        { lineIndex: 0, wordIndex: 0, left: 10, top: 10, right: 40, bottom: 24, text: 'One' },
        { lineIndex: 0, wordIndex: 1, left: 48, top: 10, right: 78, bottom: 24, text: 'two' },
      ],
      [
        { lineIndex: 1, wordIndex: 0, left: 10, top: 30, right: 40, bottom: 44, text: 'three' },
        { lineIndex: 1, wordIndex: 1, left: 48, top: 30, right: 78, bottom: 44, text: 'four' },
      ],
    ];

    expect(collectVisualWordRange(lines, lines[0][1], lines[1][0]).map((w) => w.text)).toEqual([
      'two',
      'three',
    ]);
    // Backward drag returns identical visual reading order
    expect(collectVisualWordRange(lines, lines[1][1], lines[0][0]).map((w) => w.text)).toEqual([
      'One',
      'two',
      'three',
      'four',
    ]);
  });

  it('extracts non-whitespace word token offsets', () => {
    expect(extractWordTokenOffsets('  Hello   world! \tBookley  ')).toEqual([
      { start: 2, end: 7 },
      { start: 10, end: 16 },
      { start: 18, end: 25 },
    ]);
    expect(extractWordTokenOffsets('   ')).toEqual([]);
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
