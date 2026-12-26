import type { PageRef } from 'grabfold';
import type { PageLayoutMode } from '@/db/schema';

export interface GrabfoldShapeConfig {
  sheets: number;
  lastBack: boolean;
}

/**
 * Computes the grabfold sheet count and `lastBack` flag for a PDF of `pageCount` pages.
 * - `spread`: two pages per sheet (`front` = odd page, `back` = even page).
 * - `single`: grabfold shows only `front` faces, so one sheet per PDF page.
 */
export function getGrabfoldShape(pageCount: number, layout: PageLayoutMode): GrabfoldShapeConfig {
  const safeCount = Math.max(1, Math.round(pageCount));
  if (layout === 'single') {
    return { sheets: safeCount, lastBack: false };
  }
  return {
    sheets: Math.ceil(safeCount / 2),
    lastBack: safeCount % 2 === 0,
  };
}

/**
 * Maps a grabfold `PageRef` back to a 1-indexed PDF page number, or `null` if it's a blank back.
 */
export function pageRefToPdfPage(
  page: PageRef,
  pageCount: number,
  layout: PageLayoutMode,
): number | null {
  if (page.kind === 'cover') return null;

  if (layout === 'single') {
    if (page.kind !== 'front') return null;
    const pdfPage = page.sheet + 1;
    return pdfPage >= 1 && pdfPage <= pageCount ? pdfPage : null;
  }

  const pdfPage = page.kind === 'front' ? page.sheet * 2 + 1 : page.sheet * 2 + 2;
  return pdfPage >= 1 && pdfPage <= pageCount ? pdfPage : null;
}

/**
 * Converts a 1-indexed PDF page number (`1..pageCount`) into grabfold's `position`.
 *
 * With `covers: "none"`:
 * - `single`: position `-1` shows sheet 0 front (page 1), position `p - 2` shows page `p`.
 * - `spread`: position `-1` shows page 1 solo; position `0` shows pages 2–3;
 *   position `k` shows pages `2k+2`–`2k+3`.
 */
export function pdfPageToGrabfoldPosition(
  pdfPage: number,
  pageCount: number,
  layout: PageLayoutMode,
): number {
  const clamped = Math.max(1, Math.min(Math.round(pdfPage), Math.max(1, pageCount)));
  if (layout === 'single') {
    return clamped - 2;
  }
  if (clamped === 1) return -1;
  return Math.floor((clamped - 2) / 2);
}

/**
 * Converts a grabfold `position` back to the primary 1-indexed PDF page number.
 */
export function grabfoldPositionToPdfPage(
  position: number,
  pageCount: number,
  layout: PageLayoutMode,
): number {
  const safeCount = Math.max(1, pageCount);
  if (layout === 'single') {
    return Math.max(1, Math.min(position + 2, safeCount));
  }
  if (position < 0) return 1;
  return Math.max(1, Math.min(position * 2 + 2, safeCount));
}
