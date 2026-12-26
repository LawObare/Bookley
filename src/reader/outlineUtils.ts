import type { PdfOutlineItem } from './pdfEngine';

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
