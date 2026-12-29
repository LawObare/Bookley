import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { AnnotationRecord, DarkPaperMode } from '@/db/schema';
import type { MarkupSubtool, ReaderTool } from './annotationUtils';
import {
  compositeHighlightsOnCanvas,
  supportsCanvas2dFilter,
  type HighlightCanvasPreview,
} from './highlightCanvas';
import { PageAnnotationLayer } from './PageAnnotationLayer';
import {
  getPaperBackdropColor,
  makePageBitmapKey,
  sharedPageBitmapCache,
  snapshotCanvasToCache,
} from './pageBitmapCache';
import {
  computeOptimalCanvasDpr,
  computePageDisplaySize,
  getDarkPaperFilter,
} from './readerUtils';

/**
 * Renders a PDF page onto an offscreen canvas at crisp resolution for WebGL curl textures.
 */
export async function renderPdfPageToCanvas(
  doc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  targetWidth: number,
  targetHeight: number,
  filter?: string,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const fitScale = Math.min(targetWidth / baseViewport.width, targetHeight / baseViewport.height);
  const outputScale = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale: Math.max(0.25, fitScale * outputScale) });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    page.cleanup();
    return canvas;
  }

  try {
    // Fill opaque paper backdrop before filter/render so transparent PDFs don't turn black
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (filter) {
      ctx.filter = filter;
    }
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  } finally {
    try {
      page.cleanup();
    } catch {
      // Ignore cleanup errors
    }
  }
  return canvas;
}

interface PdfPageCanvasProps {
  doc: pdfjsLib.PDFDocumentProxy;
  bookId: string;
  pageNumber: number;
  maxWidth?: number;
  maxHeight?: number;
  fillContainer?: boolean;
  fallbackRatio?: number;
  zoom?: number;
  isDark: boolean;
  darkPaperMode: DarkPaperMode;
  side?: 'left' | 'right' | 'single';
  isCompact?: boolean;
  isBookmarked?: boolean;
  disableTextSelection?: boolean;
  deferDetailRender?: boolean;
  annotations?: AnnotationRecord[];
  activeTool?: ReaderTool;
  markupSubtool?: MarkupSubtool;
  activeInkColor?: string;
  activeHighlightColor?: string;
  eraserRadius?: number;
  onAddAnnotation?: (record: AnnotationRecord) => void;
  onUpdateAnnotation?: (record: AnnotationRecord) => void;
  onDeleteAnnotation?: (id: string) => void;
  onApplyPageAnnotations?: (pageNumber: number, nextAnnotations: AnnotationRecord[]) => void;
}

export function PdfPageCanvas({
  doc,
  bookId,
  pageNumber,
  maxWidth = 600,
  maxHeight = 800,
  fillContainer = false,
  fallbackRatio,
  zoom = 1,
  isDark,
  darkPaperMode,
  side = 'single',
  isCompact = false,
  isBookmarked = false,
  disableTextSelection = false,
  deferDetailRender: _deferDetailRender = false,
  annotations = [],
  activeTool = 'read',
  markupSubtool = 'strike',
  activeInkColor = '#284283',
  activeHighlightColor = '#FFED29',
  eraserRadius = 20,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onApplyPageAnnotations,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [baseSize, setBaseSize] = useState<{ width: number; height: number } | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [isRendering, setIsRendering] = useState(true);
  const [highlightPreview, setHighlightPreview] = useState<HighlightCanvasPreview | null>(null);
  const [canvasRenderVersion, setCanvasRenderVersion] = useState(0);
  const [canvasFilterSupported, setCanvasFilterSupported] = useState(true);
  const renderedPageRef = useRef<number | null>(null);
  const lastRenderedKeyRef = useRef<string | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasKeyRef = useRef<string | null>(null);

  const filter = getDarkPaperFilter(isDark, darkPaperMode);
  const backdropColor = getPaperBackdropColor(isDark, darkPaperMode);
  const isInvertedDarkPaper = isDark && darkPaperMode === 'smart';
  const pageKey = makePageBitmapKey(bookId, pageNumber);

  const copyToBaseCanvas = (source: HTMLCanvasElement, key: string) => {
    const base = baseCanvasRef.current ?? document.createElement('canvas');
    baseCanvasRef.current = base;
    if (base.width !== source.width) base.width = source.width;
    if (base.height !== source.height) base.height = source.height;
    const baseCtx = base.getContext('2d');
    if (baseCtx) {
      baseCtx.globalCompositeOperation = 'source-over';
      baseCtx.globalAlpha = 1;
      baseCtx.drawImage(source, 0, 0);
    }
    baseCanvasKeyRef.current = key;
  };

  useEffect(() => {
    return () => {
      if (baseCanvasRef.current) {
        baseCanvasRef.current.width = 0;
        baseCanvasRef.current.height = 0;
        baseCanvasRef.current = null;
      }
      baseCanvasKeyRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!fillContainer) return;
    const el = wrapperRef.current;
    if (!el) return;
    let resizeTimer: number | null = null;
    const apply = (width: number, height: number) => {
      setContainerSize((prev) =>
        prev &&
        Math.abs(prev.width - width) < 1 &&
        Math.abs(prev.height - height) < 1
          ? prev
          : { width, height },
      );
    };
    const measure = (immediate: boolean) => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 10 || rect.height <= 10) return;
      if (immediate) {
        if (resizeTimer !== null) {
          window.clearTimeout(resizeTimer);
          resizeTimer = null;
        }
        apply(rect.width, rect.height);
      } else {
        if (resizeTimer !== null) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
          resizeTimer = null;
          apply(rect.width, rect.height);
        }, 140);
      }
    };
    measure(true);
    const ro = new ResizeObserver(() => measure(false));
    ro.observe(el);
    return () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      ro.disconnect();
    };
  }, [fillContainer]);

  const targetW = fillContainer ? containerSize?.width ?? 0 : maxWidth;
  const targetH = fillContainer ? containerSize?.height ?? 0 : maxHeight;

  // Synchronously paint cached page bitmap on frame 1 (zero dark flash on zoom/flip swaps)
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cached = sharedPageBitmapCache.get(pageKey);
    if (!cached || cached.width <= 0 || cached.height <= 0) return;
    const ctx = canvas.getContext('2d');
    setCanvasFilterSupported(supportsCanvas2dFilter(ctx));
    copyToBaseCanvas(cached, pageKey);
    const composited =
      baseCanvasRef.current &&
      compositeHighlightsOnCanvas({
        canvas,
        baseCanvas: baseCanvasRef.current,
        annotations,
        preview: highlightPreview,
        filter,
        isInvertedDarkPaper,
      });
    if (!composited) {
      canvas.width = cached.width;
      canvas.height = cached.height;
      if (ctx) {
        ctx.drawImage(cached, 0, 0);
      }
    }
    renderedPageRef.current = pageNumber;
    setIsRendering(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, pageNumber, pageKey]);

  useEffect(() => {
    if (targetW < 10 || targetH < 10) return;
    const nextKey = `${bookId}:${pageNumber}:${Math.round(targetW)}x${Math.round(targetH)}:${zoom}:${isCompact}`;
    if (lastRenderedKeyRef.current === nextKey) return;
    let cancelled = false;
    let completed = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let textLayerInstance: pdfjsLib.TextLayer | null = null;
    const selectionAbort = new AbortController();

    const renderPage = async () => {
      if (renderedPageRef.current !== pageNumber) {
        setIsRendering(true);
      }
      let scratchCanvas: HTMLCanvasElement | null = null;
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setBaseSize((prev) =>
          prev &&
          Math.abs(prev.width - baseViewport.width) <= 0.5 &&
          Math.abs(prev.height - baseViewport.height) <= 0.5
            ? prev
            : { width: baseViewport.width, height: baseViewport.height },
        );

        const fitScale = Math.min(targetW / baseViewport.width, targetH / baseViewport.height);
        const cssScale = Math.max(0.25, fitScale * (fillContainer ? 1 : zoom));
        const cssViewport = page.getViewport({ scale: cssScale });
        const outputScale = computeOptimalCanvasDpr(
          window.devicePixelRatio || 1,
          fillContainer ? 1 : zoom,
          isCompact,
        );
        const hiDpiViewport = page.getViewport({ scale: cssScale * outputScale });

        setDimensions({
          width: Math.floor(cssViewport.width),
          height: Math.floor(cssViewport.height),
        });

        const canvas = canvasRef.current;
        if (!canvas) return;

        // Render offscreen first, then blit atomically so zoom/page re-renders never flash white
        scratchCanvas = document.createElement('canvas');
        scratchCanvas.width = Math.max(1, Math.floor(hiDpiViewport.width));
        scratchCanvas.height = Math.max(1, Math.floor(hiDpiViewport.height));
        const scratchCtx = scratchCanvas.getContext('2d');
        if (!scratchCtx) return;

        scratchCtx.fillStyle = '#FFFFFF';
        scratchCtx.fillRect(0, 0, scratchCanvas.width, scratchCanvas.height);

        renderTask = page.render({
          canvas: scratchCanvas,
          canvasContext: scratchCtx,
          viewport: hiDpiViewport,
        });
        await renderTask.promise;
        if (cancelled) return;

        copyToBaseCanvas(scratchCanvas, pageKey);
        const ctx = canvas.getContext('2d');
        setCanvasFilterSupported(supportsCanvas2dFilter(ctx));
        const composited =
          baseCanvasRef.current &&
          compositeHighlightsOnCanvas({
            canvas,
            baseCanvas: baseCanvasRef.current,
            annotations,
            preview: highlightPreview,
            filter,
            isInvertedDarkPaper,
          });
        if (!composited) {
          canvas.width = scratchCanvas.width;
          canvas.height = scratchCanvas.height;
          if (ctx) {
            ctx.drawImage(scratchCanvas, 0, 0);
          }
        }
        snapshotCanvasToCache(pageKey, scratchCanvas);
        renderedPageRef.current = pageNumber;
        lastRenderedKeyRef.current = nextKey;
        completed = true;
        setCanvasRenderVersion((v) => v + 1);

        // Mount selectable text layer over the crisp canvas
        const container = textLayerRef.current;
        if (container) {
          container.innerHTML = '';
          container.style.setProperty('--total-scale-factor', String(cssViewport.scale));
          const textContent = await page.getTextContent();
          if (cancelled) return;
          textLayerInstance = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container,
            viewport: cssViewport,
          });
          await textLayerInstance.render();
          if (cancelled) return;

          const endOfContent = document.createElement('div');
          endOfContent.className = 'endOfContent';
          container.append(endOfContent);

          const clearSelecting = () => container.classList.remove('selecting');
          container.addEventListener(
            'mousedown',
            () => container.classList.add('selecting'),
            { signal: selectionAbort.signal },
          );
          window.addEventListener('pointerup', clearSelecting, { signal: selectionAbort.signal });
          window.addEventListener('blur', clearSelecting, { signal: selectionAbort.signal });
        }

        if (!cancelled) {
          setIsRendering(false);
        }
      } catch (error) {
        const name = (error as { name?: string })?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          setIsRendering(false);
        }
      } finally {
        if (scratchCanvas) {
          scratchCanvas.width = 0;
          scratchCanvas.height = 0;
          scratchCanvas = null;
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      if (!completed && lastRenderedKeyRef.current === nextKey) {
        lastRenderedKeyRef.current = null;
      }
      selectionAbort.abort();
      textLayerRef.current?.classList.remove('selecting');
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation race
      }
      try {
        textLayerInstance?.cancel();
      } catch {
        // Ignore cancellation race
      }
    };
  }, [doc, bookId, pageNumber, targetW, targetH, fillContainer, zoom, isCompact]);

  // Re-composite highlights directly on the canvas whenever annotations, previews, or dark paper change
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const base = baseCanvasRef.current;
    if (!canvas || !base || baseCanvasKeyRef.current !== pageKey) return;
    const ctx = canvas.getContext('2d');
    const filterOk = supportsCanvas2dFilter(ctx);
    setCanvasFilterSupported(filterOk);
    if (filter && !filterOk) return;
    compositeHighlightsOnCanvas({
      canvas,
      baseCanvas: base,
      annotations,
      preview: highlightPreview,
      filter,
      isInvertedDarkPaper,
    });
  }, [
    bookId,
    pageNumber,
    pageKey,
    annotations,
    highlightPreview,
    filter,
    isDark,
    darkPaperMode,
    isInvertedDarkPaper,
    canvasRenderVersion,
  ]);

  const canCompositeHighlights = (!filter || canvasFilterSupported) && typeof Path2D !== 'undefined';

  // Compute CSS dimensions synchronously on zoom/resize commit (using fallbackRatio on frame 1)
  const displayDimensions =
    computePageDisplaySize(baseSize, fallbackRatio, targetW, targetH, zoom, fillContainer) ??
    dimensions;

  const gutterStyle: CSSProperties =
    side === 'left'
      ? {
          backgroundImage: isDark
            ? 'linear-gradient(90deg, transparent 84%, rgba(0,0,0,0.22) 95%, rgba(0,0,0,0.46) 100%)'
            : 'linear-gradient(90deg, transparent 84%, rgba(35,26,29,0.03) 95%, rgba(35,26,29,0.11) 100%)',
        }
      : side === 'right'
        ? {
            backgroundImage: isDark
              ? 'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.16) 7%, transparent 18%)'
              : 'linear-gradient(90deg, rgba(35,26,29,0.11) 0%, rgba(35,26,29,0.03) 7%, transparent 18%)',
          }
        : {};

  const radiusClass =
    side === 'left'
      ? 'rounded-l-[3px]'
      : side === 'right'
        ? 'rounded-r-[3px]'
        : 'rounded-[3px]';

  return (
    <div
      ref={wrapperRef}
      className={`relative overflow-hidden ${
        fillContainer ? 'flex h-full w-full items-center justify-center' : `shrink-0 ${radiusClass}`
      }`}
      style={
        fillContainer
          ? { backgroundColor: backdropColor }
          : {
              backgroundColor: backdropColor,
              width: displayDimensions?.width ?? Math.max(160, Math.floor(maxWidth * 0.72)),
              height: displayDimensions?.height ?? Math.max(220, Math.floor(maxHeight * 0.92)),
            }
      }
      data-page-number={pageNumber}
    >
      <div
        className="relative"
        data-page-canvas={pageNumber}
        style={
          displayDimensions
            ? { width: displayDimensions.width, height: displayDimensions.height, isolation: 'isolate' }
            : { isolation: 'isolate' }
        }
      >
        {/* Rendered PDF page (kept true-to-color for illustrations in 'original' Dark Paper Mode) */}
        <canvas
          ref={canvasRef}
          className={`block transition-opacity duration-150 ${isRendering ? 'opacity-65' : ''}`}
          style={{
            ...(displayDimensions
              ? { width: displayDimensions.width, height: displayDimensions.height }
              : undefined),
            ...(!canCompositeHighlights && filter ? { filter } : undefined),
          }}
        />

        {/* Selectable transparent PDF text layer */}
        <div
          ref={textLayerRef}
          className={disableTextSelection ? 'textLayer no-select' : 'textLayer'}
          onPointerDown={(e) => {
            if (activeTool !== 'read' || e.pointerType !== 'mouse' || e.button !== 0) return;
            const target = e.target;
            const isOnTextSpan =
              target !== e.currentTarget &&
              target instanceof Element &&
              !target.classList.contains('endOfContent');
            const rect = e.currentTarget.getBoundingClientRect();
            const edgeZone = Math.min(44, rect.width * 0.09);
            const relX = e.clientX - rect.left;
            const nearOuterEdge = relX <= edgeZone || relX >= rect.width - edgeZone;
            if (isOnTextSpan || !nearOuterEdge) {
              e.stopPropagation();
            }
          }}
          style={
            disableTextSelection
              ? { pointerEvents: 'none', userSelect: 'none', WebkitUserSelect: 'none' }
              : activeTool === 'pen' || activeTool === 'note' || activeTool === 'eraser'
                ? { pointerEvents: 'none' }
                : undefined
          }
        />

        {/* Real-book hand-drawn annotations & Caveat Brush interlinear notes */}
        {displayDimensions && onAddAnnotation && onUpdateAnnotation && onDeleteAnnotation && (
          <PageAnnotationLayer
            key={pageNumber}
            bookId={bookId}
            pageNumber={pageNumber}
            width={displayDimensions.width}
            height={displayDimensions.height}
            annotations={annotations}
            activeTool={activeTool}
            markupSubtool={markupSubtool}
            activeInkColor={activeInkColor}
            activeHighlightColor={activeHighlightColor}
            eraserRadius={eraserRadius}
            isCompact={isCompact}
            isInvertedDarkPaper={isInvertedDarkPaper}
            highlightsRenderedOnCanvas={canCompositeHighlights}
            onHighlightPreviewChange={setHighlightPreview}
            onAddAnnotation={onAddAnnotation}
            onUpdateAnnotation={onUpdateAnnotation}
            onDeleteAnnotation={onDeleteAnnotation}
            onApplyPageAnnotations={onApplyPageAnnotations}
          />
        )}
      </div>

      {/* Physical spine gutter shading */}
      {!fillContainer && side !== 'single' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={gutterStyle}
        />
      )}

      {/* Notched Berry-Plum bookmark ribbon */}
      {isBookmarked && (
        <svg
          aria-hidden="true"
          viewBox="0 0 22 52"
          className="pointer-events-none absolute top-0 right-6 z-20 h-[44px] w-[20px] drop-shadow-sm"
        >
          <path d="M0 0 H22 V52 L11 42 L0 52 Z" fill="var(--primary)" />
        </svg>
      )}
    </div>
  );
}
