import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle,
  DotsThreeVertical,
  Export,
  FolderSimple,
  Image as ImageIcon,
  Info,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import type { BookRecord, BookShelf, ShelfCategoryRecord } from '@/db/schema';

interface BookContextMenuProps {
  book: BookRecord;
  categories: ShelfCategoryRecord[];
  onShowDetails: (book: BookRecord) => void;
  onRename: (book: BookRecord) => void;
  onChangeCover: (book: BookRecord) => void;
  onSetShelf: (book: BookRecord, shelf: BookShelf) => void;
  onMoveToCategory: (book: BookRecord, categoryId: string | null) => void;
  onExportNotes: (book: BookRecord) => void;
  onDelete: (book: BookRecord) => void;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  surfaceClassName?: string;
}

const MENU_WIDTH = 224;

export function BookContextMenu({
  book,
  categories,
  onShowDetails,
  onRename,
  onChangeCover,
  onSetShelf,
  onMoveToCategory,
  onExportNotes,
  onDelete,
  onMoveLeft,
  onMoveRight,
  surfaceClassName = '',
}: BookContextMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setCoords(null);
      return;
    }
    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const estimatedHeight = menuRef.current?.offsetHeight ?? 320;
      const left = Math.max(
        12,
        Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 12),
      );
      const fitsBelow = rect.bottom + 6 + estimatedHeight <= window.innerHeight - 12;
      const top = fitsBelow
        ? rect.bottom + 6
        : Math.max(12, rect.top - estimatedHeight - 6);
      setCoords({ top, left });
    };
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setConfirmDelete(false);
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions for ${book.title}`}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-[32px] w-[32px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] ${surfaceClassName}`}
      >
        <DotsThreeVertical size={18} weight="bold" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords?.top ?? -9999,
              left: coords?.left ?? -9999,
              width: MENU_WIDTH,
              visibility: coords ? 'visible' : 'hidden',
            }}
            className="z-[60] max-h-[min(70dvh,420px)] overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--paper)] p-1.5 shadow-[var(--shadow-soft)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onShowDetails(book);
              }}
              className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)]"
            >
              <Info size={16} aria-hidden="true" />
              <span>Book Details</span>
            </button>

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

            {(onMoveLeft || onMoveRight) && (
              <>
                <div className="my-1 h-[1px] bg-[var(--border)]" />
                <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!onMoveLeft}
                    onClick={() => {
                      setOpen(false);
                      onMoveLeft?.();
                    }}
                    className="flex items-center justify-center gap-1 rounded-[6px] px-2 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)] disabled:opacity-35"
                  >
                    <ArrowLeft size={13} aria-hidden="true" />
                    <span>Left</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!onMoveRight}
                    onClick={() => {
                      setOpen(false);
                      onMoveRight?.();
                    }}
                    className="flex items-center justify-center gap-1 rounded-[6px] px-2 py-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--desk)] disabled:opacity-35"
                  >
                    <span>Right</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
              </>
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
          </div>,
          document.body,
        )}
    </div>
  );
}
