import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BookmarkSimple,
  CaretDown,
  CaretRight,
  Check,
  Export,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  X,
} from '@phosphor-icons/react';
import emptyNotesSvg from '@/assets/illustrations/empty-notes.svg';
import type { AnnotationRecord, BookmarkRecord } from '@/db/schema';
import { getNoteFontFamily } from './annotationUtils';
import {
  countOutlineItems,
  filterAnnotations,
  filterOutlineTree,
  findActiveOutlinePath,
  findChapterTitleForPage,
  groupAnnotationsByChapter,
  pathKey,
  type NotesFilterScope,
} from './outlineUtils';
import type { PdfOutlineItem } from './pdfEngine';
import { MAX_BOOKMARK_LABEL_LENGTH } from './readerUtils';

export type ReaderNotesTab = 'notes' | 'bookmarks';
export type ReaderMobileSheetTab = 'contents' | 'notes' | 'bookmarks';

interface ContentsPanelProps {
  outline: PdfOutlineItem[];
  currentPage: number;
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  onResetWidth: () => void;
  onResizeStateChange?: (resizing: boolean) => void;
  onJumpToPage: (pageNumber: number) => void;
  onClose?: () => void;
}

interface NotesBookmarksPanelProps {
  outline: PdfOutlineItem[];
  bookmarks: BookmarkRecord[];
  annotations: AnnotationRecord[];
  currentPage: number;
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  onResetWidth: () => void;
  onResizeStateChange?: (resizing: boolean) => void;
  initialTab?: ReaderNotesTab;
  onJumpToPage: (pageNumber: number) => void;
  onRenameBookmark: (id: string, label: string) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onExportNotes: () => void;
  onClose?: () => void;
}

function SidebarResizeHandle({
  side,
  label,
  width,
  minWidth,
  maxWidth,
  onResize,
  onReset,
  onResizeStateChange,
}: {
  side: 'left' | 'right';
  label: string;
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  onReset: () => void;
  onResizeStateChange?: (resizing: boolean) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width };
    setIsDragging(true);
    onResizeStateChange?.(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const desired = side === 'left' ? drag.startWidth + dx : drag.startWidth - dx;
    onResize(desired);
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore capture release error
    }
    dragRef.current = null;
    setIsDragging(false);
    onResizeStateChange?.(false);
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={Math.round(width)}
      title="Drag to resize (double-click to reset)"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onResize(side === 'left' ? width - 16 : width + 16);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onResize(side === 'left' ? width + 16 : width - 16);
        } else if (e.key === 'Home') {
          e.preventDefault();
          onResize(minWidth);
        } else if (e.key === 'End') {
          e.preventDefault();
          onResize(maxWidth);
        }
      }}
      className={`group absolute inset-y-0 z-20 flex w-[8px] cursor-col-resize touch-none items-center justify-center focus-visible:outline-none ${
        side === 'left' ? '-right-[4px]' : '-left-[4px]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-full w-[2px] transition-colors ${
          isDragging
            ? 'bg-[var(--primary)]'
            : 'bg-transparent group-hover:bg-[var(--primary)]/55 group-focus-visible:bg-[var(--primary)]'
        }`}
      />
    </div>
  );
}

interface ReaderMobileSheetProps {
  outline: PdfOutlineItem[];
  bookmarks: BookmarkRecord[];
  annotations: AnnotationRecord[];
  currentPage: number;
  initialTab: ReaderMobileSheetTab;
  onJumpToPage: (pageNumber: number) => void;
  onRenameBookmark: (id: string, label: string) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onExportNotes: () => void;
  onClose: () => void;
}

function OutlineBranch({
  items,
  trail = [],
  depth = 0,
  expandedKeys,
  forceExpand,
  activeKey,
  onToggleExpand,
  onJumpToPage,
}: {
  items: PdfOutlineItem[];
  trail?: number[];
  depth?: number;
  expandedKeys: Set<string>;
  forceExpand: boolean;
  activeKey: string | null;
  onToggleExpand: (key: string) => void;
  onJumpToPage: (pageNumber: number) => void;
}) {
  return (
    <ul
      className={`flex flex-col ${
        depth > 0 ? 'ml-3.5 border-l border-[var(--border)] pl-1.5' : ''
      }`}
    >
      {items.map((item, idx) => {
        const nextTrail = [...trail, idx];
        const key = pathKey(nextTrail);
        const hasChildren = item.items.length > 0;
        const isExpanded = forceExpand || expandedKeys.has(key);
        const isActive = activeKey === key;

        return (
          <li key={`${key}-${item.title}`} className="my-[1px]">
            <div
              className={`group flex items-start gap-0.5 rounded-[6px] border-l-2 transition-colors ${
                isActive
                  ? 'border-[var(--primary)] bg-[var(--primary-tint)]'
                  : 'border-transparent hover:bg-[var(--desk)]/85'
              }`}
            >
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={isExpanded ? `Collapse ${item.title}` : `Expand ${item.title}`}
                  onClick={() => onToggleExpand(key)}
                  className="mt-[6px] ml-0.5 inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[4px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)]"
                >
                  {isExpanded ? <CaretDown size={12} weight="bold" /> : <CaretRight size={12} weight="bold" />}
                </button>
              ) : (
                <span aria-hidden="true" className="w-[10px] shrink-0" />
              )}

              <button
                type="button"
                disabled={item.pageNumber === null}
                onClick={() => {
                  if (item.pageNumber !== null) onJumpToPage(item.pageNumber);
                }}
                className={`flex min-w-0 flex-1 items-baseline justify-between gap-2.5 py-[6.5px] pr-2.5 text-left transition-colors disabled:opacity-50 ${
                  hasChildren ? 'pl-0.5' : 'pl-1.5'
                } ${
                  isActive
                    ? 'font-semibold text-[var(--primary)]'
                    : depth === 0
                      ? 'font-display text-[13.5px] font-semibold text-[var(--ink)]'
                      : depth === 1
                        ? 'text-[13px] font-medium text-[var(--ink-secondary)] group-hover:text-[var(--ink)]'
                        : 'text-[12.5px] text-[var(--ink-muted)] group-hover:text-[var(--ink)]'
                }`}
              >
                <span className="line-clamp-2 leading-snug">{item.title}</span>
                {item.pageNumber !== null && (
                  <span
                    className={`shrink-0 text-[11.5px] tabular-nums ${
                      isActive ? 'text-[var(--primary)]/85' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {item.pageNumber}
                  </span>
                )}
              </button>
            </div>

            {hasChildren && isExpanded && (
              <OutlineBranch
                items={item.items}
                trail={nextTrail}
                depth={depth + 1}
                expandedKeys={expandedKeys}
                forceExpand={forceExpand}
                activeKey={activeKey}
                onToggleExpand={onToggleExpand}
                onJumpToPage={onJumpToPage}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ContentsBody({
  outline,
  currentPage,
  onJumpToPage,
}: {
  outline: PdfOutlineItem[];
  currentPage: number;
  onJumpToPage: (pageNumber: number) => void;
}) {
  const [filterQuery, setFilterQuery] = useState('');
  const totalCount = useMemo(() => countOutlineItems(outline), [outline]);
  const activePath = useMemo(
    () => findActiveOutlinePath(outline, currentPage),
    [outline, currentPage],
  );
  const filteredOutline = useMemo(
    () => filterOutlineTree(outline, filterQuery),
    [outline, filterQuery],
  );
  const isFiltering = filterQuery.trim().length > 0;

  // Auto-expand top-level chapters initially so the TOC feels immediately browsable
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    outline.forEach((_, idx) => initial.add(pathKey([idx])));
    activePath.ancestorKeys.forEach((k) => initial.add(k));
    return initial;
  });

  // Reset top-level expansion when switching books / outlines
  useEffect(() => {
    const next = new Set<string>();
    outline.forEach((_, idx) => next.add(pathKey([idx])));
    activePath.ancestorKeys.forEach((k) => next.add(k));
    setExpandedKeys(next);
  }, [outline]);

  // Keep ancestors of the active section expanded as the user reads forward
  useEffect(() => {
    if (activePath.ancestorKeys.length === 0) return;
    setExpandedKeys((prev) => {
      let changed = false;
      for (const k of activePath.ancestorKeys) {
        if (!prev.has(k)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prev;
      const next = new Set(prev);
      activePath.ancestorKeys.forEach((k) => next.add(k));
      return next;
    });
  }, [activePath.activeKey]);

  const handleToggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (outline.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <p className="font-display text-[16px] font-semibold text-[var(--ink)]">
          No table of contents
        </p>
        <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
          This PDF does not include embedded chapter bookmarks.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {totalCount > 6 && (
        <div className="border-b border-[var(--border)] px-3 py-2.5">
          <label className="flex items-center gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-[12.5px] text-[var(--ink-muted)] focus-within:border-[var(--primary)]">
            <MagnifyingGlass size={14} aria-hidden="true" className="shrink-0" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter chapters…"
              aria-label="Filter chapters"
              className="w-full min-w-0 bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            {isFiltering && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                aria-label="Clear chapter filter"
                className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
              >
                <X size={11} weight="bold" />
              </button>
            )}
          </label>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 py-2.5">
        {filteredOutline.length === 0 ? (
          <p className="px-3 py-8 text-center text-[13px] text-[var(--ink-muted)]">
            No chapters match “{filterQuery.trim()}”.
          </p>
        ) : (
          <OutlineBranch
            items={filteredOutline}
            expandedKeys={expandedKeys}
            forceExpand={isFiltering}
            activeKey={isFiltering ? null : activePath.activeKey}
            onToggleExpand={handleToggleExpand}
            onJumpToPage={onJumpToPage}
          />
        )}
      </div>
    </div>
  );
}

/** Docked Left Contents Sidebar for Desktop Reading. */
export function ContentsPanel({
  outline,
  currentPage,
  width,
  minWidth,
  maxWidth,
  onResize,
  onResetWidth,
  onResizeStateChange,
  onJumpToPage,
  onClose,
}: ContentsPanelProps) {
  return (
    <aside
      aria-label="Table of contents"
      style={{ width }}
      className="relative hidden h-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--paper)] md:flex"
    >
      <div className="flex h-[46px] shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
        <h2 className="font-display text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
          Contents
        </h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide contents panel"
            className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <X size={15} />
          </button>
        )}
      </div>
      <ContentsBody
        outline={outline}
        currentPage={currentPage}
        onJumpToPage={onJumpToPage}
      />
      <SidebarResizeHandle
        side="left"
        label="Resize contents panel"
        width={width}
        minWidth={minWidth}
        maxWidth={maxWidth}
        onResize={onResize}
        onReset={onResetWidth}
        onResizeStateChange={onResizeStateChange}
      />
    </aside>
  );
}

function AnnotationMarker({ ann }: { ann: AnnotationRecord }) {
  const kind = ann.payload.kind;
  if (kind === 'highlight') {
    return (
      <span
        aria-hidden="true"
        className="mt-[4px] inline-block h-[13px] w-[3px] shrink-0 rounded-full"
        style={{ backgroundColor: ann.color }}
      />
    );
  }
  if (kind === 'note') {
    return (
      <span
        aria-hidden="true"
        className="mt-[7px] inline-block h-[7px] w-[7px] shrink-0 rounded-full"
        style={{ backgroundColor: ann.color }}
      />
    );
  }
  if (kind === 'circle') {
    return (
      <span
        aria-hidden="true"
        className="mt-[6px] inline-block h-[8px] w-[8px] shrink-0 rounded-full border-[1.5px]"
        style={{ borderColor: ann.color }}
      />
    );
  }
  if (kind === 'strike' || kind === 'underline') {
    return (
      <span
        aria-hidden="true"
        className="mt-[10px] inline-block h-[2px] w-[8px] shrink-0 rounded-full"
        style={{ backgroundColor: ann.color }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="mt-[7px] inline-block h-[6px] w-[6px] shrink-0 rounded-full"
      style={{ backgroundColor: ann.color }}
    />
  );
}

function NotesBody({
  outline,
  annotations,
  currentPage,
  onJumpToPage,
  onDeleteAnnotation,
}: {
  outline: PdfOutlineItem[];
  annotations: AnnotationRecord[];
  currentPage: number;
  onJumpToPage: (pageNumber: number) => void;
  onDeleteAnnotation: (id: string) => void;
}) {
  const [scope, setScope] = useState<NotesFilterScope>('all');
  const [query, setQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());

  const hasNotes = useMemo(
    () => annotations.some((a) => a.payload.kind === 'note'),
    [annotations],
  );
  const hasHighlights = useMemo(
    () => annotations.some((a) => a.payload.kind === 'highlight'),
    [annotations],
  );
  const hasMarkups = useMemo(
    () =>
      annotations.some(
        (a) =>
          a.payload.kind === 'strike' ||
          a.payload.kind === 'underline' ||
          a.payload.kind === 'circle' ||
          a.payload.kind === 'ink',
      ),
    [annotations],
  );

  // If the user deletes the last item of a filtered kind, fall back to All cleanly
  useEffect(() => {
    if (
      (scope === 'notes' && !hasNotes) ||
      (scope === 'highlights' && !hasHighlights) ||
      (scope === 'markups' && !hasMarkups)
    ) {
      setScope('all');
    }
  }, [scope, hasNotes, hasHighlights, hasMarkups]);

  const filteredAnnotations = useMemo(
    () => filterAnnotations(annotations, outline, { scope, query, currentPage }),
    [annotations, outline, scope, query, currentPage],
  );
  const groups = useMemo(
    () => groupAnnotationsByChapter(filteredAnnotations, outline),
    [filteredAnnotations, outline],
  );

  const isFiltering = query.trim().length > 0;
  const forceExpand = isFiltering || scope === 'page';

  const filterOptions = useMemo(() => {
    const opts: Array<{ id: NotesFilterScope; label: string }> = [
      { id: 'all', label: 'All' },
      { id: 'page', label: `p. ${currentPage}` },
    ];
    if (hasNotes) opts.push({ id: 'notes', label: 'Notes' });
    if (hasHighlights) opts.push({ id: 'highlights', label: 'Highlights' });
    if (hasMarkups) opts.push({ id: 'markups', label: 'Markups' });
    return opts;
  }, [currentPage, hasNotes, hasHighlights, hasMarkups]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (annotations.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <img
          src={emptyNotesSvg}
          alt="Quiet page with no notes"
          className="mb-3 h-[112px] w-auto opacity-90"
        />
        <p className="font-display text-[16px] font-semibold text-[var(--ink)]">
          No notes on this book
        </p>
        <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
          Your handwritten notes, highlights, and markups will gather here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact Search & Minimal Text Filter Strip */}
      <div className="flex flex-col gap-2 border-b border-[var(--border)] px-3 py-2.5">
        {annotations.length > 3 && (
          <label className="flex items-center gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-[12.5px] text-[var(--ink-muted)] focus-within:border-[var(--primary)]">
            <MagnifyingGlass size={14} aria-hidden="true" className="shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes…"
              aria-label="Search notes"
              className="w-full min-w-0 bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            {isFiltering && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear note search"
                className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
              >
                <X size={11} weight="bold" />
              </button>
            )}
          </label>
        )}

        <div
          role="group"
          aria-label="Filter notes"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5 text-[12px]"
        >
          {filterOptions.map((opt) => {
            const active = scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setScope(opt.id)}
                className={`transition-colors ${
                  active
                    ? 'font-semibold text-[var(--primary)]'
                    : 'font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Chapter Groups */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {groups.length === 0 ? (
          <p className="px-3 py-8 text-center text-[13px] text-[var(--ink-muted)]">
            {isFiltering
              ? `No notes match “${query.trim()}”.`
              : scope === 'page'
                ? `No notes on page ${currentPage}.`
                : 'No matching notes.'}
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {groups.map((group) => {
              const isCollapsed = !forceExpand && !expandedGroups.has(group.key);
              return (
                <section key={group.key}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={!isCollapsed}
                    className="flex w-full items-center gap-1.5 rounded-[5px] px-1.5 py-1 text-left transition-colors hover:bg-[var(--desk)]/60"
                  >
                    {isCollapsed ? (
                      <CaretRight size={11} weight="bold" className="shrink-0 text-[var(--ink-muted)]" />
                    ) : (
                      <CaretDown size={11} weight="bold" className="shrink-0 text-[var(--ink-muted)]" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[var(--ink-secondary)]">
                      {group.title}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-[var(--ink-muted)]">
                      {group.items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <ul className="mt-0.5 mb-2 flex flex-col">
                      {group.items.map((ann) => (
                        <li
                          key={ann.id}
                          className="group relative flex items-start gap-2 rounded-[6px] px-2 py-1.5 transition-colors hover:bg-[var(--desk)]/70"
                        >
                          <button
                            type="button"
                            onClick={() => onJumpToPage(ann.pageNumber)}
                            className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                          >
                            <span className="flex w-[10px] shrink-0 justify-center">
                              <AnnotationMarker ann={ann} />
                            </span>

                            <div className="min-w-0 flex-1">
                              {ann.payload.kind === 'note' ? (
                                <p
                                  className="font-note line-clamp-3 break-words text-[16.5px] leading-snug"
                                  style={{
                                    color: ann.color,
                                    fontFamily: getNoteFontFamily(ann.payload.font),
                                  }}
                                >
                                  {ann.payload.text || 'Empty note'}
                                </p>
                              ) : ann.payload.kind === 'ink' ? (
                                <p className="text-[12.5px] italic text-[var(--ink-muted)]">
                                  Pen sketch
                                </p>
                              ) : (
                                <p
                                  className="line-clamp-3 break-words text-[13px] leading-snug text-[var(--ink)]"
                                  style={{
                                    textDecoration:
                                      ann.payload.kind === 'strike'
                                        ? 'line-through'
                                        : ann.payload.kind === 'underline'
                                          ? 'underline'
                                          : undefined,
                                    textDecorationColor:
                                      ann.payload.kind === 'underline' || ann.payload.kind === 'strike'
                                        ? ann.color
                                        : undefined,
                                  }}
                                >
                                  {ann.payload.text || 'Marked passage'}
                                </p>
                              )}
                            </div>
                          </button>

                          {/* Page ref + always-visible delete on mobile; hover-swap on desktop */}
                          <div className="relative flex shrink-0 items-center justify-end gap-1 pt-[1px] md:w-[36px] md:gap-0 md:pt-[2px]">
                            <span className="text-[11px] tabular-nums text-[var(--ink-muted)] transition-opacity md:group-hover:opacity-0 md:group-focus-within:opacity-0">
                              p. {ann.pageNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => onDeleteAnnotation(ann.id)}
                              aria-label={`Delete note on page ${ann.pageNumber}`}
                              className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--ink-muted)] transition-opacity hover:bg-[var(--error-bg)] hover:text-[var(--error)] focus-visible:opacity-100 md:absolute md:inset-y-0 md:right-0 md:h-[22px] md:w-[22px] md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                            >
                              <Trash size={14} className="md:hidden" />
                              <Trash size={13} className="hidden md:block" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function BookmarksBody({
  outline,
  bookmarks,
  onJumpToPage,
  onRenameBookmark,
  onDeleteBookmark,
}: {
  outline: PdfOutlineItem[];
  bookmarks: BookmarkRecord[];
  onJumpToPage: (pageNumber: number) => void;
  onRenameBookmark: (id: string, label: string) => void;
  onDeleteBookmark: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const sortedBookmarks = useMemo(
    () => [...bookmarks].sort((a, b) => a.pageNumber - b.pageNumber),
    [bookmarks],
  );

  useEffect(() => {
    if (editingId && !bookmarks.some((bm) => bm.id === editingId)) {
      setEditingId(null);
      setDraftLabel('');
    }
  }, [bookmarks, editingId]);

  useEffect(() => {
    if (editingId) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingId]);

  const startEditing = (bm: BookmarkRecord) => {
    setEditingId(bm.id);
    setDraftLabel(bm.label || `Page ${bm.pageNumber}`);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setDraftLabel('');
  };

  if (sortedBookmarks.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <img
          src={emptyNotesSvg}
          alt="No bookmarks yet"
          className="mb-3 h-[112px] w-auto opacity-90"
        />
        <p className="font-display text-[16px] font-semibold text-[var(--ink)]">
          No bookmarks yet
        </p>
        <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
          Tap the ribbon icon or press B to save a page.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-2.5 py-2">
      <ul className="flex flex-col gap-1">
        {sortedBookmarks.map((bm) => {
          const chapter = findChapterTitleForPage(outline, bm.pageNumber);
          const isEditing = editingId === bm.id;

          if (isEditing) {
            return (
              <li
                key={bm.id}
                className="rounded-[7px] bg-[var(--desk)]/75 px-2.5 py-2"
              >
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    onRenameBookmark(bm.id, draftLabel);
                    cancelEditing();
                  }}
                  className="flex items-center gap-1.5"
                >
                  <BookmarkSimple
                    size={15}
                    weight="fill"
                    className="shrink-0 text-[var(--primary)]"
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    value={draftLabel}
                    maxLength={MAX_BOOKMARK_LABEL_LENGTH}
                    onChange={(event) => setDraftLabel(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        cancelEditing();
                      }
                    }}
                    aria-label={`Rename bookmark on page ${bm.pageNumber}`}
                    placeholder={`Page ${bm.pageNumber}`}
                    className="h-[30px] min-w-0 flex-1 rounded-[5px] border border-[var(--primary)] bg-[var(--paper)] px-2 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Save bookmark name"
                    className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[5px] bg-[var(--primary)] text-white transition-opacity hover:opacity-90"
                  >
                    <Check size={14} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    aria-label="Cancel bookmark rename"
                    className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)]"
                  >
                    <X size={14} />
                  </button>
                </form>
              </li>
            );
          }

          return (
            <li
              key={bm.id}
              className="group flex items-start justify-between gap-1.5 rounded-[7px] px-2.5 py-2.5 transition-colors hover:bg-[var(--desk)]/75"
            >
              <button
                type="button"
                onClick={() => onJumpToPage(bm.pageNumber)}
                className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
              >
                <BookmarkSimple
                  size={15}
                  weight="fill"
                  className="mt-[3px] shrink-0 text-[var(--primary)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display truncate text-[13.5px] font-medium text-[var(--ink)]">
                      {bm.label || `Page ${bm.pageNumber}`}
                    </span>
                    <span className="shrink-0 text-[11.5px] tabular-nums text-[var(--ink-muted)]">
                      p. {bm.pageNumber}
                    </span>
                  </div>
                  {chapter && (
                    <p className="mt-0.5 truncate text-[12px] text-[var(--ink-muted)]">
                      {chapter}
                    </p>
                  )}
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => startEditing(bm)}
                  aria-label={`Rename bookmark on page ${bm.pageNumber}`}
                  className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] opacity-100 transition-opacity hover:bg-[var(--paper)] hover:text-[var(--ink)] focus-visible:opacity-100 md:h-[26px] md:w-[26px] md:opacity-0 md:group-hover:opacity-100"
                >
                  <PencilSimple size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteBookmark(bm.id)}
                  aria-label={`Remove bookmark on page ${bm.pageNumber}`}
                  className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] opacity-100 transition-opacity hover:bg-[var(--error-bg)] hover:text-[var(--error)] focus-visible:opacity-100 md:h-[26px] md:w-[26px] md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash size={14} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Docked Right Notes & Bookmarks Sidebar for Desktop Reading. */
export function NotesBookmarksPanel({
  outline,
  bookmarks,
  annotations,
  currentPage,
  width,
  minWidth,
  maxWidth,
  onResize,
  onResetWidth,
  onResizeStateChange,
  initialTab = 'notes',
  onJumpToPage,
  onRenameBookmark,
  onDeleteBookmark,
  onDeleteAnnotation,
  onExportNotes,
  onClose,
}: NotesBookmarksPanelProps) {
  const [activeTab, setActiveTab] = useState<ReaderNotesTab>(initialTab);

  const tabClass = (active: boolean) =>
    `flex h-[46px] items-center gap-1.5 border-b-2 text-[13.5px] font-medium transition-colors ${
      active
        ? 'border-[var(--primary)] text-[var(--ink)]'
        : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
    }`;

  return (
    <aside
      aria-label="Notes and bookmarks"
      style={{ width }}
      className="relative hidden h-full shrink-0 flex-col border-l border-[var(--border)] bg-[var(--paper)] md:flex"
    >
      <SidebarResizeHandle
        side="right"
        label="Resize notes panel"
        width={width}
        minWidth={minWidth}
        maxWidth={maxWidth}
        onResize={onResize}
        onReset={onResetWidth}
        onResizeStateChange={onResizeStateChange}
      />
      <div className="flex h-[46px] shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
        <div role="tablist" aria-label="Notes and bookmarks tabs" className="flex items-center gap-4">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            onClick={() => setActiveTab('notes')}
            className={tabClass(activeTab === 'notes')}
          >
            <span>Notes</span>
            <span className="text-[11.5px] tabular-nums text-[var(--ink-muted)]">
              {annotations.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bookmarks'}
            onClick={() => setActiveTab('bookmarks')}
            className={tabClass(activeTab === 'bookmarks')}
          >
            <span>Bookmarks</span>
            <span className="text-[11.5px] tabular-nums text-[var(--ink-muted)]">
              {bookmarks.length}
            </span>
          </button>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide notes panel"
            className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {activeTab === 'notes' ? (
        <NotesBody
          outline={outline}
          annotations={annotations}
          currentPage={currentPage}
          onJumpToPage={onJumpToPage}
          onDeleteAnnotation={onDeleteAnnotation}
        />
      ) : (
        <BookmarksBody
          outline={outline}
          bookmarks={bookmarks}
          onJumpToPage={onJumpToPage}
          onRenameBookmark={onRenameBookmark}
          onDeleteBookmark={onDeleteBookmark}
        />
      )}

      <div className="flex shrink-0 items-center justify-between border-t border-[var(--border)] px-3.5 py-2.5">
        <span className="text-[11.5px] text-[var(--ink-muted)]">
          {annotations.length} {annotations.length === 1 ? 'note' : 'notes'} ·{' '}
          {bookmarks.length} {bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
        </span>
        <button
          type="button"
          onClick={onExportNotes}
          className="inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[12px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
        >
          <Export size={13} />
          <span>Export JSON</span>
        </button>
      </div>
    </aside>
  );
}

/** Responsive Mobile Bottom Sheet combining Contents, Notes, and Bookmarks. */
export function ReaderMobileSheet({
  outline,
  bookmarks,
  annotations,
  currentPage,
  initialTab,
  onJumpToPage,
  onRenameBookmark,
  onDeleteBookmark,
  onDeleteAnnotation,
  onExportNotes,
  onClose,
}: ReaderMobileSheetProps) {
  const [activeTab, setActiveTab] = useState<ReaderMobileSheetTab>(initialTab);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const sheetTransition = reduceMotion
    ? { duration: 0 }
    : ({ duration: 0.24, ease: [0.22, 1, 0.36, 1] } as const);

  const tabClass = (active: boolean) =>
    `border-b-2 pb-2.5 text-[13.5px] font-medium transition-colors ${
      active
        ? 'border-[var(--primary)] text-[var(--ink)]'
        : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
    }`;

  return (
    <>
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={sheetTransition}
        className="fixed inset-0 z-30 bg-black/25 md:hidden"
      />

      <motion.aside
        role="dialog"
        aria-label="Contents, notes and bookmarks"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={sheetTransition}
        className="fixed inset-x-0 bottom-0 z-40 flex h-[66dvh] flex-col rounded-t-[14px] border-t border-[var(--border)] bg-[var(--paper)] shadow-[0_-10px_30px_rgba(0,0,0,0.18)] md:hidden"
      >
        <div className="flex justify-center pt-2">
          <span className="h-[4px] w-[38px] rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 pt-2.5">
          <div role="tablist" aria-label="Book panel sections" className="flex items-center gap-5">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'contents'}
              onClick={() => setActiveTab('contents')}
              className={tabClass(activeTab === 'contents')}
            >
              Contents
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              onClick={() => setActiveTab('notes')}
              className={tabClass(activeTab === 'notes')}
            >
              Notes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bookmarks'}
              onClick={() => setActiveTab('bookmarks')}
              className={tabClass(activeTab === 'bookmarks')}
            >
              Bookmarks
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="mb-1.5 inline-flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <X size={16} />
          </button>
        </div>

        {activeTab === 'contents' ? (
          <ContentsBody
            outline={outline}
            currentPage={currentPage}
            onJumpToPage={onJumpToPage}
          />
        ) : activeTab === 'notes' ? (
          <NotesBody
            outline={outline}
            annotations={annotations}
            currentPage={currentPage}
            onJumpToPage={onJumpToPage}
            onDeleteAnnotation={onDeleteAnnotation}
          />
        ) : (
          <BookmarksBody
            outline={outline}
            bookmarks={bookmarks}
            onJumpToPage={onJumpToPage}
            onRenameBookmark={onRenameBookmark}
            onDeleteBookmark={onDeleteBookmark}
          />
        )}

        <div className="safe-pb flex shrink-0 items-center justify-between border-t border-[var(--border)] px-4 pt-2.5 pb-2.5">
          <span className="text-[12px] text-[var(--ink-muted)]">
            {annotations.length} {annotations.length === 1 ? 'note' : 'notes'} ·{' '}
            {bookmarks.length} {bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
          </span>
          <button
            type="button"
            onClick={onExportNotes}
            className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <Export size={14} />
            <span>Export JSON</span>
          </button>
        </div>
      </motion.aside>
    </>
  );
}
