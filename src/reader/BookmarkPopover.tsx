import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookmarkSimple, Trash, X } from '@phosphor-icons/react';
import type { BookmarkRecord } from '@/db/schema';
import { MAX_BOOKMARK_LABEL_LENGTH } from './readerUtils';

interface BookmarkPopoverProps {
  bookmark: BookmarkRecord;
  chapterTitle?: string | null;
  isMobile: boolean;
  onSave: (label: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function BookmarkPopover({
  bookmark,
  chapterTitle,
  isMobile,
  onSave,
  onRemove,
  onClose,
}: BookmarkPopoverProps) {
  const [draft, setDraft] = useState(bookmark.label);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(bookmark.label);
  }, [bookmark.id, bookmark.label]);

  useEffect(() => {
    if (!isMobile) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [bookmark.id, isMobile]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-bookmark-toggle="true"]')) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [onClose]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(draft);
  };

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Edit bookmark"
      className="absolute top-[calc(52px+env(safe-area-inset-top,0px))] right-3 z-40 flex w-[min(292px,calc(100vw-24px))] flex-col gap-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--paper)] p-3.5 shadow-[0_16px_36px_rgba(0,0,0,0.2)] sm:right-12"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-secondary)]">
          <BookmarkSimple size={15} weight="fill" className="shrink-0 text-[var(--primary)]" />
          <span className="truncate">Bookmark · p. {bookmark.pageNumber}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close bookmark editor"
          className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)]"
        >
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          maxLength={MAX_BOOKMARK_LABEL_LENGTH}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              onClose();
            }
          }}
          aria-label="Bookmark name"
          placeholder={chapterTitle ? chapterTitle : `Page ${bookmark.pageNumber}`}
          className="h-[36px] w-full rounded-[6px] border border-[var(--border)] bg-[var(--desk)]/60 px-2.5 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--primary)] focus:outline-none"
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex h-[32px] items-center gap-1.5 rounded-[6px] px-2 text-[12.5px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--error-bg)] hover:text-[var(--error)]"
          >
            <Trash size={14} />
            <span>Remove</span>
          </button>

          <button
            type="submit"
            className="inline-flex h-[32px] items-center justify-center rounded-[6px] bg-[var(--primary)] px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
