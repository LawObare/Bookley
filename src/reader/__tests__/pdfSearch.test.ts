import { describe, expect, it } from 'vitest';
import { findTextMatchesInPages } from '../pdfSearch';

describe('findTextMatchesInPages', () => {
  const samplePages = [
    'Typography exists to honor content. Rhythm and proportion guide the eye across every page.',
    'On a sheet of warm stock, ink settles gently into the fibers. Nothing competes with the voice of the author.',
    'Rhythm repeats in architecture, music, and rhythm in print design.',
  ];

  it('returns empty array for blank or whitespace queries', () => {
    expect(findTextMatchesInPages(samplePages, '')).toEqual([]);
    expect(findTextMatchesInPages(samplePages, '   ')).toEqual([]);
  });

  it('finds case-insensitive matches across multiple pages with 1-indexed page numbers', () => {
    const matches = findTextMatchesInPages(samplePages, 'rhythm');
    expect(matches).toHaveLength(3);
    expect(matches.map((m) => m.pageNumber)).toEqual([1, 3, 3]);
    expect(matches.map((m) => m.matchIndexOnPage)).toEqual([0, 0, 1]);
    expect(matches[0].matchText).toBe('Rhythm');
    expect(matches[1].matchText).toBe('Rhythm');
    expect(matches[2].matchText).toBe('rhythm');
  });

  it('includes clean context snippets around matches', () => {
    const matches = findTextMatchesInPages(samplePages, 'warm stock');
    expect(matches).toHaveLength(1);
    expect(matches[0].pageNumber).toBe(2);
    expect(matches[0].snippetBefore).toContain('sheet of ');
    expect(matches[0].snippetAfter).toContain(', ink settles');
  });

  it('respects the maxMatches cap', () => {
    const repeated = ['alpha beta alpha gamma alpha'];
    const matches = findTextMatchesInPages(repeated, 'alpha', 2);
    expect(matches).toHaveLength(2);
  });
});
