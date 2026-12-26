import { describe, expect, it } from 'vitest';
import type { AnnotationRecord } from '@/db/schema';
import type { PdfOutlineItem } from '../pdfEngine';
import {
  clampSidebarWidth,
  CONTENTS_MAX_WIDTH,
  CONTENTS_MIN_WIDTH,
  countOutlineItems,
  filterAnnotations,
  filterOutlineTree,
  findActiveOutlinePath,
  findChapterTitleForPage,
  groupAnnotationsByChapter,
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

  it('filters annotations by scope, text, chapter, and page number', () => {
    const base = { bookId: 'b1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
    const anns: AnnotationRecord[] = [
      {
        ...base,
        id: 'n1',
        pageNumber: 5,
        kind: 'note',
        color: '#284283',
        payload: { kind: 'note', x: 0.1, y: 0.1, size: 'M', tiltDeg: 0, text: 'Revisit later' },
      },
      {
        ...base,
        id: 'h1',
        pageNumber: 15,
        kind: 'highlight',
        color: '#FFED29',
        payload: { kind: 'highlight', rects: [], text: 'Merge sort invariant' },
      },
      {
        ...base,
        id: 'c1',
        pageNumber: 42,
        kind: 'circle',
        color: '#C8102E',
        payload: { kind: 'circle', rects: [], text: 'Big-O' },
      },
    ];

    expect(
      filterAnnotations(anns, SAMPLE_OUTLINE, { scope: 'notes', query: '', currentPage: 1 }).map((a) => a.id),
    ).toEqual(['n1']);
    expect(
      filterAnnotations(anns, SAMPLE_OUTLINE, { scope: 'highlights', query: '', currentPage: 1 }).map((a) => a.id),
    ).toEqual(['h1']);
    expect(
      filterAnnotations(anns, SAMPLE_OUTLINE, { scope: 'markups', query: '', currentPage: 1 }).map((a) => a.id),
    ).toEqual(['c1']);
    expect(
      filterAnnotations(anns, SAMPLE_OUTLINE, { scope: 'page', query: '', currentPage: 15 }).map((a) => a.id),
    ).toEqual(['h1']);
    expect(
      filterAnnotations(anns, SAMPLE_OUTLINE, { scope: 'all', query: 'sorting', currentPage: 1 }).map((a) => a.id),
    ).toEqual(['h1']);
    expect(
      filterAnnotations(anns, SAMPLE_OUTLINE, { scope: 'all', query: '42', currentPage: 1 }).map((a) => a.id),
    ).toEqual(['c1']);
  });

  it('groups annotations by chapter when outline exists, else by page', () => {
    const base = { bookId: 'b1', color: '#FFED29', kind: 'highlight' as const, updatedAt: 't' };
    const anns: AnnotationRecord[] = [
      { ...base, id: 'a2', pageNumber: 18, createdAt: '2', payload: { kind: 'highlight', rects: [], text: 'second' } },
      { ...base, id: 'a1', pageNumber: 15, createdAt: '1', payload: { kind: 'highlight', rects: [], text: 'first' } },
      { ...base, id: 'a0', pageNumber: 3, createdAt: '0', payload: { kind: 'highlight', rects: [], text: 'front' } },
    ];

    const byChapter = groupAnnotationsByChapter(anns, SAMPLE_OUTLINE);
    expect(byChapter.map((g) => [g.title, g.items.map((i) => i.id)])).toEqual([
      ['Preface', ['a0']],
      ['1.1 Sorting', ['a1', 'a2']],
    ]);

    const byPage = groupAnnotationsByChapter(anns, []);
    expect(byPage.map((g) => [g.title, g.items.map((i) => i.id)])).toEqual([
      ['Page 3', ['a0']],
      ['Page 15', ['a1']],
      ['Page 18', ['a2']],
    ]);
  });
});
