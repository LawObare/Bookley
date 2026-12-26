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
import type { AnnotationRecord, NormalizedPoint, NotePayload } from '@/db/schema';
import {
  buildHandCirclePath,
  buildHandHighlightPath,
  buildHandStrikePath,
  buildHandUnderlinePath,
  buildInkSvgPath,
  deterministicNoteTilt,
  FOUNTAIN_INKS,
  getHighlightOpacity,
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
  isInvertedDarkPaper?: boolean;
  onAddAnnotation: (record: AnnotationRecord) => void;
  onUpdateAnnotation: (record: AnnotationRecord) => void;
  onDeleteAnnotation: (id: string) => void;
}

const NOTE_SIZE_PX: Record<'S' | 'M' | 'L', number> = {
  S: 15,
  M: 19,
  L: 24,
};

const EDITOR_WIDTH = 332;
const EDITOR_HEIGHT_EST = 188;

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
  isInvertedDarkPaper = false,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
}: PageAnnotationLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [draftNoteText, setDraftNoteText] = useState('');
  const draftTextRef = useRef('');
  const [editorCoords, setEditorCoords] = useState<{ top: number; left: number } | null>(null);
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

  const setDraft = useCallback((value: string) => {
    draftTextRef.current = value;
    setDraftNoteText(value);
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
  }, [activeTool]);

  // Compute viewport-clamped coordinates for the portaled note editor box
  useLayoutEffect(() => {
    if (!selectedNote || selectedNote.payload.kind !== 'note' || !layerRef.current) {
      setEditorCoords(null);
      return;
    }
    const payload = selectedNote.payload;
    const displayX = dragPos?.id === selectedNote.id ? dragPos.x : payload.x;
    const displayY = dragPos?.id === selectedNote.id ? dragPos.y : payload.y;

    const updateCoords = () => {
      const layer = layerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      const rawLeft = rect.left + displayX * rect.width;
      const rawTop = rect.top + displayY * rect.height;
      const estH = editorRef.current?.offsetHeight ?? EDITOR_HEIGHT_EST;
      const left = Math.max(
        12,
        Math.min(rawLeft, window.innerWidth - EDITOR_WIDTH - 12),
      );
      const top = Math.max(
        12,
        Math.min(rawTop, window.innerHeight - estH - 12),
      );
      setEditorCoords({ top, left });
    };

    updateCoords();
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [selectedNote, dragPos]);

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
          x: Math.min(0.84, Math.max(0.02, pt.x)),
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
      setDraft('');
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

  // Global pointermove/pointerup listener while dragging a note from the portaled editor
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = draggingNoteRef.current;
      if (!drag) return;
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const dx = (e.clientX - drag.startX) / rect.width;
      const dy = (e.clientY - drag.startY) / rect.height;
      setDragPos({
        id: drag.id,
        x: Math.max(0.02, Math.min(0.92, drag.origX + dx)),
        y: Math.max(0.02, Math.min(0.92, drag.origY + dy)),
      });
    };
    const onUp = () => {
      const drag = draggingNoteRef.current;
      if (!drag) return;
      draggingNoteRef.current = null;
      setDragPos((latest) => {
        if (latest && latest.id === drag.id) {
          const target = annotations.find((a) => a.id === drag.id);
          if (target && target.payload.kind === 'note') {
            onUpdateAnnotation({
              ...target,
              payload: { ...target.payload, x: latest.x, y: latest.y },
              updatedAt: new Date().toISOString(),
            });
          }
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [annotations, onUpdateAnnotation]);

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

  const selectedPayload =
    selectedNote && selectedNote.payload.kind === 'note' ? selectedNote.payload : null;

  return (
    <div
      ref={layerRef}
      onPointerDown={handleLayerPointerDown}
      onPointerMove={handleLayerPointerMove}
      onPointerUp={handleLayerPointerUp}
      className={`absolute inset-0 ${capturesLayerPointer ? 'pointer-events-auto' : 'pointer-events-none'} ${cursorClass}`}
      style={{ touchAction: activeTool === 'pen' ? 'none' : undefined }}
    >
      {/* Dedicated Highlight Marker Layer: mix-blend-mode multiply keeps PDF text dark & crisp */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 z-[2] h-full w-full"
        style={{ mixBlendMode: isInvertedDarkPaper ? 'screen' : 'multiply' }}
      >
        {annotations.map((ann) => {
          if (ann.payload.kind !== 'highlight') return null;
          const isEraser = activeTool === 'eraser';
          const opacity = getHighlightOpacity(ann.color, isInvertedDarkPaper);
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
                return (
                  <path
                    key={seed}
                    d={buildHandHighlightPath(rect, seed)}
                    fill={ann.color}
                    fillOpacity={opacity}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* Normalized 0..1000 SVG Layer for Hand-Drawn Strikes, Underlines & Circles */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
      >
        {annotations.map((ann) => {
          if (
            ann.payload.kind === 'note' ||
            ann.payload.kind === 'ink' ||
            ann.payload.kind === 'highlight'
          ) {
            return null;
          }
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
                    strokeWidth={2.2}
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
          className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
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

      {/* Committed Caveat Brush Notes on the Paper */}
      {annotations.map((ann) => {
        if (ann.payload.kind !== 'note') return null;
        const payload = ann.payload;
        const isEraser = activeTool === 'eraser';
        const isBeingEdited = selectedNoteId === ann.id;
        const displayX = dragPos?.id === ann.id ? dragPos.x : payload.x;
        const displayY = dragPos?.id === ann.id ? dragPos.y : payload.y;

        return (
          <div
            key={ann.id}
            style={{
              left: `${displayX * 100}%`,
              top: `${displayY * 100}%`,
              transform: `rotate(${payload.tiltDeg}deg)`,
            }}
            className={`pointer-events-auto absolute z-[3] max-w-[68%] ${isBeingEdited ? 'opacity-25' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              if (isEraser) {
                onDeleteAnnotation(ann.id);
                return;
              }
              setSelectedNoteId(ann.id);
              setDraft(payload.text);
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

      {/* Portaled Archival Note Editor Box (escapes grabfold's capture-phase click swallow!) */}
      {selectedNote &&
        selectedPayload &&
        editorCoords &&
        createPortal(
          <>
            {/* Invisible click-away backdrop that saves & closes cleanly */}
            <div
              aria-hidden="true"
              onClick={commitAndCloseSelectedNote}
              className="fixed inset-0 z-[55]"
            />

            <div
              ref={editorRef}
              role="dialog"
              aria-label="Edit note"
              style={{
                position: 'fixed',
                top: editorCoords.top,
                left: editorCoords.left,
                width: EDITOR_WIDTH,
              }}
              className="z-[60] flex flex-col overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--paper)] shadow-[0_18px_40px_rgba(35,26,29,0.22),0_2px_6px_rgba(35,26,29,0.08)]"
            >
              {/* Quiet top drag strip */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  draggingNoteRef.current = {
                    id: selectedNote.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: selectedPayload.x,
                    origY: selectedPayload.y,
                  };
                }}
                title="Drag to move note"
                className="flex cursor-grab items-center gap-1.5 border-b border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--ink-muted)] active:cursor-grabbing"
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
                  fontSize: `${NOTE_SIZE_PX[selectedPayload.size]}px`,
                }}
              />

              {/* Clean Footer Bar (sizes, inks, delete, reliable Save button) */}
              <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--canvas)] px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-0.5 rounded-[5px] border border-[var(--border)] bg-[var(--paper)] p-0.5 text-[11px]">
                    {(['S', 'M', 'L'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => commitNotePatch(selectedNote, { size: sz })}
                        className={`rounded-[3px] px-1.5 py-0.5 font-semibold ${
                          selectedPayload.size === sz
                            ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                            : 'text-[var(--ink-secondary)] hover:bg-[var(--desk)]'
                        }`}
                      >
                        {sz}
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
                        className={`h-[14px] w-[14px] rounded-full border transition-transform ${
                          selectedNote.color.toLowerCase() === ink.color.toLowerCase()
                            ? 'scale-110 border-[var(--ink)]'
                            : 'border-black/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: ink.color }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1">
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
          </>,
          document.body,
        )}
    </div>
  );
}
