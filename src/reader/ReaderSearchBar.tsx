import { useEffect, useRef } from 'react';
import { CaretDown, CaretUp, MagnifyingGlass, X } from '@phosphor-icons/react';
import type { PdfSearchMatch } from './pdfSearch';

interface ReaderSearchBarProps {
  query: string;
  isIndexing: boolean;
  matches: PdfSearchMatch[];
  activeMatchIndex: number;
  onChangeQuery: (value: string) => void;
  onSelectMatch: (index: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export function ReaderSearchBar({
  query,
  isIndexing,
  matches,
  activeMatchIndex,
  onChangeQuery,
  onSelectMatch,
  onNext,
  onPrev,
  onClose,
}: ReaderSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const trimmed = query.trim();

  return (
    <div
      role="search"
      aria-label="Search in book"
      className="absolute top-[calc(52px+env(safe-area-inset-top,0px))] right-3 z-40 flex w-[min(340px,calc(100vw-24px))] flex-col overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--paper)] shadow-[0_16px_36px_rgba(0,0,0,0.2)] sm:right-5"
    >
      <div className="flex items-center gap-1.5 px-2.5 py-2">
        <MagnifyingGlass size={16} className="shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) onPrev();
              else onNext();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder="Search in book…"
          aria-label="Search text in book"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
        />

        {trimmed && (
          <span className="shrink-0 px-1 text-[11.5px] tabular-nums text-[var(--ink-muted)]">
            {isIndexing
              ? 'Indexing…'
              : matches.length === 0
                ? '0'
                : `${activeMatchIndex + 1} / ${matches.length}`}
          </span>
        )}

        <button
          type="button"
          onClick={onPrev}
          disabled={matches.length === 0}
          aria-label="Previous match"
          className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-35"
        >
          <CaretUp size={15} />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={matches.length === 0}
          aria-label="Next match"
          className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-35"
        >
          <CaretDown size={15} />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
        >
          <X size={15} />
        </button>
      </div>

      {trimmed && !isIndexing && (
        <div className="max-h-[240px] overflow-y-auto border-t border-[var(--border)]">
          {matches.length === 0 ? (
            <p className="px-3.5 py-3 text-[12.5px] text-[var(--ink-muted)]">
              No matches found in this book.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {matches.slice(0, 60).map((match, idx) => {
                const isActive = idx === activeMatchIndex;
                return (
                  <li key={match.id}>
                    <button
                      type="button"
                      onClick={() => onSelectMatch(idx)}
                      className={`grid w-full grid-cols-[42px_1fr] items-baseline gap-2 px-3 py-2 text-left text-[12.5px] transition-colors ${
                        isActive ? 'bg-[var(--primary-tint)]' : 'hover:bg-[var(--desk)]'
                      }`}
                    >
                      <span className="text-right text-[11.5px] tabular-nums text-[var(--ink-muted)]">
                        p. {match.pageNumber}
                      </span>
                      <span className="line-clamp-2 text-[var(--ink-secondary)]">
                        {match.snippetBefore}
                        <mark className="rounded-[2px] bg-[var(--hl-amber)] px-[2px] text-[#231A1D]">
                          {match.matchText}
                        </mark>
                        {match.snippetAfter}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
