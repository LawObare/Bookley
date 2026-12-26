import { useState } from 'react';
import { BookmarkSimple, Export, Trash, X } from '@phosphor-icons/react';
import emptyNotesSvg from '@/assets/illustrations/empty-notes.svg';
import type { AnnotationRecord, BookmarkRecord } from '@/db/schema';
import type { PdfOutlineItem } from './pdfEngine';

export type ReaderDrawerTab = 'contents' | 'bookmarks' | 'notes';

interface ReaderDrawerProps {
  outline: PdfOutlineItem[];
  bookmarks: BookmarkRecord[];
  annotations: AnnotationRecord[];
  currentPage: number;
  initialTab?: ReaderDrawerTab;
  onJumpToPage: (pageNumber: number) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onExportNotes: () => void;
  onClose: () => void;
}

function OutlineList({
  items,
  depth = 0,
  currentPage,
  onJumpToPage,
}: {
  items: PdfOutlineItem[];
  depth?: number;
  currentPage: number;
  onJumpToPage: (pageNumber: number) => void;
}) {
  return (
    <ul className="flex flex-col">
      {items.map((item, idx) => {
        const isCurrent = item.pageNumber !== null && item.pageNumber === currentPage;
        return (
          <li key={`${item.title}-${idx}`}>
            <button
              type="button"
              disabled={item.pageNumber === null}
              onClick={() => {
                if (item.pageNumber !== null) onJumpToPage(item.pageNumber);
              }}
              style={{ paddingLeft: `${18 + depth * 16}px` }}
              className={`flex w-full items-baseline justify-between gap-3 border-b border-[var(--border)] py-2.5 pr-4 text-left text-[13.5px] transition-colors disabled:opacity-50 ${
                isCurrent
                  ? 'bg-[var(--primary-tint)] font-semibold text-[var(--primary)]'
                  : 'text-[var(--ink)] hover:bg-[var(--desk)]'
              }`}
            >
              <span className="line-clamp-2">{item.title}</span>
              {item.pageNumber !== null && (
                <span className="shrink-0 text-[12px] tabular-nums text-[var(--ink-muted)]">
                  {item.pageNumber}
                </span>
              )}
            </button>
            {item.items.length > 0 && (
              <OutlineList
                items={item.items}
                depth={depth + 1}
                currentPage={currentPage}
                onJumpToPage={onJumpToPage}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ReaderDrawer({
  outline,
  bookmarks,
  annotations,
  currentPage,
  initialTab = 'contents',
  onJumpToPage,
  onDeleteBookmark,
  onDeleteAnnotation,
  onExportNotes,
  onClose,
}: ReaderDrawerProps) {
  const [activeTab, setActiveTab] = useState<ReaderDrawerTab>(initialTab);

  const sortedBookmarks = [...bookmarks].sort((a, b) => a.pageNumber - b.pageNumber);
  const sortedAnnotations = [...annotations].sort((a, b) => a.pageNumber - b.pageNumber);

  const tabClass = (active: boolean) =>
    `border-b-2 pb-3 text-[13.5px] font-medium transition-colors ${
      active
        ? 'border-[var(--primary)] text-[var(--ink)]'
        : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
    }`;

  return (
    <>
      {/* Subtle click-away backdrop (mobile bottom sheet & desktop) */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/25 md:bg-transparent"
      />

      <aside
        role="dialog"
        aria-label="Contents, bookmarks and notes"
        className="fixed inset-x-0 bottom-0 z-40 flex h-[62vh] flex-col rounded-t-[14px] border-t border-[var(--border)] bg-[var(--paper)] shadow-[0_-10px_30px_rgba(0,0,0,0.18)] md:inset-x-auto md:top-0 md:right-0 md:bottom-0 md:h-full md:w-[360px] md:rounded-none md:border-t-0 md:border-l md:shadow-none"
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2 md:hidden">
          <span className="h-[4px] w-[38px] rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header Tabs */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 pt-3 md:pt-3.5">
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
              aria-selected={activeTab === 'bookmarks'}
              onClick={() => setActiveTab('bookmarks')}
              className={tabClass(activeTab === 'bookmarks')}
            >
              Bookmarks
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
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="mb-2 inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
          >
            <X size={17} />
          </button>
        </div>

        {/* Panel Body */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'contents' && (
            outline.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <p className="font-display text-[17px] font-semibold text-[var(--ink)]">
                  No table of contents
                </p>
                <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
                  This PDF does not include embedded chapter bookmarks.
                </p>
              </div>
            ) : (
              <OutlineList
                items={outline}
                currentPage={currentPage}
                onJumpToPage={onJumpToPage}
              />
            )
          )}

          {activeTab === 'bookmarks' && (
            sortedBookmarks.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <img
                  src={emptyNotesSvg}
                  alt="No bookmarks yet"
                  className="mb-3 h-[120px] w-auto opacity-90"
                />
                <p className="font-display text-[17px] font-semibold text-[var(--ink)]">
                  No bookmarks yet
                </p>
                <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
                  Tap the ribbon icon or press B to save a page.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {sortedBookmarks.map((bm) => (
                  <li key={bm.id} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-[var(--desk)]/60">
                    <button
                      type="button"
                      onClick={() => onJumpToPage(bm.pageNumber)}
                      className="grid min-w-0 flex-1 grid-cols-[44px_1fr] items-baseline gap-3 text-left"
                    >
                      <span className="text-right text-[12px] tabular-nums text-[var(--ink-muted)]">
                        p. {bm.pageNumber}
                      </span>
                      <span className="flex items-center gap-1.5 truncate font-display text-[14px] text-[var(--ink)]">
                        <BookmarkSimple size={14} weight="fill" className="shrink-0 text-[var(--primary)]" />
                        <span className="truncate">{bm.label || `Page ${bm.pageNumber}`}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBookmark(bm.id)}
                      aria-label={`Remove bookmark on page ${bm.pageNumber}`}
                      className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--error-bg)] hover:text-[var(--error)]"
                    >
                      <Trash size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}

          {activeTab === 'notes' && (
            sortedAnnotations.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <img
                  src={emptyNotesSvg}
                  alt="Quiet page with no notes"
                  className="mb-3 h-[120px] w-auto opacity-90"
                />
                <p className="font-display text-[17px] font-semibold text-[var(--ink)]">
                  No notes on this book
                </p>
                <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
                  Your handwritten notes, highlights, and markups will gather here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {sortedAnnotations.map((ann) => (
                  <li key={ann.id} className="flex items-start justify-between gap-2 px-4 py-3.5 hover:bg-[var(--desk)]/60">
                    <button
                      type="button"
                      onClick={() => onJumpToPage(ann.pageNumber)}
                      className="grid min-w-0 flex-1 grid-cols-[44px_1fr] items-baseline gap-3 text-left"
                    >
                      <span className="text-right text-[12px] tabular-nums text-[var(--ink-muted)]">
                        p. {ann.pageNumber}
                      </span>
                      <div className="min-w-0">
                        {ann.payload.kind === 'note' ? (
                          <p
                            className="font-note break-words text-[18px] leading-snug"
                            style={{ color: ann.color }}
                          >
                            {ann.payload.text || 'Empty note'}
                          </p>
                        ) : ann.payload.kind === 'ink' ? (
                          <p className="text-[13px] italic text-[var(--ink-secondary)]">
                            Hand-drawn pen sketch
                          </p>
                        ) : (
                          <p className="font-display break-words text-[13.5px] leading-snug text-[var(--ink)]">
                            <span
                              className="rounded-[3px] px-1.5 py-[1px]"
                              style={{
                                backgroundColor:
                                  ann.payload.kind === 'highlight' ? ann.color : undefined,
                                color:
                                  ann.payload.kind === 'highlight' ? '#140F11' : undefined,
                                fontWeight:
                                  ann.payload.kind === 'highlight' ? 600 : undefined,
                                textDecoration:
                                  ann.payload.kind === 'strike'
                                    ? 'line-through'
                                    : ann.payload.kind === 'underline'
                                      ? 'underline'
                                      : undefined,
                              }}
                            >
                              {ann.payload.text || 'Marked passage'}
                            </span>
                          </p>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnnotation(ann.id)}
                      aria-label={`Delete note on page ${ann.pageNumber}`}
                      className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[6px] text-[var(--ink-muted)] hover:bg-[var(--error-bg)] hover:text-[var(--error)]"
                    >
                      <Trash size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>

        {/* Quiet Export Footer */}
        <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-2.5">
          <span className="text-[12px] text-[var(--ink-muted)]">
            {sortedAnnotations.length} {sortedAnnotations.length === 1 ? 'note' : 'notes'} ·{' '}
            {sortedBookmarks.length} {sortedBookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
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
      </aside>
    </>
  );
}
