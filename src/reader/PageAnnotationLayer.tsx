import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DotsSixVertical, Trash } from '@phosphor-icons/react';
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
  const draggingNoteRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const selectedNote = annotations.find((a) => a.id === selectedNoteId) ?? null;

  useEffect(() => {
    if (selectedNote && selectedNote.payload.kind === 'note') {
      setDraftNoteText(selectedNote.payload.text);
    }
  }, [selectedNoteId]);

  useEffect(() => {
    if (activeTool !== 'note' && activeTool !== 'read') {
      setSelectedNoteId(null);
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
          x: pt.x,
          y: pt.y,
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

    if (activeTool === 'read' && event.target === event.currentTarget) {
      setSelectedNoteId(null);
    }
  };

  const handleLayerPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingNoteRef.current) {
      const drag = draggingNoteRef.current;
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const target = annotations.find((a) => a.id === drag.id);
      if (!target || target.payload.kind !== 'note') return;
      const dx = (event.clientX - drag.startX) / rect.width;
      const dy = (event.clientY - drag.startY) / rect.height;
      onUpdateAnnotation({
        ...target,
        payload: {
          ...target.payload,
          x: Math.max(0.02, Math.min(0.92, drag.origX + dx)),
          y: Math.max(0.02, Math.min(0.94, drag.origY + dy)),
        },
        updatedAt: new Date().toISOString(),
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
      draggingNoteRef.current = null;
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

  const capturesLayerPointer = activeTool === 'pen' || activeTool === 'note' || activeTool === 'eraser';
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

      {/* Caveat Brush Interlinear Notes (Direct Ink on Paper — Zero Sticky-Note Boxes) */}
      {annotations.map((ann) => {
        if (ann.payload.kind !== 'note') return null;
        const payload = ann.payload;
        const isSelected = selectedNoteId === ann.id;
        const isEraser = activeTool === 'eraser';

        return (
          <div
            key={ann.id}
            style={{
              left: `${payload.x * 100}%`,
              top: `${payload.y * 100}%`,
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
            {/* Tiny floating inline micro-bar above selected note */}
            {isSelected && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ transform: `rotate(${-payload.tiltDeg}deg)` }}
                className="mb-1 inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--paper)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] shadow-[0_6px_18px_rgba(0,0,0,0.16)]"
              >
                <button
                  type="button"
                  title="Drag to move note"
                  aria-label="Drag to move note"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    draggingNoteRef.current = {
                      id: ann.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: payload.x,
                      origY: payload.y,
                    };
                  }}
                  className="cursor-grab text-[var(--ink-muted)] hover:text-[var(--ink)] active:cursor-grabbing"
                >
                  <DotsSixVertical size={13} />
                </button>

                {(['S', 'M', 'L'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => commitNotePatch(ann, { size: sz })}
                    className={`rounded-[3px] px-1 py-0.5 font-semibold ${
                      payload.size === sz
                        ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                        : 'hover:bg-[var(--desk)]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}

                <span aria-hidden="true" className="h-[12px] w-[1px] bg-[var(--border)]" />

                {FOUNTAIN_INKS.map((ink) => (
                  <button
                    key={ink.id}
                    type="button"
                    title={ink.label}
                    aria-label={ink.label}
                    onClick={() => commitNotePatch(ann, {}, ink.color)}
                    className={`h-[12px] w-[12px] rounded-full border ${
                      ann.color === ink.color ? 'scale-110 border-[var(--ink)]' : 'border-black/20'
                    }`}
                    style={{ backgroundColor: ink.color }}
                  />
                ))}

                <span aria-hidden="true" className="h-[12px] w-[1px] bg-[var(--border)]" />

                <button
                  type="button"
                  title="Delete note"
                  aria-label="Delete note"
                  onClick={() => {
                    setSelectedNoteId(null);
                    onDeleteAnnotation(ann.id);
                  }}
                  className="text-[var(--error)] hover:opacity-75"
                >
                  <Trash size={13} />
                </button>
              </div>
            )}

            {isSelected ? (
              <input
                type="text"
                autoFocus
                value={draftNoteText}
                placeholder="Write a note…"
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftNoteText(val);
                  commitNotePatch(ann, { text: val });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.stopPropagation();
                    setSelectedNoteId(null);
                  }
                }}
                className="font-note min-w-[140px] border-b border-dashed border-[var(--primary)]/55 bg-transparent leading-tight focus:outline-none"
                style={{
                  color: ann.color,
                  fontSize: `${NOTE_SIZE_PX[payload.size]}px`,
                }}
              />
            ) : (
              <span
                className={`font-note block select-none whitespace-pre-wrap leading-tight ${
                  isEraser ? 'cursor-pointer hover:opacity-50' : 'cursor-text'
                }`}
                style={{
                  color: ann.color,
                  fontSize: `${NOTE_SIZE_PX[payload.size]}px`,
                }}
              >
                {payload.text || 'Note'}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
