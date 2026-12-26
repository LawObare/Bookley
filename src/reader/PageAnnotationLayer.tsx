import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, DotsSixVertical, Trash } from '@phosphor-icons/react';
import type { AnnotationRecord, NormalizedPoint, NotePayload } from '@/db/schema';
import {
  buildHandCirclePath,
  buildHandHighlightPath,
  buildHandStrikePath,
  buildHandUnderlinePath,
  buildInkSvgPath,
  deterministicNoteTilt,
  FOUNTAIN_INKS,
  normalizeDomRects,
  type MarkupSubtool,
  type ReaderTool,
} from './annotationUtils';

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
  onAddAnnotation: (record: AnnotationRecord) => void;
  onUpdateAnnotation: (record: AnnotationRecord) => void;
  onDeleteAnnotation: (id: string) => void;
}

const NOTE_SIZE_PX: Record<'S' | 'M' | 'L', number> = {
  S: 15,
  M: 19,
  L: 24,
};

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
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
}: PageAnnotationLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [draftNoteText, setDraftNoteText] = useState('');
  const [liveStroke, setLiveStroke] = useState<NormalizedPoint[] | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const draggingNoteRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const selectedNote = annotations.find((a) => a.id === selectedNoteId) ?? null;

  const commitAndCloseSelectedNote = useCallback(() => {
    if (!selectedNoteId) return;
    const note = annotations.find((a) => a.id === selectedNoteId);
    const trimmed = draftNoteText.trim();
    if (note && note.payload.kind === 'note') {
      if (!trimmed) {
        onDeleteAnnotation(note.id);
      } else if (draftNoteText !== note.payload.text) {
        onUpdateAnnotation({
          ...note,
          payload: { ...note.payload, text: draftNoteText },
          updatedAt: new Date().toISOString(),
        });
      }
    }
    setSelectedNoteId(null);
    setDraftNoteText('');
  }, [selectedNoteId, annotations, draftNoteText, onDeleteAnnotation, onUpdateAnnotation]);

  // Keep local draft synced only when switching to a different note
  useEffect(() => {
    if (selectedNote && selectedNote.payload.kind === 'note') {
      setDraftNoteText(selectedNote.payload.text);
    }
  }, [selectedNoteId]);

  useEffect(() => {
    if (activeTool !== 'note' && activeTool !== 'read' && selectedNoteId) {
      commitAndCloseSelectedNote();
    }
  }, [activeTool]);

  // Listen for text selection completion on the underlying .textLayer in highlight/markup modes
  useEffect(() => {
    if (activeTool !== 'highlight' && activeTool !== 'markup') return;

    const handleSelectionEnd = () => {
      const layer = layerRef.current;
      if (!layer) return;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      const container = layer.parentElement;
      if (!container || !container.contains(range.commonAncestorContainer)) return;

      const text = selection.toString().trim();
      if (!text) return;

      const rects = normalizeDomRects(range.getClientRects(), layer.getBoundingClientRect());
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

    document.addEventListener('pointerup', handleSelectionEnd);
    return () => document.removeEventListener('pointerup', handleSelectionEnd);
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

  const handleLayerPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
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
      event.preventDefault();
      event.stopPropagation();
      if (selectedNoteId) {
        commitAndCloseSelectedNote();
        return;
      }
      const pt = toNormalizedPoint(event);
      if (!pt) return;
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const record: AnnotationRecord = {
        id,
        bookId,
        pageNumber,
        kind: 'note',
        color: activeInkColor,
        payload: {
          kind: 'note',
          x: Math.min(0.82, Math.max(0.02, pt.x)),
          y: Math.min(0.88, Math.max(0.02, pt.y)),
          size: 'M',
          tiltDeg: deterministicNoteTilt(id),
          text: '',
        },
        createdAt: now,
        updatedAt: now,
      };
      onAddAnnotation(record);
      setSelectedNoteId(id);
      setDraftNoteText('');
      return;
    }

    if (activeTool === 'read' && event.target === event.currentTarget && selectedNoteId) {
      commitAndCloseSelectedNote();
    }
  };

  const handleLayerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingNoteRef.current) {
      const drag = draggingNoteRef.current;
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const dx = (event.clientX - drag.startX) / rect.width;
      const dy = (event.clientY - drag.startY) / rect.height;
      setDragPos({
        id: drag.id,
        x: Math.max(0.02, Math.min(0.92, drag.origX + dx)),
        y: Math.max(0.02, Math.min(0.92, drag.origY + dy)),
      });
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
    if (draggingNoteRef.current) {
      const drag = draggingNoteRef.current;
      draggingNoteRef.current = null;
      if (dragPos && dragPos.id === drag.id) {
        const target = annotations.find((a) => a.id === drag.id);
        if (target && target.payload.kind === 'note') {
          onUpdateAnnotation({
            ...target,
            payload: { ...target.payload, x: dragPos.x, y: dragPos.y },
            updatedAt: new Date().toISOString(),
          });
        }
      }
      setDragPos(null);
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
    activeTool === 'pen' || activeTool === 'note' || activeTool === 'eraser' || selectedNoteId !== null;
  const cursorClass =
    activeTool === 'pen'
      ? 'cursor-crosshair'
      : activeTool === 'note'
        ? 'cursor-text'
        : activeTool === 'eraser'
          ? 'cursor-pointer'
          : '';

  return (
    <div
      ref={layerRef}
      onPointerDown={handleLayerPointerDown}
      onPointerMove={handleLayerPointerMove}
      onPointerUp={handleLayerPointerUp}
      className={`absolute inset-0 z-15 ${capturesLayerPointer ? 'pointer-events-auto' : 'pointer-events-none'} ${cursorClass}`}
      style={{ touchAction: activeTool === 'pen' ? 'none' : undefined }}
    >
      {/* Normalized 0..1000 SVG Layer for Highlights & Hand-Drawn Markups */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {annotations.map((ann) => {
          if (ann.payload.kind === 'note' || ann.payload.kind === 'ink') return null;
          const isEraser = activeTool === 'eraser';
          return (
            <g
              key={ann.id}
              className={isEraser ? 'pointer-events-auto cursor-pointer hover:opacity-55' : undefined}
              onClick={
                isEraser
                  ? (e) => {
                      e.stopPropagation();
                      onDeleteAnnotation(ann.id);
                    }
                  : undefined
              }
            >
              {ann.payload.rects.map((rect, idx) => {
                const seed = `${ann.id}-${idx}`;
                if (ann.payload.kind === 'highlight') {
                  return (
                    <path
                      key={seed}
                      d={buildHandHighlightPath(rect, seed)}
                      fill={ann.color}
                      fillOpacity={0.38}
                    />
                  );
                }
                if (ann.payload.kind === 'strike') {
                  return (
                    <path
                      key={seed}
                      d={buildHandStrikePath(rect, seed)}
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
                      d={buildHandUnderlinePath(rect, seed)}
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
                    d={buildHandCirclePath(rect, seed)}
                    fill="none"
                    stroke={ann.color}
                    strokeWidth={2.6}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* Pixel-Space SVG Layer for perfect-freehand Fountain Ink Strokes */}
      {width > 0 && height > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {annotations.map((ann) => {
            if (ann.payload.kind !== 'ink') return null;
            const d = buildInkSvgPath(ann.payload.points, ann.payload.strokeWidth, width, height);
            const isEraser = activeTool === 'eraser';
            return (
              <path
                key={ann.id}
                d={d}
                fill={ann.color}
                className={isEraser ? 'pointer-events-auto cursor-pointer hover:opacity-45' : undefined}
                onClick={
                  isEraser
                    ? (e) => {
                        e.stopPropagation();
                        onDeleteAnnotation(ann.id);
                      }
                    : undefined
                }
              />
            );
          })}
          {liveStroke && liveStroke.length > 0 && (
            <path d={buildInkSvgPath(liveStroke, 3.6, width, height)} fill={activeInkColor} />
          )}
        </svg>
      )}

      {/* Caveat Brush Interlinear Notes (Smooth Multi-Line Text Box Editor + Direct Ink Display) */}
      {annotations.map((ann) => {
        if (ann.payload.kind !== 'note') return null;
        const payload = ann.payload;
        const isSelected = selectedNoteId === ann.id;
        const isEraser = activeTool === 'eraser';
        const displayX = dragPos?.id === ann.id ? dragPos.x : payload.x;
        const displayY = dragPos?.id === ann.id ? dragPos.y : payload.y;

        // Clamp the 264px editor box cleanly inside the page so it never overflows edges
        const editorLeftPx =
          width > 0 ? Math.max(8, Math.min(displayX * width, width - 272)) : 8;
        const editorTopPx =
          height > 0 ? Math.max(8, Math.min(displayY * height, height - 156)) : 8;

        if (isSelected) {
          return (
            <div
              key={ann.id}
              style={{
                left: editorLeftPx,
                top: editorTopPx,
              }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto absolute z-30 flex w-[264px] max-w-[calc(100%-16px)] flex-col overflow-hidden rounded-[8px] border border-[var(--border-strong)] bg-[var(--paper)] shadow-[0_12px_30px_rgba(0,0,0,0.2)]"
            >
              {/* Compact Editor Toolbar */}
              <div className="flex items-center justify-between gap-1 border-b border-[var(--border)] bg-[var(--canvas)] px-2 py-1.5 text-[11px] text-[var(--ink-secondary)]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Drag to move note"
                    aria-label="Drag to move note"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      layerRef.current?.setPointerCapture(e.pointerId);
                      draggingNoteRef.current = {
                        id: ann.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: payload.x,
                        origY: payload.y,
                      };
                    }}
                    className="cursor-grab p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] active:cursor-grabbing"
                  >
                    <DotsSixVertical size={14} />
                  </button>

                  {(['S', 'M', 'L'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => commitNotePatch(ann, { size: sz })}
                      className={`rounded-[3px] px-1.5 py-0.5 font-semibold ${
                        payload.size === sz
                          ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                          : 'hover:bg-[var(--desk)]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}

                  <span aria-hidden="true" className="mx-0.5 h-[12px] w-[1px] bg-[var(--border)]" />

                  {FOUNTAIN_INKS.map((ink) => (
                    <button
                      key={ink.id}
                      type="button"
                      title={ink.label}
                      aria-label={ink.label}
                      onClick={() => commitNotePatch(ann, {}, ink.color)}
                      className={`h-[13px] w-[13px] rounded-full border ${
                        ann.color === ink.color
                          ? 'scale-110 border-[var(--ink)]'
                          : 'border-black/20'
                      }`}
                      style={{ backgroundColor: ink.color }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    title="Delete note"
                    aria-label="Delete note"
                    onClick={() => {
                      setSelectedNoteId(null);
                      setDraftNoteText('');
                      onDeleteAnnotation(ann.id);
                    }}
                    className="rounded-[4px] p-1 text-[var(--error)] hover:bg-[var(--error-bg)]"
                  >
                    <Trash size={13} />
                  </button>
                  <button
                    type="button"
                    title="Done (Ctrl+Enter)"
                    aria-label="Save note"
                    onClick={commitAndCloseSelectedNote}
                    className="rounded-[4px] bg-[var(--primary)] p-1 text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                  >
                    <Check size={13} weight="bold" />
                  </button>
                </div>
              </div>

              {/* Smooth Multi-Line Text Box */}
              <textarea
                rows={3}
                autoFocus
                value={draftNoteText}
                placeholder="Write your note…"
                onChange={(e) => setDraftNoteText(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
                    e.preventDefault();
                    commitAndCloseSelectedNote();
                  }
                }}
                className="font-note w-full resize-y bg-[var(--paper)] px-3 py-2 leading-snug placeholder:text-[var(--ink-muted)]/60 focus:outline-none"
                style={{
                  color: ann.color,
                  fontSize: `${NOTE_SIZE_PX[payload.size]}px`,
                }}
              />
            </div>
          );
        }

        return (
          <div
            key={ann.id}
            style={{
              left: `${displayX * 100}%`,
              top: `${displayY * 100}%`,
              transform: `rotate(${payload.tiltDeg}deg)`,
            }}
            className="pointer-events-auto absolute max-w-[68%]"
            onClick={(e) => {
              e.stopPropagation();
              if (isEraser) {
                onDeleteAnnotation(ann.id);
                return;
              }
              setSelectedNoteId(ann.id);
              setDraftNoteText(payload.text);
            }}
          >
            <span
              className={`font-note block select-none whitespace-pre-wrap break-words leading-tight ${
                isEraser ? 'cursor-pointer hover:opacity-50' : 'cursor-text'
              }`}
              style={{
                color: ann.color,
                fontSize: `${NOTE_SIZE_PX[payload.size]}px`,
              }}
            >
              {payload.text || 'Note'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
