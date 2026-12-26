import { describe, expect, it } from 'vitest';
import type { PdfOutlineItem } from '../pdfEngine';
import {
  clampSidebarWidth,
  CONTENTS_MAX_WIDTH,
  CONTENTS_MIN_WIDTH,
  countOutlineItems,
  filterOutlineTree,
  findActiveOutlinePath,
  findChapterTitleForPage,
  NOTES_DEFAULT_WIDTH,
  pathKey,
} from '../outlineUtils';

const SAMPLE_OUTLINE: PdfOutlineItem[] = [
  { title: 'Preface', pageNumber: 1, items: [] },
  {
    title: 'I Foundations',
    pageNumber: 10,
    items: [
      {
        title: '1 Algorithms',
        pageNumber: 12,
        items: [
          { title: '1.1 Sorting', pageNumber: 14, items: [] },
          { title: '1.2 Searching', pageNumber: 24, items: [] },
        ],
      },
      { title: '2 Growth of Functions', pageNumber: 40, items: [] },
    ],
  },
  { title: 'Appendix', pageNumber: 80, items: [] },
];

describe('outlineUtils', () => {
  it('counts all outline nodes recursively', () => {
    expect(countOutlineItems([])).toBe(0);
    expect(countOutlineItems(SAMPLE_OUTLINE)).toBe(7);
  });

  it('tracks active chapter and ancestors on mid-chapter pages', () => {
    const active = findActiveOutlinePath(SAMPLE_OUTLINE, 19);
    expect(active.activeKey).toBe(pathKey([1, 0, 0]));
    expect(active.ancestorKeys).toEqual(['1', '1.0']);
    expect(active.activeTitle).toBe('1.1 Sorting');

    expect(findChapterTitleForPage(SAMPLE_OUTLINE, 45)).toBe('2 Growth of Functions');
    expect(findChapterTitleForPage(SAMPLE_OUTLINE, 95)).toBe('Appendix');
    expect(findChapterTitleForPage([], 5)).toBeNull();
  });

  it('filters outline recursively while keeping ancestor branches', () => {
    const filtered = filterOutlineTree(SAMPLE_OUTLINE, 'searching');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].title).toBe('I Foundations');
    expect(filtered[0].items).toHaveLength(1);
    expect(filtered[0].items[0].title).toBe('1 Algorithms');
    expect(filtered[0].items[0].items.map((c) => c.title)).toEqual(['1.2 Searching']);
  });

  it('returns the full outline when query is blank', () => {
    expect(filterOutlineTree(SAMPLE_OUTLINE, '   ')).toBe(SAMPLE_OUTLINE);
  });

  it('clamps sidebar widths within min/max and protects the center book stage', () => {
    // Below minimum floors up to minWidth
    expect(
      clampSidebarWidth(120, CONTENTS_MIN_WIDTH, CONTENTS_MAX_WIDTH, 1440, NOTES_DEFAULT_WIDTH),
    ).toBe(CONTENTS_MIN_WIDTH);
    // Above maximum caps at maxWidth on wide desktop
    expect(
      clampSidebarWidth(600, CONTENTS_MIN_WIDTH, CONTENTS_MAX_WIDTH, 1600, NOTES_DEFAULT_WIDTH),
    ).toBe(CONTENTS_MAX_WIDTH);
    // Narrower viewport caps dynamically so center stage keeps >= 420px
    expect(
      clampSidebarWidth(440, CONTENTS_MIN_WIDTH, CONTENTS_MAX_WIDTH, 1080, 340),
    ).toBe(320);
  });
});
