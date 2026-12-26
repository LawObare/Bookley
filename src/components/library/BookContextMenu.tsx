import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle,
  DotsThreeVertical,
  Export,
  FolderSimple,
  Image as ImageIcon,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import type { BookRecord, BookShelf, ShelfCategoryRecord } from '@/db/schema';

interface BookContextMenuProps {
  book: BookRecord;
  categories: ShelfCategoryRecord[];
  onRename: (book: BookRecord) => void;
  onChangeCover: (book: BookRecord) => void;
  onSetShelf: (book: BookRecord, shelf: BookShelf) => void;
  onMoveToCategory: (book: BookRecord, categoryId: string | null) => void;
  onExportNotes: (book: BookRecord) => void;
  onDelete: (book: BookRecord) => void;
  surfaceClassName?: string;
}

export function BookContextMenu({
  book,
  categories,
  onRename,
  onChangeCover,
  onSetShelf,
  onMoveToCategory,
  onExportNotes,
  onDelete,
  surfaceClassName = '',
}: BookContextMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false);
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={`Actions for ${book.title}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] ${surfaceClassName}`}
      >
        <DotsThreeVertical size={18} weight="bold" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute top-[36px] right-0 z-30 w-[224px] rounded-[8px] border border-[var(--border)] bg-[var(--paper)] p-1.5 shadow-[var(--shadow-soft)]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onRename(book);
            }}
            className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
          >
            <PencilSimple size={16} aria-hidden="true" />
            <span>Rename</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onChangeCover(book);
            }}
            className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
          >
            <ImageIcon size={16} aria-hidden="true" />
            <span>Change Cover</span>
          </button>

          {book.shelf === 'finished' ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSetShelf(book, 'reading');
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
            >
              <BookOpen size={16} aria-hidden="true" />
              <span>Move to Reading</span>
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSetShelf(book, 'finished');
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
            >
              <CheckCircle size={16} aria-hidden="true" />
              <span>Mark as Finished</span>
            </button>
          )}

          {categories.length > 0 && (
            <>
              <div className="my-1 h-[1px] bg-[var(--border)]" />
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Move to Shelf
              </div>
              {categories.map((cat) => {
                const isHere = book.categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      onMoveToCategory(book, cat.id);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[6px] px-3 py-1.5 text-left text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FolderSimple size={14} className="shrink-0 text-[var(--ink-muted)]" />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    {isHere && <Check size={14} className="shrink-0 text-[var(--primary)]" />}
                  </button>
                );
              })}
              {book.categoryId && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onMoveToCategory(book, null);
                  }}
                  className="flex w-full items-center gap-2 rounded-[6px] px-3 py-1.5 text-left text-[13px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
                >
                  <span>Remove from shelf</span>
                </button>
              )}
            </>
          )}

          <div className="my-1 h-[1px] bg-[var(--border)]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onExportNotes(book);
            }}
            className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
          >
            <Export size={16} aria-hidden="true" />
            <span>Export Notes</span>
          </button>

          <div className="my-1 h-[1px] bg-[var(--border)]" />

          {confirmDelete ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onDelete(book);
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] bg-[var(--error-bg)] px-3 py-2 text-left text-[13.5px] font-semibold text-[var(--error)]"
            >
              <Trash size={16} aria-hidden="true" />
              <span>Confirm delete?</span>
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--error)] hover:bg-[var(--error-bg)]"
            >
              <Trash size={16} aria-hidden="true" />
              <span>Delete Book</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
