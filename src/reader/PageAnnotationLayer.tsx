import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, DotsSixVertical, Trash } from '@phosphor-icons/react';
import type { AnnotationRecord, NormalizedPoint, NormalizedRect, NotePayload } from '@/db/schema';
import {
  applyEraserSegment,
  buildHandArrowPath,
  buildHandCirclePath,
  buildHandHighlightPath,
  buildHandStrikePath,
  buildHandUnderlinePath,
  buildInkSvgPath,
  computeResizedNoteBox,
  computeScaledInkWidth,
  computeScaledNoteFontPx,
  deterministicNoteTilt,
  expandRangeToWholeWords,
  FOUNTAIN_INKS,
  getHighlightOpacity,
  getNoteFontFamily,
  getNoteFontOption,
  getPreferredNoteFont,
  getPreferredNoteSize,
  MIN_NOTE_WIDTH,
  normalizeDomRects,
  NOTE_FONTS,
  NOTE_SIZE_BASE_PX,
  NOTE_SIZES,
  setPreferredNoteFont,
  setPreferredNoteSize,
  type MarkupSubtool,
  type PixelRect,
  type ReaderTool,
} from './annotationUtils';
import {
  buildFreeformSweepRect,
  createTouchTextSession,
  type TouchTextSession,
  type VisualWordBox,
} from './touchTextSelect';
import type { HighlightCanvasPreview } from './highlightCanvas';

interface PageAnnotationLayerProps {
  bookId: string;
  pageNumber: number;
  width: number;
  height: number;
  annotations: AnnotationRecord[];
  activeTool: ReaderTool;
  markupSubtool: MarkupSubtool;
  activeInkColor: string;
  activeHighlightColor: string;
  eraserRadius?: number;
  isCompact?: boolean;
  isInvertedDarkPaper?: boolean;
  highlightsRenderedOnCanvas?: boolean;
  onHighlightPreviewChange?: (preview: HighlightCanvasPreview | null) => void;
  onAddAnnotation: (record: AnnotationRecord) => void;
  onUpdateAnnotation: (record: AnnotationRecord) => void;
  onDeleteAnnotation: (id: string) => void;
  onApplyPageAnnotations?: (pageNumber: number, nextAnnotations: AnnotationRecord[]) => void;
}

const EDITOR_WIDTH = 340;
const EDITOR_HEIGHT_EST = 248;

export function PageAnnotationLayer({
  bookId,
  pageNumber,
  width,
  height,
  annotations,
  activeTool,
  markupSubtool,
  activeInkColor,
  activeHighlightColor,
  eraserRadius = 20,
  isCompact = false,
  isInvertedDarkPaper = false,
  highlightsRenderedOnCanvas = false,
  onHighlightPreviewChange,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onApplyPageAnnotations,
}: PageAnnotationLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [draftNoteText, setDraftNoteText] = useState('');
  const draftTextRef = useRef('');
  const [editorCoords, setEditorCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [mobileComposerStyle, setMobileComposerStyle] = useState<{
    bottom: number;
    maxHeight: number;
  } | null>(null);
  const editorOpenedAtRef = useRef(0);
  const [liveStroke, setLiveStroke] = useState<NormalizedPoint[] | null>(null);
  const [liveTextMarkup, setLiveTextMarkup] = useState<{
    kind: 'highlight' | MarkupSubtool;
    rects: NormalizedRect[];
    text: string;
  } | null>(null);
  const liveTextMarkupRef = useRef<{
    kind: 'highlight' | MarkupSubtool;
    rects: NormalizedRect[];
    text: string;
  } | null>(null);
  const touchSweepRef = useRef<{
    pointerId: number;
    session: TouchTextSession;
    anchor: VisualWordBox | null;
    startX: number;
    startY: number;
    moved: boolean;
    rafId: number | null;
    pendingPoint: { x: number; y: number } | null;
  } | null>(null);
  const noteTapRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    normX: number;
    normY: number;
  } | null>(null);
  const activePointersRef = useRef<Set<number>>(new Set());
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const [noteCursor, setNoteCursor] = useState<{ x: number; y: number } | null>(null);
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);
  const [isErasing, setIsErasing] = useState(false);
  const [isHoverHit, setIsHoverHit] = useState(false);
  const [eraserTrail, setEraserTrail] = useState<Array<{ x: number; y: number }>>([]);
  const [erasePreview, setErasePreview] = useState<AnnotationRecord[] | null>(null);
  const isErasingRef = useRef(false);
  const erasePreviewRef = useRef<AnnotationRecord[] | null>(null);
  const eraseChangedRef = useRef(false);
  const pendingEraseCommitRef = useRef(false);
  const lastErasePtRef = useRef<{ x: number; y: number } | null>(null);
  const noteRectsRef = useRef<Map<string, PixelRect>>(new Map());
  const hoverCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trailClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverHitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onApplyPageAnnotationsRef = useRef(onApplyPageAnnotations);
  onApplyPageAnnotationsRef.current = onApplyPageAnnotations;
  const pageNumberRef = useRef(pageNumber);
  pageNumberRef.current = pageNumber;
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const onUpdateAnnotationRef = useRef(onUpdateAnnotation);
  onUpdateAnnotationRef.current = onUpdateAnnotation;
  const dragPosRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const pendingDragCommitRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const [resizeBox, setResizeBox] = useState<{ id: string; x: number; width: number } | null>(null);
  const [anchoredNoteBounds, setAnchoredNoteBounds] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const resizeBoxRef = useRef<{ id: string; x: number; width: number } | null>(null);
  const pendingResizeCommitRef = useRef<{ id: string; x: number; width: number } | null>(null);
  const resizingNoteRef = useRef<{
    id: string;
    pointerId: number;
    edge: 'left' | 'right';
    startX: number;
    origX: number;
    origWidth: number;
  } | null>(null);
  const draggingNoteRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    fromPaper?: boolean;
    isTouch?: boolean;
    moved?: boolean;
  } | null>(null);

  const selectedNote = annotations.find((a) => a.id === selectedNoteId) ?? null;

  const setDraft = useCallback((value: string) => {
    draftTextRef.current = value;
    setDraftNoteText(value);
  }, []);

  const openNoteEditor = useCallback(
    (id: string, initialText: string) => {
      editorOpenedAtRef.current = performance.now();
      setSelectedNoteId(id);
      setDraft(initialText);
    },
    [setDraft],
  );

  const cancelTouchSweep = useCallback(() => {
    if (touchSweepRef.current?.rafId !== null && touchSweepRef.current?.rafId !== undefined) {
      cancelAnimationFrame(touchSweepRef.current.rafId);
    }
    touchSweepRef.current = null;
    liveTextMarkupRef.current = null;
    setLiveTextMarkup(null);
  }, []);

  // Cancel active touch sweep, note tap, or ink stroke immediately when a second finger touches down
  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        cancelTouchSweep();
        noteTapRef.current = null;
        setLiveStroke(null);
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        activePointersRef.current.clear();
      }
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [cancelTouchSweep]);

  const measureNoteRects = useCallback(() => {
    const measuredNotes = new Map<string, PixelRect>();
    const layer = layerRef.current;
    if (layer) {
      const layerRect = layer.getBoundingClientRect();
      layer.querySelectorAll<HTMLElement>('[data-note-id]').forEach((el) => {
        const noteId = el.dataset.noteId;
        if (!noteId) return;
        const r = el.getBoundingClientRect();
        measuredNotes.set(noteId, {
          x: r.left - layerRect.left,
          y: r.top - layerRect.top,
          width: r.width,
          height: r.height,
        });
      });
    }
    noteRectsRef.current = measuredNotes;
  }, []);

  const flushPendingErase = useCallback(() => {
    if (hoverCommitTimerRef.current !== null) {
      clearTimeout(hoverCommitTimerRef.current);
      hoverCommitTimerRef.current = null;
    }
    if (eraseChangedRef.current && erasePreviewRef.current && onApplyPageAnnotationsRef.current) {
      pendingEraseCommitRef.current = true;
      eraseChangedRef.current = false;
      onApplyPageAnnotationsRef.current(pageNumberRef.current, erasePreviewRef.current);
    } else if (!isErasingRef.current && !pendingEraseCommitRef.current) {
      erasePreviewRef.current = null;
      setErasePreview(null);
    }
  }, []);

  const commitAndCloseSelectedNote = useCallback(() => {
    if (!selectedNoteId) return;
    const note = annotations.find((a) => a.id === selectedNoteId);
    const currentText = draftTextRef.current;
    const trimmed = currentText.trim();
    if (note && note.payload.kind === 'note') {
      if (!trimmed) {
        onDeleteAnnotation(note.id);
      } else if (currentText !== note.payload.text) {
        onUpdateAnnotation({
          ...note,
          payload: { ...note.payload, text: currentText },
          updatedAt: new Date().toISOString(),
        });
      }
    }
    setSelectedNoteId(null);
    setDraft('');
  }, [selectedNoteId, annotations, onDeleteAnnotation, onUpdateAnnotation, setDraft]);

  // Keep local draft synced only when switching to a different note
  useEffect(() => {
    if (selectedNote && selectedNote.payload.kind === 'note') {
      setDraft(selectedNote.payload.text);
    }
  }, [selectedNoteId]);

  useEffect(() => {
    if (activeTool !== 'note' && activeTool !== 'read' && selectedNoteId) {
      commitAndCloseSelectedNote();
    }
    if (activeTool !== 'note') {
      setNoteCursor(null);
    }
    if (activeTool !== 'highlight' && activeTool !== 'markup') {
      cancelTouchSweep();
    }
    if (activeTool !== 'eraser') {
      flushPendingErase();
      if (trailClearTimerRef.current !== null) {
        clearTimeout(trailClearTimerRef.current);
        trailClearTimerRef.current = null;
      }
      if (hoverHitTimerRef.current !== null) {
        clearTimeout(hoverHitTimerRef.current);
        hoverHitTimerRef.current = null;
      }
      setEraserCursor(null);
      setIsErasing(false);
      isErasingRef.current = false;
      setIsHoverHit(false);
      setEraserTrail([]);
      lastErasePtRef.current = null;
      if (!pendingEraseCommitRef.current) {
        erasePreviewRef.current = null;
        setErasePreview(null);
      }
    }
  }, [activeTool, flushPendingErase, cancelTouchSweep]);

  useEffect(() => {
    cancelTouchSweep();
  }, [markupSubtool, cancelTouchSweep]);

  // Clear local erase preview once the committed Dexie snapshot arrives (no 1-frame flash)
  // or when annotations update externally with no uncommitted hover erases pending.
  useEffect(() => {
    if (pendingEraseCommitRef.current) {
      pendingEraseCommitRef.current = false;
      if (!eraseChangedRef.current && !isErasingRef.current) {
        erasePreviewRef.current = null;
        setErasePreview(null);
      }
    } else if (!eraseChangedRef.current && !isErasingRef.current && erasePreviewRef.current) {
      erasePreviewRef.current = null;
      setErasePreview(null);
    }

    // Clear drag preview only once Dexie delivers the committed position (zero snap-back flash)
    const pendingDrag = pendingDragCommitRef.current;
    if (pendingDrag) {
      const committed = annotations.find((a) => a.id === pendingDrag.id);
      const isSynced =
        !committed ||
        (committed.payload.kind === 'note' &&
          Math.abs(committed.payload.x - pendingDrag.x) < 1e-6 &&
          Math.abs(committed.payload.y - pendingDrag.y) < 1e-6);
      if (isSynced) {
        pendingDragCommitRef.current = null;
        if (!draggingNoteRef.current) {
          dragPosRef.current = null;
          setDragPos(null);
        }
      }
    }

    // Clear resize preview once Dexie delivers the committed box (zero snap-back flash)
    const pendingResize = pendingResizeCommitRef.current;
    if (pendingResize) {
      const committed = annotations.find((a) => a.id === pendingResize.id);
      const isSynced =
        !committed ||
        (committed.payload.kind === 'note' &&
          Math.abs(committed.payload.x - pendingResize.x) < 1e-3 &&
          committed.payload.width !== undefined &&
          Math.abs(committed.payload.width - pendingResize.width) < 1e-3);
      if (isSynced) {
        pendingResizeCommitRef.current = null;
        if (!resizingNoteRef.current) {
          resizeBoxRef.current = null;
          setResizeBox(null);
        }
      }
    }
  }, [annotations]);

  // Flush any pending debounced hover-erase commit and clear timers/rAF on unmount
  useEffect(() => {
    return () => {
      flushPendingErase();
      if (touchSweepRef.current?.rafId !== null && touchSweepRef.current?.rafId !== undefined) {
        cancelAnimationFrame(touchSweepRef.current.rafId);
      }
      if (trailClearTimerRef.current !== null) {
        clearTimeout(trailClearTimerRef.current);
        trailClearTimerRef.current = null;
      }
      if (hoverHitTimerRef.current !== null) {
        clearTimeout(hoverHitTimerRef.current);
        hoverHitTimerRef.current = null;
      }
    };
  }, [flushPendingErase]);

  // Compute viewport- and soft-keyboard-clamped coordinates for the portaled note editor box
  useLayoutEffect(() => {
    if (!selectedNote || selectedNote.payload.kind !== 'note' || !layerRef.current) {
      setEditorCoords(null);
      setMobileComposerStyle(null);
      return;
    }
    const payload = selectedNote.payload;
    const displayX = dragPos?.id === selectedNote.id ? dragPos.x : payload.x;
    const displayY = dragPos?.id === selectedNote.id ? dragPos.y : payload.y;

    const updateCoords = () => {
      const vv = window.visualViewport;
      const vvWidth = vv?.width ?? window.innerWidth;
      const vvHeight = vv?.height ?? window.innerHeight;
      const vvTop = vv?.offsetTop ?? 0;

      if (isCompact) {
        const bottom = Math.max(8, Math.round(window.innerHeight - (vvTop + vvHeight) + 8));
        const maxHeight = Math.max(180, Math.min(310, Math.floor(vvHeight - 16)));
        setMobileComposerStyle({ bottom, maxHeight });
        setEditorCoords(null);
        return;
      }

      const layer = layerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      const w = Math.max(220, Math.min(EDITOR_WIDTH, vvWidth - 24));
      const rawLeft = rect.left + displayX * rect.width;
      const rawTop = rect.top + displayY * rect.height;
      const estH = editorRef.current?.offsetHeight ?? EDITOR_HEIGHT_EST;
      const left = Math.max(12, Math.min(rawLeft, vvWidth - w - 12));
      const preferredTop = rawTop + 14;
      const minTop = vvTop + 8;
      const maxTop = Math.max(minTop, vvTop + vvHeight - estH - 8);
      const top =
        preferredTop + estH <= vvTop + vvHeight - 8
          ? Math.max(minTop, preferredTop)
          : Math.min(maxTop, Math.max(minTop, rawTop - estH - 10));
      setEditorCoords({ top, left, width: w });
      setMobileComposerStyle(null);
    };

    updateCoords();
    const vv = window.visualViewport;
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    vv?.addEventListener('resize', updateCoords);
    vv?.addEventListener('scroll', updateCoords);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
      vv?.removeEventListener('resize', updateCoords);
      vv?.removeEventListener('scroll', updateCoords);
    };
  }, [selectedNote, dragPos, width, height, isCompact]);

  // Measure actual rendered note dimensions so linked arrows stop cleanly outside note text
  useLayoutEffect(() => {
    const anchored = annotations.filter(
      (ann) => ann.payload.kind === 'note' && Boolean(ann.payload.anchorRect),
    );
    if (anchored.length === 0) {
      setAnchoredNoteBounds((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const layer = layerRef.current;
    if (!layer) return;
    const layerRect = layer.getBoundingClientRect();
    if (layerRect.width <= 0 || layerRect.height <= 0) return;

    const next: Record<string, { width: number; height: number }> = {};
    for (const ann of anchored) {
      const el = layer.querySelector<HTMLElement>(`[data-note-id="${ann.id}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        next[ann.id] = {
          width: r.width / layerRect.width,
          height: r.height / layerRect.height,
        };
      }
    }

    setAnchoredNoteBounds((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length !== nextKeys.length) return next;
      for (const k of nextKeys) {
        const p = prev[k];
        const n = next[k];
        if (!p || Math.abs(p.width - n.width) > 0.002 || Math.abs(p.height - n.height) > 0.002) {
          return next;
        }
      }
      return prev;
    });
  }, [annotations, width, height, resizeBox]);

  // Sync live eraser and touch-sweep highlight previews to the Canvas 2D compositor
  useLayoutEffect(() => {
    if (!onHighlightPreviewChange) return;
    if (erasePreview === null && liveTextMarkup?.kind !== 'highlight') {
      onHighlightPreviewChange(null);
      return;
    }
    onHighlightPreviewChange({
      overrideAnnotations: erasePreview ?? undefined,
      liveRects: liveTextMarkup?.kind === 'highlight' ? liveTextMarkup.rects : undefined,
      liveColor: liveTextMarkup?.kind === 'highlight' ? activeHighlightColor : undefined,
    });
  }, [erasePreview, liveTextMarkup, activeHighlightColor, onHighlightPreviewChange]);

  useLayoutEffect(() => {
    if (!onHighlightPreviewChange) return;
    return () => {
      onHighlightPreviewChange(null);
    };
  }, [onHighlightPreviewChange]);

  // Listen for desktop mouse text selection completion in highlight/markup modes.
  // Touch users sweep directly over text with live preview via handleLayerPointer*.
  useEffect(() => {
    if (activeTool !== 'highlight' && activeTool !== 'markup') return;

    const handleSelectionEnd = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const layer = layerRef.current;
      if (!layer) return;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      const container = layer.parentElement;
      if (!container) return;
      const inContainer =
        container.contains(range.commonAncestorContainer) || range.intersectsNode(container);
      if (!inContainer) return;

      const textLayer = container.querySelector('.textLayer') ?? container;
      const snappedRange = expandRangeToWholeWords(range, textLayer);
      const text = snappedRange.toString().trim();
      if (!text) return;

      const rects = normalizeDomRects(snappedRange.getClientRects(), layer.getBoundingClientRect());
      if (rects.length === 0) return;

      const now = new Date().toISOString();
      const kind = activeTool === 'highlight' ? 'highlight' : markupSubtool;
      const record: AnnotationRecord = {
        id: crypto.randomUUID(),
        bookId,
        pageNumber,
        kind,
        color: activeTool === 'highlight' ? activeHighlightColor : activeInkColor,
        payload: {
          kind,
          rects,
          text,
        },
        createdAt: now,
        updatedAt: now,
      };
      onAddAnnotation(record);
      selection.removeAllRanges();
    };

    window.addEventListener('pointerup', handleSelectionEnd);
    return () => window.removeEventListener('pointerup', handleSelectionEnd);
  }, [
    activeTool,
    markupSubtool,
    activeHighlightColor,
    activeInkColor,
    bookId,
    pageNumber,
    onAddAnnotation,
  ]);

  const toNormalizedPoint = (event: ReactPointerEvent<HTMLDivElement>): NormalizedPoint | null => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
      pressure: event.pressure > 0 ? event.pressure : undefined,
    };
  };

  const toLocalPixelPoint = (
    event: ReactPointerEvent<HTMLDivElement>,
  ): { x: number; y: number } | null => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
    };
  };

  const isDirectTouchMarkup = isCompact && (activeTool === 'highlight' || activeTool === 'markup');

  const handleLayerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') {
      activePointersRef.current.add(event.pointerId);
      if (activePointersRef.current.size >= 2) {
        cancelTouchSweep();
        noteTapRef.current = null;
        setLiveStroke(null);
        return;
      }
    }

    if (isDirectTouchMarkup && event.pointerType !== 'mouse') {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const layer = layerRef.current;
      if (!layer) return;
      const layerRect = layer.getBoundingClientRect();
      const textLayer = layer.parentElement?.querySelector('.textLayer') ?? null;
      const session = createTouchTextSession(textLayer, layerRect);
      const anchor =
        session.spanCount > 0
          ? session.resolveWordAtPoint(event.clientX, event.clientY, true)
          : null;
      touchSweepRef.current = {
        pointerId: event.pointerId,
        session,
        anchor,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        rafId: null,
        pendingPoint: null,
      };
      if (anchor) {
        const sel = session.buildSelection(anchor, anchor, layerRect);
        if (sel && sel.rects.length > 0) {
          const kind: 'highlight' | MarkupSubtool =
            activeTool === 'highlight' ? 'highlight' : markupSubtool;
          const preview = { kind, rects: sel.rects, text: sel.text };
          liveTextMarkupRef.current = preview;
          setLiveTextMarkup(preview);
        }
      }
      return;
    }

    if (activeTool === 'eraser') {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const pt = toLocalPixelPoint(event);
      if (!pt) return;

      if (hoverCommitTimerRef.current !== null) {
        clearTimeout(hoverCommitTimerRef.current);
        hoverCommitTimerRef.current = null;
      }
      if (!erasePreviewRef.current) {
        measureNoteRects();
        erasePreviewRef.current = annotations;
      }

      setEraserCursor(pt);
      setIsErasing(true);
      isErasingRef.current = true;
      setEraserTrail([pt]);
      lastErasePtRef.current = pt;

      const res = applyEraserSegment(
        erasePreviewRef.current,
        pt.x,
        pt.y,
        pt.x,
        pt.y,
        eraserRadius,
        width,
        height,
        noteRectsRef.current,
      );
      if (res.changed) {
        eraseChangedRef.current = true;
        erasePreviewRef.current = res.next;
        setErasePreview(res.next);
      }
      return;
    }

    if (activeTool === 'pen') {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const pt = toNormalizedPoint(event);
      if (pt) setLiveStroke([pt]);
      return;
    }

    if (activeTool === 'note') {
      if (event.target !== event.currentTarget) return;
      event.stopPropagation();
      if (selectedNoteId) {
        commitAndCloseSelectedNote();
        return;
      }
      const pt = toNormalizedPoint(event);
      if (!pt) return;
      noteTapRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        normX: pt.x,
        normY: pt.y,
      };
      return;
    }

    if (activeTool === 'read' && event.target === event.currentTarget && selectedNoteId) {
      commitAndCloseSelectedNote();
    }
  };

  const handleLayerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const sweep = touchSweepRef.current;
    if (sweep && sweep.pointerId === event.pointerId) {
      event.preventDefault();
      if (Math.hypot(event.clientX - sweep.startX, event.clientY - sweep.startY) >= 4) {
        sweep.moved = true;
      }
      sweep.pendingPoint = { x: event.clientX, y: event.clientY };
      if (sweep.rafId === null) {
        const kind: 'highlight' | MarkupSubtool =
          activeTool === 'highlight' ? 'highlight' : markupSubtool;
        sweep.rafId = requestAnimationFrame(() => {
          const active = touchSweepRef.current;
          if (!active || active !== sweep) return;
          active.rafId = null;
          const pt = active.pendingPoint;
          const layer = layerRef.current;
          if (!pt || !layer) return;
          const liveRect = layer.getBoundingClientRect();
          if (active.session.spanCount > 0) {
            const hit = active.session.resolveWordAtPoint(pt.x, pt.y, false);
            if (!active.anchor && hit) {
              active.anchor = hit;
            }
            if (active.anchor && hit) {
              const sel = active.session.buildSelection(active.anchor, hit, liveRect);
              if (sel && sel.rects.length > 0) {
                const preview = { kind, rects: sel.rects, text: sel.text };
                liveTextMarkupRef.current = preview;
                setLiveTextMarkup(preview);
              }
            }
          } else {
            const rect = buildFreeformSweepRect(
              active.startX,
              active.startY,
              pt.x,
              pt.y,
              liveRect,
            );
            if (rect) {
              const preview = { kind, rects: [rect], text: '' };
              liveTextMarkupRef.current = preview;
              setLiveTextMarkup(preview);
            }
          }
        });
      }
      return;
    }

    if (noteTapRef.current?.pointerId === event.pointerId) {
      if (
        Math.hypot(
          event.clientX - noteTapRef.current.startX,
          event.clientY - noteTapRef.current.startY,
        ) > 12
      ) {
        noteTapRef.current = null;
      }
    }

    if (activeTool === 'eraser') {
      const pt = toLocalPixelPoint(event);
      if (!pt) return;
      setEraserCursor(pt);

      const shouldErase = event.pointerType === 'mouse' || isErasingRef.current;
      if (!shouldErase) return;

      if (isErasingRef.current) {
        event.preventDefault();
      }
      if (!erasePreviewRef.current) {
        measureNoteRects();
        erasePreviewRef.current = annotations;
      }

      const prev = lastErasePtRef.current ?? pt;
      lastErasePtRef.current = pt;
      setEraserTrail((trail) => [...trail.slice(-8), pt]);

      if (!isErasingRef.current) {
        if (trailClearTimerRef.current !== null) {
          clearTimeout(trailClearTimerRef.current);
        }
        trailClearTimerRef.current = setTimeout(() => {
          trailClearTimerRef.current = null;
          setEraserTrail([]);
        }, 140);
      }

      const res = applyEraserSegment(
        erasePreviewRef.current,
        prev.x,
        prev.y,
        pt.x,
        pt.y,
        eraserRadius,
        width,
        height,
        noteRectsRef.current,
      );
      if (res.changed) {
        eraseChangedRef.current = true;
        erasePreviewRef.current = res.next;
        setErasePreview(res.next);
        setIsHoverHit(true);
        if (hoverHitTimerRef.current !== null) {
          clearTimeout(hoverHitTimerRef.current);
        }
        hoverHitTimerRef.current = setTimeout(() => {
          hoverHitTimerRef.current = null;
          setIsHoverHit(false);
        }, 180);

        if (!isErasingRef.current) {
          if (hoverCommitTimerRef.current !== null) {
            clearTimeout(hoverCommitTimerRef.current);
          }
          hoverCommitTimerRef.current = setTimeout(() => {
            flushPendingErase();
          }, 350);
        }
      }
      return;
    }

    if (activeTool === 'note') {
      if (event.target instanceof Element && event.target.closest('[data-note-id]')) {
        setNoteCursor(null);
        return;
      }
      const pt = toNormalizedPoint(event);
      if (pt) {
        setNoteCursor({
          x: Math.min(0.84, Math.max(0.02, pt.x)),
          y: Math.min(0.88, Math.max(0.02, pt.y)),
        });
      }
      return;
    }

    if (activeTool === 'pen' && liveStroke) {
      event.preventDefault();
      const pt = toNormalizedPoint(event);
      if (pt) {
        setLiveStroke((prev) => (prev ? [...prev, pt] : [pt]));
      }
    }
  };

  const handleLayerPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') {
      activePointersRef.current.delete(event.pointerId);
    }

    const sweep = touchSweepRef.current;
    if (sweep && sweep.pointerId === event.pointerId) {
      event.stopPropagation();
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture release error
      }
      if (sweep.rafId !== null) {
        cancelAnimationFrame(sweep.rafId);
        sweep.rafId = null;
      }
      const lastPt = sweep.pendingPoint;
      const layer = layerRef.current;
      if (lastPt && layer && sweep.session.spanCount > 0) {
        const liveRect = layer.getBoundingClientRect();
        const hit = sweep.session.resolveWordAtPoint(lastPt.x, lastPt.y, false);
        if (!sweep.anchor && hit) sweep.anchor = hit;
        if (sweep.anchor && hit) {
          const sel = sweep.session.buildSelection(sweep.anchor, hit, liveRect);
          if (sel && sel.rects.length > 0) {
            const kind: 'highlight' | MarkupSubtool =
              activeTool === 'highlight' ? 'highlight' : markupSubtool;
            liveTextMarkupRef.current = { kind, rects: sel.rects, text: sel.text };
          }
        }
      }
      touchSweepRef.current = null;
      const preview = liveTextMarkupRef.current;
      liveTextMarkupRef.current = null;
      setLiveTextMarkup(null);
      if (preview && preview.rects.length > 0) {
        const now = new Date().toISOString();
        onAddAnnotation({
          id: crypto.randomUUID(),
          bookId,
          pageNumber,
          kind: preview.kind,
          color: preview.kind === 'highlight' ? activeHighlightColor : activeInkColor,
          payload: {
            kind: preview.kind,
            rects: preview.rects,
            text: preview.text,
          },
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    if (noteTapRef.current?.pointerId === event.pointerId) {
      const tap = noteTapRef.current;
      noteTapRef.current = null;
      if (activePointersRef.current.size === 0) {
        event.stopPropagation();
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        onAddAnnotation({
          id,
          bookId,
          pageNumber,
          kind: 'note',
          color: activeInkColor,
          payload: {
            kind: 'note',
            x: Math.min(0.84, Math.max(0.02, tap.normX)),
            y: Math.min(0.88, Math.max(0.02, tap.normY)),
            size: getPreferredNoteSize(),
            font: getPreferredNoteFont(),
            tiltDeg: deterministicNoteTilt(id),
            text: '',
          },
          createdAt: now,
          updatedAt: now,
        });
        openNoteEditor(id, '');
      }
      return;
    }

    if (activeTool === 'eraser' && isErasingRef.current) {
      event.stopPropagation();
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture release error
      }
      setIsErasing(false);
      isErasingRef.current = false;
      setIsHoverHit(false);
      setEraserTrail([]);
      lastErasePtRef.current = null;
      flushPendingErase();
      if (event.pointerType !== 'mouse') {
        setEraserCursor(null);
      }
      return;
    }

    if (activeTool === 'pen' && liveStroke) {
      event.stopPropagation();
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture release error
      }
      if (liveStroke.length >= 2) {
        const now = new Date().toISOString();
        onAddAnnotation({
          id: crypto.randomUUID(),
          bookId,
          pageNumber,
          kind: 'ink',
          color: activeInkColor,
          payload: {
            kind: 'ink',
            points: liveStroke,
            strokeWidth: 3.6,
          },
          createdAt: now,
          updatedAt: now,
        });
      }
      setLiveStroke(null);
    }
  };

  const handleLayerPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') {
      activePointersRef.current.delete(event.pointerId);
    }
    if (noteTapRef.current?.pointerId === event.pointerId) {
      noteTapRef.current = null;
    }
    if (touchSweepRef.current?.pointerId === event.pointerId) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture release error
      }
      cancelTouchSweep();
      return;
    }
    if (liveStroke) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture release error
      }
      setLiveStroke(null);
      return;
    }
    if (activeTool === 'eraser' && isErasingRef.current) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore capture release error
      }
      setIsErasing(false);
      isErasingRef.current = false;
      setIsHoverHit(false);
      setEraserTrail([]);
      lastErasePtRef.current = null;
      flushPendingErase();
      if (event.pointerType !== 'mouse') {
        setEraserCursor(null);
      }
    }
  };

  // Global pointermove/pointerup/pointercancel listener while dragging a note from paper or editor
  useEffect(() => {
    const computeNormalizedPos = (
      clientX: number,
      clientY: number,
      drag: { startX: number; startY: number; origX: number; origY: number },
    ): { x: number; y: number } | null => {
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: Math.max(0.01, Math.min(0.95, drag.origX + (clientX - drag.startX) / rect.width)),
        y: Math.max(0.01, Math.min(0.96, drag.origY + (clientY - drag.startY) / rect.height)),
      };
    };

    const onMove = (e: PointerEvent) => {
      const resize = resizingNoteRef.current;
      if (resize && e.pointerId === resize.pointerId) {
        const rect = layerRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        const deltaNormX = (e.clientX - resize.startX) / rect.width;
        const nextBox = computeResizedNoteBox(resize.edge, resize.origX, resize.origWidth, deltaNormX);
        const next = { id: resize.id, ...nextBox };
        resizeBoxRef.current = next;
        setResizeBox(next);
        return;
      }

      const drag = draggingNoteRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      const rawDx = e.clientX - drag.startX;
      const rawDy = e.clientY - drag.startY;
      if (drag.fromPaper && !drag.moved) {
        const threshold = drag.isTouch ? 12 : 4;
        if (Math.hypot(rawDx, rawDy) < threshold) return;
        drag.moved = true;
        // Rebase start coords so movement starts smoothly from 0px without a threshold jump
        drag.startX = e.clientX;
        drag.startY = e.clientY;
        const initial = { id: drag.id, x: drag.origX, y: drag.origY };
        dragPosRef.current = initial;
        setDragPos(initial);
        return;
      }
      const pos = computeNormalizedPos(e.clientX, e.clientY, drag);
      if (!pos) return;
      const next = { id: drag.id, x: pos.x, y: pos.y };
      dragPosRef.current = next;
      setDragPos(next);
    };

    const onUp = (e: PointerEvent) => {
      const resize = resizingNoteRef.current;
      if (resize && e.pointerId === resize.pointerId) {
        resizingNoteRef.current = null;
        const rect = layerRef.current?.getBoundingClientRect();
        const finalBox =
          rect && rect.width > 0
            ? computeResizedNoteBox(
                resize.edge,
                resize.origX,
                resize.origWidth,
                (e.clientX - resize.startX) / rect.width,
              )
            : resizeBoxRef.current?.id === resize.id
              ? { x: resizeBoxRef.current.x, width: resizeBoxRef.current.width }
              : null;
        if (finalBox) {
          const target = annotationsRef.current.find((a) => a.id === resize.id);
          if (target && target.payload.kind === 'note') {
            const committed = { id: resize.id, x: finalBox.x, width: finalBox.width };
            resizeBoxRef.current = committed;
            pendingResizeCommitRef.current = committed;
            setResizeBox(committed);
            onUpdateAnnotationRef.current({
              ...target,
              payload: { ...target.payload, x: finalBox.x, width: finalBox.width },
              updatedAt: new Date().toISOString(),
            });
            return;
          }
        }
        resizeBoxRef.current = null;
        setResizeBox(null);
        return;
      }

      const drag = draggingNoteRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      draggingNoteRef.current = null;
      if (drag.fromPaper && !drag.moved) {
        dragPosRef.current = null;
        setDragPos(null);
        const target = annotationsRef.current.find((a) => a.id === drag.id);
        if (target && target.payload.kind === 'note') {
          openNoteEditor(target.id, target.payload.text);
        }
        return;
      }
      const exactPos = computeNormalizedPos(e.clientX, e.clientY, drag);
      const latest = exactPos
        ? { id: drag.id, x: exactPos.x, y: exactPos.y }
        : dragPosRef.current?.id === drag.id
          ? dragPosRef.current
          : null;
      if (
        latest &&
        (Math.abs(latest.x - drag.origX) > 1e-6 || Math.abs(latest.y - drag.origY) > 1e-6)
      ) {
        const target = annotationsRef.current.find((a) => a.id === drag.id);
        if (target && target.payload.kind === 'note') {
          dragPosRef.current = latest;
          pendingDragCommitRef.current = latest;
          setDragPos(latest);
          onUpdateAnnotationRef.current({
            ...target,
            payload: { ...target.payload, x: latest.x, y: latest.y },
            updatedAt: new Date().toISOString(),
          });
          return;
        }
      }
      dragPosRef.current = null;
      setDragPos(null);
    };

    const onCancel = (e: PointerEvent) => {
      const resize = resizingNoteRef.current;
      if (resize && e.pointerId === resize.pointerId) {
        resizingNoteRef.current = null;
        resizeBoxRef.current = null;
        pendingResizeCommitRef.current = null;
        setResizeBox(null);
        return;
      }

      const drag = draggingNoteRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      draggingNoteRef.current = null;
      dragPosRef.current = null;
      pendingDragCommitRef.current = null;
      setDragPos(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [openNoteEditor]);

  const commitNotePatch = (record: AnnotationRecord, patch: Partial<NotePayload>, color?: string) => {
    if (record.payload.kind !== 'note') return;
    onUpdateAnnotation({
      ...record,
      color: color ?? record.color,
      payload: {
        ...record.payload,
        ...patch,
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const capturesLayerPointer =
    activeTool === 'pen' ||
    activeTool === 'note' ||
    activeTool === 'eraser' ||
    isDirectTouchMarkup;
  const cursorClass =
    activeTool === 'pen'
      ? 'cursor-crosshair'
      : activeTool === 'note'
        ? 'cursor-text'
        : activeTool === 'eraser'
          ? 'cursor-none'
          : '';

  const renderedAnnotations = erasePreview ?? annotations;
  const vbHeight = width > 0 && height > 0 ? Number(((1000 * height) / width).toFixed(2)) : 1000;

  const selectedPayload =
    selectedNote && selectedNote.payload.kind === 'note' ? selectedNote.payload : null;
  const eraserPressed = isErasing || isHoverHit;

  return (
    <div
      ref={layerRef}
      onPointerDown={handleLayerPointerDown}
      onPointerMove={handleLayerPointerMove}
      onPointerUp={handleLayerPointerUp}
      onPointerCancel={handleLayerPointerCancel}
      onPointerLeave={() => {
        setNoteCursor(null);
        if (!isErasingRef.current) {
          if (trailClearTimerRef.current !== null) {
            clearTimeout(trailClearTimerRef.current);
            trailClearTimerRef.current = null;
          }
          if (hoverHitTimerRef.current !== null) {
            clearTimeout(hoverHitTimerRef.current);
            hoverHitTimerRef.current = null;
          }
          setEraserCursor(null);
          setIsHoverHit(false);
          setEraserTrail([]);
          lastErasePtRef.current = null;
          flushPendingErase();
        }
      }}
      className={`absolute inset-0 ${capturesLayerPointer ? 'pointer-events-auto' : 'pointer-events-none'} ${cursorClass}`}
      style={{
        touchAction:
          activeTool === 'pen' || activeTool === 'eraser' || isDirectTouchMarkup
            ? 'none'
            : undefined,
      }}
    >
      {/* Dedicated Highlight Marker Layer: fallback SVG when highlights are not composited on canvas */}
      {!highlightsRenderedOnCanvas && (
        <svg
          viewBox={`0 0 1000 ${vbHeight}`}
          className="pointer-events-none absolute inset-0 z-[2] h-full w-full"
          style={{ mixBlendMode: isInvertedDarkPaper ? 'screen' : 'multiply' }}
        >
          {renderedAnnotations.map((ann) => {
            if (ann.payload.kind !== 'highlight') return null;
            const opacity = getHighlightOpacity(ann.color, isInvertedDarkPaper);
            return (
              <g key={ann.id}>
                {ann.payload.rects.map((rect, idx) => {
                  const seed = `${ann.id}-${idx}`;
                  return (
                    <path
                      key={seed}
                      d={buildHandHighlightPath(rect, seed, vbHeight)}
                      fill={ann.color}
                      fillOpacity={opacity}
                    />
                  );
                })}
              </g>
            );
          })}
          {liveTextMarkup?.kind === 'highlight' && (
            <g>
              {liveTextMarkup.rects.map((rect, idx) => (
                <path
                  key={`live-hl-${idx}`}
                  d={buildHandHighlightPath(rect, `live-hl-${idx}`, vbHeight)}
                  fill={activeHighlightColor}
                  fillOpacity={getHighlightOpacity(activeHighlightColor, isInvertedDarkPaper)}
                />
              ))}
            </g>
          )}
        </svg>
      )}

      {/* Isotropic SVG Layer for Hand-Drawn Strikes, Underlines & Circles */}
      <svg
        viewBox={`0 0 1000 ${vbHeight}`}
        className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
      >
        {renderedAnnotations.map((ann) => {
          if (
            ann.payload.kind === 'note' ||
            ann.payload.kind === 'ink' ||
            ann.payload.kind === 'highlight'
          ) {
            return null;
          }
          return (
            <g key={ann.id}>
              {ann.payload.rects.map((rect, idx) => {
                const seed = `${ann.id}-${idx}`;
                if (ann.payload.kind === 'strike') {
                  return (
                    <path
                      key={seed}
                      d={buildHandStrikePath(rect, seed, vbHeight)}
                      fill="none"
                      stroke={ann.color}
                      strokeWidth={3.2}
                      strokeLinecap="round"
                    />
                  );
                }
                if (ann.payload.kind === 'underline') {
                  return (
                    <path
                      key={seed}
                      d={buildHandUnderlinePath(rect, seed, vbHeight)}
                      fill="none"
                      stroke={ann.color}
                      strokeWidth={2.8}
                      strokeLinecap="round"
                    />
                  );
                }
                return (
                  <path
                    key={seed}
                    d={buildHandCirclePath(rect, seed, vbHeight)}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          );
        })}
        {/* Live Preview for Direct Touch-Sweep Markup */}
        {liveTextMarkup && liveTextMarkup.kind !== 'highlight' && (
          <g>
            {liveTextMarkup.rects.map((rect, idx) => {
              const seed = `live-mk-${idx}`;
              if (liveTextMarkup.kind === 'strike') {
                return (
                  <path
                    key={seed}
                    d={buildHandStrikePath(rect, seed, vbHeight)}
                    fill="none"
                    stroke={activeInkColor}
                    strokeWidth={3.2}
                    strokeLinecap="round"
                  />
                );
              }
              if (liveTextMarkup.kind === 'underline') {
                return (
                  <path
                    key={seed}
                    d={buildHandUnderlinePath(rect, seed, vbHeight)}
                    fill="none"
                    stroke={activeInkColor}
                    strokeWidth={2.8}
                    strokeLinecap="round"
                  />
                );
              }
              return (
                <path
                  key={seed}
                  d={buildHandCirclePath(rect, seed, vbHeight)}
                  fill="none"
                  stroke={activeInkColor}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        )}
        {/* Live Hand-Drawn Arrows Linking Underlined Words to Their Notes */}
        {renderedAnnotations.map((ann) => {
          if (ann.payload.kind !== 'note' || !ann.payload.anchorRect) return null;
          const isResizingThis = resizeBox?.id === ann.id;
          const isDraggingThis = dragPos?.id === ann.id;
          const displayX = isResizingThis
            ? resizeBox.x
            : isDraggingThis
              ? dragPos.x
              : ann.payload.x;
          const displayY = isDraggingThis ? dragPos.y : ann.payload.y;
          const measured = anchoredNoteBounds[ann.id];
          const displayWidth = isResizingThis
            ? resizeBox.width
            : (measured?.width ?? ann.payload.width);
          const arrowPath = buildHandArrowPath(
            ann.payload.anchorRect,
            {
              x: displayX,
              y: displayY,
              width: displayWidth,
              height: measured?.height,
            },
            ann.id,
            vbHeight,
          );
          if (!arrowPath) return null;
          return (
            <path
              key={`arrow-${ann.id}`}
              d={arrowPath}
              fill="none"
              stroke={ann.color}
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.85}
            />
          );
        })}
      </svg>

      {/* Pixel-Space SVG Layer for perfect-freehand Fountain Ink Strokes */}
      {width > 0 && height > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
        >
          {renderedAnnotations.map((ann) => {
            if (ann.payload.kind !== 'ink') return null;
            const scaledWidth = computeScaledInkWidth(ann.payload.strokeWidth, width);
            const d = buildInkSvgPath(ann.payload.points, scaledWidth, width, height);
            return <path key={ann.id} d={d} fill={ann.color} />;
          })}
          {liveStroke && liveStroke.length > 0 && (
            <path
              d={buildInkSvgPath(liveStroke, computeScaledInkWidth(3.6, width), width, height)}
              fill={activeInkColor}
            />
          )}
        </svg>
      )}

      {/* Committed Caveat Brush Notes on the Paper */}
      {renderedAnnotations.map((ann) => {
        if (ann.payload.kind !== 'note') return null;
        const payload = ann.payload;
        const isBeingEdited = selectedNoteId === ann.id;
        const isInteractiveNote = activeTool === 'read' || activeTool === 'note';
        const isDraggingThis = dragPos?.id === ann.id;
        const isResizingThis = resizeBox?.id === ann.id;
        const displayX = isResizingThis
          ? resizeBox.x
          : isDraggingThis
            ? dragPos.x
            : payload.x;
        const displayY = isDraggingThis ? dragPos.y : payload.y;
        const displayWidth = isResizingThis ? resizeBox.width : payload.width;

        const startResize = (
          edge: 'left' | 'right',
          e: ReactPointerEvent<HTMLDivElement>,
        ) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          setNoteCursor(null);
          pendingResizeCommitRef.current = null;
          const layerRect = layerRef.current?.getBoundingClientRect();
          const noteEl = e.currentTarget.parentElement;
          const noteRect = noteEl?.getBoundingClientRect();
          const measuredWidth =
            layerRect && layerRect.width > 0 && noteRect && noteRect.width > 0
              ? Math.max(MIN_NOTE_WIDTH, Math.min(0.98 - payload.x, noteRect.width / layerRect.width))
              : payload.width ?? 0.35;
          resizingNoteRef.current = {
            id: ann.id,
            pointerId: e.pointerId,
            edge,
            startX: e.clientX,
            origX: payload.x,
            origWidth: measuredWidth,
          };
        };

        return (
          <div
            key={ann.id}
            data-note-id={ann.id}
            title={
              isInteractiveNote
                ? 'Click to edit · Drag to move · Drag side handles to wrap width'
                : undefined
            }
            style={{
              left: `${displayX * 100}%`,
              top: `${displayY * 100}%`,
              width: displayWidth !== undefined ? `${displayWidth * 100}%` : undefined,
              maxWidth: `${Math.max(4, (0.98 - displayX) * 100)}%`,
              transform: `rotate(${payload.tiltDeg}deg)`,
              transformOrigin: '0 0',
            }}
            className={`group ${
              isInteractiveNote
                ? 'pointer-events-auto cursor-grab touch-none rounded-[4px] px-1 -mx-1 py-0.5 -my-0.5 transition-colors hover:bg-[var(--paper)]/75 hover:ring-1 hover:ring-[var(--border-strong)] active:cursor-grabbing'
                : 'pointer-events-none'
            } absolute z-[3] ${isBeingEdited ? 'opacity-25' : ''} ${
              isDraggingThis ? 'opacity-90' : ''
            } ${isResizingThis ? 'bg-[var(--paper)]/85 ring-1 ring-[var(--primary)]/60' : ''}`}
            onPointerDown={(e) => {
              if (!isInteractiveNote) return;
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              setNoteCursor(null);
              pendingDragCommitRef.current = null;
              draggingNoteRef.current = {
                id: ann.id,
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                origX: payload.x,
                origY: payload.y,
                fromPaper: true,
                isTouch: e.pointerType !== 'mouse',
                moved: false,
              };
            }}
          >
            <span
              className="font-note block select-none whitespace-pre-wrap break-words leading-[1.12]"
              style={{
                color: ann.color,
                fontFamily: getNoteFontFamily(payload.font),
                fontSize: `${computeScaledNoteFontPx(payload.size, width, payload.font)}px`,
              }}
            >
              {payload.text || 'Note'}
            </span>

            {isInteractiveNote && !isBeingEdited && (
              <>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize note left edge"
                  title="Drag to resize width · Double-click to reset"
                  onPointerDown={(e) => startResize('left', e)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    commitNotePatch(ann, { width: undefined });
                  }}
                  className={`absolute -left-[9px] top-0 bottom-0 z-[5] flex w-[18px] cursor-ew-resize touch-none items-center justify-center transition-opacity sm:-left-[7px] sm:w-[12px] ${
                    isResizingThis ? 'opacity-100' : 'opacity-0 sm:group-hover:opacity-100'
                  }`}
                >
                  <span className="block h-[14px] w-[4px] rounded-full border border-[var(--primary)] bg-[var(--paper)] shadow-xs" />
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize note right edge"
                  title="Drag to resize width · Double-click to reset"
                  onPointerDown={(e) => startResize('right', e)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    commitNotePatch(ann, { width: undefined });
                  }}
                  className={`absolute -right-[9px] top-0 bottom-0 z-[5] flex w-[18px] cursor-ew-resize touch-none items-center justify-center transition-opacity sm:-right-[7px] sm:w-[12px] ${
                    isResizingThis ? 'opacity-100' : 'opacity-0 sm:group-hover:opacity-100'
                  }`}
                >
                  <span className="block h-[14px] w-[4px] rounded-full border border-[var(--primary)] bg-[var(--paper)] shadow-xs" />
                </div>
              </>
            )}
          </div>
        );
      })}

      {/* Live Note Starting-Point Anchor Dot & Writing Guide */}
      {activeTool === 'note' && noteCursor && !selectedNoteId && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-[4]"
          style={{
            left: `${noteCursor.x * 100}%`,
            top: `${noteCursor.y * 100}%`,
          }}
        >
          <span
            className="block h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-sm ring-2 ring-white/90"
            style={{ backgroundColor: activeInkColor }}
          />
          <span
            className="absolute top-0 left-0 h-[15px] w-[1.5px] opacity-55"
            style={{ backgroundColor: activeInkColor }}
          />
          <span
            className="absolute top-[14px] left-0 h-[1.5px] w-[14px] opacity-55"
            style={{ backgroundColor: activeInkColor }}
          />
        </div>
      )}

      {/* Active Note Anchor Dot (stays visible while typing, dragging, or resizing) */}
      {(selectedNote && selectedPayload) || dragPos || resizeBox
        ? (() => {
            const active =
              (dragPos && annotations.find((a) => a.id === dragPos.id)) ||
              (resizeBox && annotations.find((a) => a.id === resizeBox.id)) ||
              selectedNote;
            if (!active || active.payload.kind !== 'note') return null;
            const anchorX =
              resizeBox?.id === active.id
                ? resizeBox.x
                : dragPos?.id === active.id
                  ? dragPos.x
                  : active.payload.x;
            const anchorY = dragPos?.id === active.id ? dragPos.y : active.payload.y;
            return (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute z-[4] h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-sm ring-2 ring-white/95"
                style={{
                  left: `${anchorX * 100}%`,
                  top: `${anchorY * 100}%`,
                  backgroundColor: active.color,
                }}
              />
            );
          })()
        : null}

      {/* Tactile Rounded Eraser Ball & Soft Hover/Drag Trail */}
      {activeTool === 'eraser' && (
        <>
          {eraserTrail.length >= 2 && width > 0 && height > 0 && (
            <svg
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
            >
              <path
                d={eraserTrail
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(' ')}
                fill="none"
                stroke="rgba(190, 24, 93, 0.14)"
                strokeWidth={eraserRadius * 1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          {eraserCursor && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-[4] rounded-full transition-transform duration-75"
              style={{
                left: eraserCursor.x,
                top: eraserCursor.y,
                width: eraserRadius * 2,
                height: eraserRadius * 2,
                transform: `translate(-50%, -50%) scale(${eraserPressed ? 0.92 : 1})`,
                backgroundColor: eraserPressed
                  ? 'rgba(252, 232, 240, 0.78)'
                  : 'rgba(255, 245, 248, 0.68)',
                border: '1.5px solid var(--primary)',
                boxShadow: eraserPressed
                  ? '0 2px 8px rgba(190, 24, 93, 0.22), inset 0 1px 3px rgba(255, 255, 255, 0.85)'
                  : '0 2px 8px rgba(35, 26, 29, 0.16), inset 0 1px 3px rgba(255, 255, 255, 0.85)',
              }}
            />
          )}
        </>
      )}

      {/* Portaled Note Editor: keyboard-docked sheet on mobile, anchored popover on desktop */}
      {selectedNote &&
        selectedPayload &&
        (isCompact || editorCoords) &&
        createPortal(
          <>
            {/* Click-away backdrop with open-debounce guard so tap-through never destroys a new note */}
            <div
              aria-hidden="true"
              data-note-editor="true"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (performance.now() - editorOpenedAtRef.current < 350) return;
                commitAndCloseSelectedNote();
              }}
              onClick={(e) => e.stopPropagation()}
              className={`fixed inset-0 z-[55] ${isCompact ? 'bg-black/25' : ''}`}
            />

            {isCompact ? (
              <div
                ref={editorRef}
                role="dialog"
                data-note-editor="true"
                aria-label="Edit note"
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  bottom: mobileComposerStyle?.bottom ?? 8,
                  maxHeight: mobileComposerStyle?.maxHeight ?? 300,
                }}
                className="fixed inset-x-2 z-[60] flex flex-col overflow-hidden rounded-[12px] border border-[var(--border-strong)] bg-[var(--paper)] shadow-[0_18px_40px_rgba(35,26,29,0.28)]"
              >
                {/* Always-visible top action bar (Delete | Note | Save) */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2">
                  <button
                    type="button"
                    title="Delete note"
                    aria-label="Delete note"
                    onClick={() => {
                      setSelectedNoteId(null);
                      setDraft('');
                      onDeleteAnnotation(selectedNote.id);
                    }}
                    className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[var(--error)] active:bg-[var(--error-bg)]"
                  >
                    <Trash size={15} />
                  </button>
                  <span className="text-[12px] font-medium text-[var(--ink-muted)]">Note</span>
                  <button
                    type="button"
                    onClick={commitAndCloseSelectedNote}
                    className="inline-flex h-[32px] min-h-[32px] items-center gap-1 rounded-[6px] bg-[var(--primary)] px-3.5 text-[12.5px] font-semibold text-[var(--primary-ink)] active:bg-[var(--primary-hover)]"
                  >
                    <Check size={14} weight="bold" />
                    <span>Save</span>
                  </button>
                </div>

                {/* Always-visible multi-line text input */}
                <textarea
                  rows={2}
                  autoFocus
                  value={draftNoteText}
                  placeholder="Write your note…"
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
                      e.preventDefault();
                      commitAndCloseSelectedNote();
                    }
                  }}
                  className="font-note w-full shrink-0 resize-none bg-[var(--paper)] px-3.5 py-2.5 leading-snug placeholder:text-[var(--ink-muted)]/60 focus:outline-none"
                  style={{
                    color: selectedNote.color,
                    fontFamily: getNoteFontFamily(selectedPayload.font),
                    fontSize: `${Math.max(14, Math.round((NOTE_SIZE_BASE_PX[selectedPayload.size] ?? 19) * getNoteFontOption(selectedPayload.font).sizeScale))}px`,
                  }}
                />

                {/* Scrollable style tray (fonts, sizes, inks, box width presets) */}
                <div className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2">
                  <div className="flex flex-col gap-2">
                    <div
                      className="grid grid-cols-6 gap-0.5 rounded-[5px] border border-[var(--border)] bg-[var(--paper)] p-0.5"
                      role="group"
                      aria-label="Handwriting style"
                    >
                      {NOTE_FONTS.map((fontOpt) => {
                        const isActive = (selectedPayload.font ?? 'brush') === fontOpt.id;
                        return (
                          <button
                            key={fontOpt.id}
                            type="button"
                            title={fontOpt.description}
                            aria-label={fontOpt.description}
                            aria-pressed={isActive}
                            onClick={() => {
                              setPreferredNoteFont(fontOpt.id);
                              commitNotePatch(selectedNote, { font: fontOpt.id });
                            }}
                            style={{ fontFamily: fontOpt.fontFamily }}
                            className={`rounded-[3px] px-1 py-1.5 text-center text-[12px] leading-none transition-colors ${
                              isActive
                                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                                : 'text-[var(--ink-secondary)]'
                            }`}
                          >
                            {fontOpt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-0.5 rounded-[5px] border border-[var(--border)] bg-[var(--paper)] p-0.5 text-[10.5px]"
                        role="group"
                        aria-label="Note text size"
                      >
                        {NOTE_SIZES.map((sz) => (
                          <button
                            key={sz.id}
                            type="button"
                            title={sz.label}
                            aria-label={sz.label}
                            aria-pressed={selectedPayload.size === sz.id}
                            onClick={() => {
                              setPreferredNoteSize(sz.id);
                              commitNotePatch(selectedNote, { size: sz.id });
                            }}
                            className={`rounded-[3px] px-1.5 py-1 font-semibold transition-colors ${
                              selectedPayload.size === sz.id
                                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                                : 'text-[var(--ink-secondary)]'
                            }`}
                          >
                            {sz.id}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {FOUNTAIN_INKS.map((ink) => (
                          <button
                            key={ink.id}
                            type="button"
                            title={`${ink.label} (${ink.color})`}
                            aria-label={ink.label}
                            onClick={() => commitNotePatch(selectedNote, {}, ink.color)}
                            className={`h-[20px] w-[20px] rounded-full border transition-transform ${
                              selectedNote.color.toLowerCase() === ink.color.toLowerCase()
                                ? 'scale-110 border-[var(--ink)]'
                                : 'border-black/20'
                            }`}
                            style={{ backgroundColor: ink.color }}
                          />
                        ))}
                      </div>
                    </div>

                    <div
                      className="grid grid-cols-4 gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--paper)] p-0.5 text-[11px]"
                      role="group"
                      aria-label="Note box width"
                    >
                      {(
                        [
                          { label: 'Auto', value: undefined },
                          { label: 'Narrow', value: 0.24 },
                          { label: 'Medium', value: 0.42 },
                          { label: 'Wide', value: 0.62 },
                        ] as Array<{ label: string; value: number | undefined }>
                      ).map((preset) => {
                        const isActive =
                          preset.value === undefined
                            ? selectedPayload.width === undefined
                            : selectedPayload.width !== undefined &&
                              Math.abs(selectedPayload.width - preset.value) < 0.04;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => commitNotePatch(selectedNote, { width: preset.value })}
                            className={`rounded-[3px] py-1 font-medium transition-colors ${
                              isActive
                                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                                : 'text-[var(--ink-secondary)]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              editorCoords && (
                <div
                  ref={editorRef}
                  role="dialog"
                  data-note-editor="true"
                  aria-label="Edit note"
                  onPointerDown={(e) => e.stopPropagation()}
                  style={{
                    position: 'fixed',
                    top: editorCoords.top,
                    left: editorCoords.left,
                    width: editorCoords.width,
                  }}
                  className="z-[60] flex flex-col overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--paper)] shadow-[0_18px_40px_rgba(35,26,29,0.22),0_2px_6px_rgba(35,26,29,0.08)]"
                >
                  {/* Quiet top drag strip */}
                  <div
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse' && e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      pendingDragCommitRef.current = null;
                      draggingNoteRef.current = {
                        id: selectedNote.id,
                        pointerId: e.pointerId,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: selectedPayload.x,
                        origY: selectedPayload.y,
                      };
                    }}
                    title="Drag to move note"
                    className="flex cursor-grab select-none touch-none items-center gap-1.5 border-b border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--ink-muted)] active:cursor-grabbing"
                  >
                    <DotsSixVertical size={14} aria-hidden="true" />
                    <span>Move note</span>
                  </div>

                  {/* Spacious Multi-Line Text Box */}
                  <textarea
                    rows={3}
                    autoFocus
                    value={draftNoteText}
                    placeholder="Write your note…"
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
                        e.preventDefault();
                        commitAndCloseSelectedNote();
                      }
                    }}
                    className="font-note w-full resize-y bg-[var(--paper)] px-3.5 pt-3 pb-2 leading-snug placeholder:text-[var(--ink-muted)]/60 focus:outline-none"
                    style={{
                      color: selectedNote.color,
                      fontFamily: getNoteFontFamily(selectedPayload.font),
                      fontSize: `${Math.max(12, Math.round((NOTE_SIZE_BASE_PX[selectedPayload.size] ?? 19) * getNoteFontOption(selectedPayload.font).sizeScale))}px`,
                    }}
                  />

                  {/* Clean Footer Tray (handwriting styles, sizes + inks, delete + Save) */}
                  <div className="flex flex-col gap-1.5 border-t border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2">
                    <div
                      className="grid grid-cols-6 gap-0.5 rounded-[5px] border border-[var(--border)] bg-[var(--paper)] p-0.5"
                      role="group"
                      aria-label="Handwriting style"
                    >
                      {NOTE_FONTS.map((fontOpt) => {
                        const isActive = (selectedPayload.font ?? 'brush') === fontOpt.id;
                        return (
                          <button
                            key={fontOpt.id}
                            type="button"
                            title={fontOpt.description}
                            aria-label={fontOpt.description}
                            aria-pressed={isActive}
                            onClick={() => {
                              setPreferredNoteFont(fontOpt.id);
                              commitNotePatch(selectedNote, { font: fontOpt.id });
                            }}
                            style={{ fontFamily: fontOpt.fontFamily }}
                            className={`rounded-[3px] px-1 py-1 text-center text-[12px] leading-none transition-colors ${
                              isActive
                                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                                : 'text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
                            }`}
                          >
                            {fontOpt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-0.5 rounded-[5px] border border-[var(--border)] bg-[var(--paper)] p-0.5 text-[10.5px]"
                        role="group"
                        aria-label="Note text size"
                      >
                        {NOTE_SIZES.map((sz) => (
                          <button
                            key={sz.id}
                            type="button"
                            title={sz.label}
                            aria-label={sz.label}
                            aria-pressed={selectedPayload.size === sz.id}
                            onClick={() => {
                              setPreferredNoteSize(sz.id);
                              commitNotePatch(selectedNote, { size: sz.id });
                            }}
                            className={`rounded-[3px] px-1.5 py-0.5 font-semibold transition-colors ${
                              selectedPayload.size === sz.id
                                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                                : 'text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
                            }`}
                          >
                            {sz.id}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        {FOUNTAIN_INKS.map((ink) => (
                          <button
                            key={ink.id}
                            type="button"
                            title={`${ink.label} (${ink.color})`}
                            aria-label={ink.label}
                            onClick={() => commitNotePatch(selectedNote, {}, ink.color)}
                            className={`h-[15px] w-[15px] rounded-full border transition-transform ${
                              selectedNote.color.toLowerCase() === ink.color.toLowerCase()
                                ? 'scale-110 border-[var(--ink)]'
                                : 'border-black/20 hover:scale-105'
                            }`}
                            style={{ backgroundColor: ink.color }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        title="Delete note"
                        aria-label="Delete note"
                        onClick={() => {
                          setSelectedNoteId(null);
                          setDraft('');
                          onDeleteAnnotation(selectedNote.id);
                        }}
                        className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--error)] hover:bg-[var(--error-bg)]"
                      >
                        <Trash size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={commitAndCloseSelectedNote}
                        className="inline-flex h-[28px] items-center gap-1 rounded-[5px] bg-[var(--primary)] px-2.5 text-[12px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                      >
                        <Check size={13} weight="bold" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}
          </>,
          document.body,
        )}
    </div>
  );
}
