import type { AnnotationRecord } from '@/db/schema';
import type { PdfOutlineItem } from './pdfEngine';

export const CONTENTS_MIN_WIDTH = 220;
export const CONTENTS_DEFAULT_WIDTH = 288;
export const CONTENTS_MAX_WIDTH = 440;

export const NOTES_MIN_WIDTH = 240;
export const NOTES_DEFAULT_WIDTH = 300;
export const NOTES_MAX_WIDTH = 460;

export const MIN_BOOK_STAGE_WIDTH = 420;

/**
 * Clamps a docked reader sidebar width within its configured min/max bounds
 * while always reserving at least `MIN_BOOK_STAGE_WIDTH` for the open book.
 */
export function clampSidebarWidth(
  desiredWidth: number,
  minWidth: number,
  maxWidth: number,
  viewportWidth: number,
  otherSidebarWidth: number,
): number {
  const effectiveMax = Math.max(
    minWidth,
    Math.min(maxWidth, viewportWidth - otherSidebarWidth - MIN_BOOK_STAGE_WIDTH),
  );
  return Math.max(minWidth, Math.min(effectiveMax, Math.round(desiredWidth)));
}

export function pathKey(indices: number[]): string {
  return indices.join('.');
}

export function countOutlineItems(items: PdfOutlineItem[]): number {
  let count = 0;
  for (const item of items) {
    count += 1 + countOutlineItems(item.items);
  }
  return count;
}

export interface ActiveOutlinePath {
  activeKey: string | null;
  ancestorKeys: string[];
  activeTitle: string | null;
}

/**
 * Walks the PDF outline in document order to locate the latest chapter/section
 * whose starting page is `<= currentPage`, returning its path key and all
 * ancestor keys so the active branch stays visible on mid-chapter pages.
 */
export function findActiveOutlinePath(
  items: PdfOutlineItem[],
  currentPage: number,
): ActiveOutlinePath {
  let bestKey: string | null = null;
  let bestAncestors: string[] = [];
  let bestTitle: string | null = null;

  const walk = (list: PdfOutlineItem[], trail: number[]) => {
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const nextTrail = [...trail, i];
      if (item.pageNumber !== null && item.pageNumber <= currentPage) {
        bestKey = pathKey(nextTrail);
        bestTitle = item.title;
        const ancestors: string[] = [];
        for (let d = 1; d < nextTrail.length; d += 1) {
          ancestors.push(pathKey(nextTrail.slice(0, d)));
        }
        bestAncestors = ancestors;
      }
      if (item.items.length > 0) {
        walk(item.items, nextTrail);
      }
    }
  };

  walk(items, []);
  return { activeKey: bestKey, ancestorKeys: bestAncestors, activeTitle: bestTitle };
}

/** Returns the title of the chapter/section containing `pageNumber`, if present in the outline. */
export function findChapterTitleForPage(
  items: PdfOutlineItem[],
  pageNumber: number,
): string | null {
  if (items.length === 0) return null;
  return findActiveOutlinePath(items, pageNumber).activeTitle;
}

/**
 * Recursively filters the outline tree by a case-insensitive query while keeping
 * parent branches intact whenever any descendant matches.
 */
export function filterOutlineTree(items: PdfOutlineItem[], query: string): PdfOutlineItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return items;

  const result: PdfOutlineItem[] = [];
  for (const item of items) {
    const titleMatches = item.title.toLowerCase().includes(trimmed);
    const filteredChildren = filterOutlineTree(item.items, trimmed);
    if (titleMatches || filteredChildren.length > 0) {
      result.push({
        ...item,
        items: titleMatches && filteredChildren.length === 0 ? item.items : filteredChildren,
      });
    }
  }
  return result;
}

export type NotesFilterScope = 'all' | 'page' | 'notes' | 'highlights' | 'markups';

export interface AnnotationGroup {
  key: string;
  title: string;
  items: AnnotationRecord[];
}

/**
 * Filters a book's annotations by scope (all / current page / kind) and an optional
 * case-insensitive search query matching text, chapter title, or page number.
 */
export function filterAnnotations(
  annotations: AnnotationRecord[],
  outline: PdfOutlineItem[],
  opts: { scope: NotesFilterScope; query: string; currentPage: number },
): AnnotationRecord[] {
  const { scope, query, currentPage } = opts;
  const q = query.trim().toLowerCase();

  return annotations.filter((ann) => {
    if (scope === 'page' && ann.pageNumber !== currentPage) return false;
    if (scope === 'notes' && ann.payload.kind !== 'note') return false;
    if (scope === 'highlights' && ann.payload.kind !== 'highlight') return false;
    if (
      scope === 'markups' &&
      ann.payload.kind !== 'strike' &&
      ann.payload.kind !== 'underline' &&
      ann.payload.kind !== 'circle' &&
      ann.payload.kind !== 'ink'
    ) {
      return false;
    }

    if (!q) return true;
    const text =
      ann.payload.kind === 'ink'
        ? 'pen sketch'
        : ann.payload.text.toLowerCase();
    const chapter = (findChapterTitleForPage(outline, ann.pageNumber) ?? '').toLowerCase();
    const pageStr = `p. ${ann.pageNumber}`;
    return text.includes(q) || chapter.includes(q) || pageStr.includes(q) || String(ann.pageNumber) === q;
  });
}

/**
 * Sorts annotations by page number (preserving creation order within a page)
 * and groups them under their chapter title (or page heading if the PDF has no outline).
 */
export function groupAnnotationsByChapter(
  annotations: AnnotationRecord[],
  outline: PdfOutlineItem[],
): AnnotationGroup[] {
  const sorted = [...annotations].sort((a, b) =>
    a.pageNumber !== b.pageNumber
      ? a.pageNumber - b.pageNumber
      : a.createdAt.localeCompare(b.createdAt),
  );
  const hasOutline = outline.length > 0;
  const groups = new Map<string, AnnotationGroup>();

  for (const ann of sorted) {
    const title = hasOutline
      ? findChapterTitleForPage(outline, ann.pageNumber) ?? 'Front Matter'
      : `Page ${ann.pageNumber}`;
    const key = hasOutline ? `ch:${title}` : `pg:${ann.pageNumber}`;
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(ann);
    } else {
      groups.set(key, { key, title, items: [ann] });
    }
  }

  return Array.from(groups.values());
}
