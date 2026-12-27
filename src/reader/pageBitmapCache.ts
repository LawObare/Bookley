import type * as pdfjsLib from 'pdfjs-dist';
import type { DarkPaperMode } from '@/db/schema';
import { LruCache } from './readerUtils';

/**
 * Returns the opaque page backdrop matching the rendered PDF pixels under each Dark Paper mode,
 * preventing dark charcoal flashes behind white pages while swapping/zooming canvases.
 */
export function getPaperBackdropColor(isDark: boolean, darkPaperMode: DarkPaperMode): string {
  if (!isDark || darkPaperMode === 'original') return '#FFFFFF';
  if (darkPaperMode === 'sepia') return '#E6DDCC';
  return '#1E1D1D';
}

/**
 * Caps a cached bitmap snapshot's longest edge to `maxEdgePx` while preserving aspect ratio.
 */
export function computeSnapshotDimensions(
  srcW: number,
  srcH: number,
  maxEdgePx = 1100,
): { width: number; height: number } {
  if (srcW <= 0 || srcH <= 0) return { width: 1, height: 1 };
  const maxDim = Math.max(srcW, srcH);
  if (maxDim <= maxEdgePx) {
    return { width: Math.max(1, Math.round(srcW)), height: Math.max(1, Math.round(srcH)) };
  }
  const scale = maxEdgePx / maxDim;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

export function makePageBitmapKey(bookId: string, pageNumber: number): string {
  return `${bookId}:${pageNumber}`;
}

export const sharedPageBitmapCache = new LruCache<string, HTMLCanvasElement>(5, (_key, canvas) => {
  canvas.width = 0;
  canvas.height = 0;
});

const inFlightPreRenders = new Set<string>();

/** Stores a compact downscaled copy of a rendered PDF page canvas for instant frame-1 blits. */
export function snapshotCanvasToCache(
  key: string,
  source: HTMLCanvasElement,
  maxEdgePx = 1100,
): void {
  if (source.width <= 0 || source.height <= 0) return;
  const { width, height } = computeSnapshotDimensions(source.width, source.height, maxEdgePx);
  const copy = document.createElement('canvas');
  copy.width = width;
  copy.height = height;
  const ctx = copy.getContext('2d');
  if (!ctx) {
    copy.width = 0;
    copy.height = 0;
    return;
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  sharedPageBitmapCache.set(key, copy);
}

/**
 * Quietly pre-renders a neighboring PDF page into `sharedPageBitmapCache` so fast page-flip
 * swipes never stall on synchronous PDF.js rendering mid-animation.
 */
export async function preRenderPageToBitmapCache(
  doc: pdfjsLib.PDFDocumentProxy,
  bookId: string,
  pageNumber: number,
  targetWidth: number,
  targetHeight: number,
  isCompact: boolean,
): Promise<void> {
  if (targetWidth < 10 || targetHeight < 10) return;
  const key = makePageBitmapKey(bookId, pageNumber);
  if (sharedPageBitmapCache.get(key) || inFlightPreRenders.has(key)) return;

  inFlightPreRenders.add(key);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const page = await doc.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const fitScale = Math.min(targetWidth / baseViewport.width, targetHeight / baseViewport.height);
    const dpr = Math.min(isCompact ? 1.25 : 1.5, 1100 / Math.max(1, baseViewport.width * fitScale, baseViewport.height * fitScale));
    const scale = Math.max(0.25, fitScale * Math.max(0.75, dpr));
    const viewport = page.getViewport({ scale });
    const { width } = computeSnapshotDimensions(viewport.width, viewport.height, 1100);
    const finalScale = width / Math.max(1, baseViewport.width);
    const finalViewport = page.getViewport({ scale: Math.max(0.25, finalScale) });

    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(finalViewport.width));
    canvas.height = Math.max(1, Math.floor(finalViewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: finalViewport }).promise;
    page.cleanup();
    sharedPageBitmapCache.set(key, canvas);
    canvas = null;
  } catch {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    inFlightPreRenders.delete(key);
  }
}
