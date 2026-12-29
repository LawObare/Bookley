import type { AnnotationRecord, NormalizedRect } from '@/db/schema';
import { buildHandHighlightPath, getHighlightOpacity } from './annotationUtils';

export interface HighlightCanvasPreview {
  overrideAnnotations?: AnnotationRecord[];
  liveRects?: NormalizedRect[];
  liveColor?: string;
}

export function supportsCanvas2dFilter(ctx: CanvasRenderingContext2D | null): boolean {
  return Boolean(ctx && typeof ctx.filter === 'string');
}

export function compositeHighlightsOnCanvas({
  canvas,
  baseCanvas,
  annotations,
  preview,
  filter,
  isInvertedDarkPaper,
}: {
  canvas: HTMLCanvasElement;
  baseCanvas: HTMLCanvasElement;
  annotations: AnnotationRecord[];
  preview: HighlightCanvasPreview | null;
  filter?: string;
  isInvertedDarkPaper: boolean;
}): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx || baseCanvas.width <= 0 || baseCanvas.height <= 0) return false;

  const hasFilterSupport = supportsCanvas2dFilter(ctx);
  if (filter && !hasFilterSupport) return false;

  if (canvas.width !== baseCanvas.width) {
    canvas.width = baseCanvas.width;
  }
  if (canvas.height !== baseCanvas.height) {
    canvas.height = baseCanvas.height;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  if (hasFilterSupport) {
    ctx.filter = filter ?? 'none';
  }
  ctx.drawImage(baseCanvas, 0, 0, canvas.width, canvas.height);
  if (hasFilterSupport) {
    ctx.filter = 'none';
  }

  const sourceAnnotations = preview?.overrideAnnotations ?? annotations;
  const highlights: Array<{ id: string; color: string; rects: NormalizedRect[] }> = [];
  for (const ann of sourceAnnotations) {
    if (ann.payload.kind === 'highlight' && ann.payload.rects.length > 0) {
      highlights.push({ id: ann.id, color: ann.color, rects: ann.payload.rects });
    }
  }
  if (preview?.liveRects?.length && preview.liveColor) {
    highlights.push({ id: 'live-hl', color: preview.liveColor, rects: preview.liveRects });
  }

  if (highlights.length > 0 && typeof Path2D !== 'undefined') {
    const vbHeight = Number(((1000 * canvas.height) / canvas.width).toFixed(2));
    ctx.globalCompositeOperation = isInvertedDarkPaper ? 'screen' : 'multiply';
    ctx.scale(canvas.width / 1000, canvas.height / vbHeight);

    for (const item of highlights) {
      ctx.fillStyle = item.color;
      ctx.globalAlpha = getHighlightOpacity(item.color, isInvertedDarkPaper);
      for (let idx = 0; idx < item.rects.length; idx += 1) {
        const path = new Path2D(
          buildHandHighlightPath(item.rects[idx], `${item.id}-${idx}`, vbHeight),
        );
        ctx.fill(path);
      }
    }
  }

  ctx.restore();
  return true;
}
