import { useEffect, useState } from 'react';
import type { BookRecord } from '@/db/schema';
import { getContrastTextColor } from './colorUtils';

interface BookCoverProps {
  book: BookRecord;
  className?: string;
}

/**
 * Physical 2:3 book cover with subtle left spine crease and right paper-edge stack.
 * Falls back to a crisp typographic cloth cover in `book.coverColor` if no PDF thumbnail exists.
 */
export function BookCover({ book, className = '' }: BookCoverProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!book.coverBlob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(book.coverBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [book.coverBlob]);

  const inkColor = getContrastTextColor(book.coverColor);

  return (
    <div
      className={`relative aspect-[2/3] w-full rounded-[2px_5px_5px_2px] shadow-[0_12px_26px_rgba(35,26,29,0.2),0_2px_6px_rgba(35,26,29,0.1)] ${className}`}
    >
      {/* Subtle right paper-edge stack */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[3px] right-[-4px] bottom-[3px] w-[4px] rounded-r-[2px]"
        style={{
          background:
            'repeating-linear-gradient(90deg, #EDE7E4 0px, #EDE7E4 1px, #D3C9C5 1px, #D3C9C5 2px)',
        }}
      />

      {/* Left spine crease highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[10px] rounded-l-[2px]"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.26) 0%, rgba(255,255,255,0.16) 40%, rgba(0,0,0,0.06) 75%, transparent 100%)',
        }}
      />

      {url ? (
        <img
          src={url}
          alt={book.title}
          draggable={false}
          className="h-full w-full select-none rounded-[2px_5px_5px_2px] object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col justify-between rounded-[2px_5px_5px_2px] p-3"
          style={{
            backgroundColor: book.coverColor,
            color: inkColor,
            backgroundImage:
              'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, transparent 45%, rgba(0,0,0,0.14) 100%)',
          }}
        >
          <div className="flex h-full w-full flex-col justify-between rounded-[2px] border border-current/20 p-3">
            <div className="flex flex-col gap-2">
              <span className="h-[1px] w-7 bg-current opacity-55" />
              <span className="font-display line-clamp-5 text-[14px] font-semibold leading-snug tracking-[-0.01em]">
                {book.title}
              </span>
            </div>
            {book.author ? (
              <span className="line-clamp-1 text-[10px] font-medium uppercase tracking-[0.12em] opacity-80">
                {book.author}
              </span>
            ) : (
              <span className="text-[9.5px] uppercase tracking-[0.14em] opacity-55">
                {book.pageCount} pp
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
