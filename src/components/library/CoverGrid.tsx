import { CircularProgress } from '@/components/common/CircularProgress';
import type { BookRecord, BookShelf, ShelfCategoryRecord } from '@/db/schema';
import { BookContextMenu } from './BookContextMenu';
import { BookCover } from './BookCover';
import { getBookProgressPercent } from './colorUtils';

interface CoverGridProps {
  books: BookRecord[];
  categories: ShelfCategoryRecord[];
  onOpenBook: (book: BookRecord) => void;
  onRenameBook: (book: BookRecord) => void;
  onChangeCover: (book: BookRecord) => void;
  onSetShelf: (book: BookRecord, shelf: BookShelf) => void;
  onMoveToCategory: (book: BookRecord, categoryId: string | null) => void;
  onExportNotes: (book: BookRecord) => void;
  onDeleteBook: (book: BookRecord) => void;
}

export function CoverGrid({
  books,
  categories,
  onOpenBook,
  onRenameBook,
  onChangeCover,
  onSetShelf,
  onMoveToCategory,
  onExportNotes,
  onDeleteBook,
}: CoverGridProps) {
  const renderGrid = (items: BookRecord[]) => (
    <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {items.map((book) => {
        const progress = getBookProgressPercent(book);
        const showProgress =
          book.shelf === 'reading' || book.shelf === 'finished' || book.currentPage > 1;

        return (
          <article key={book.id} className="flex flex-col gap-2.5">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenBook(book)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenBook(book);
                }
              }}
              aria-label={`Open ${book.title}`}
              className="relative cursor-pointer transition-transform duration-150 hover:-translate-y-1"
            >
              <BookCover book={book} />
              {showProgress && (
                <div className="absolute right-2.5 bottom-2 rounded-full bg-[var(--paper)] p-[2px] shadow-[0_4px_12px_rgba(0,0,0,0.18)]">
                  <CircularProgress percent={progress} size={40} strokeWidth={3.5} />
                </div>
              )}
            </div>

            <div className="flex items-start justify-between gap-1">
              <div className="min-w-0 flex-1 cursor-pointer" onClick={() => onOpenBook(book)}>
                <h3 className="font-display line-clamp-2 text-[15px] font-semibold leading-snug text-[var(--ink)]">
                  {book.title}
                </h3>
                {book.author && (
                  <p className="mt-0.5 line-clamp-1 text-[12.5px] text-[var(--ink-muted)]">
                    {book.author}
                  </p>
                )}
              </div>

              <BookContextMenu
                book={book}
                categories={categories}
                onRename={onRenameBook}
                onChangeCover={onChangeCover}
                onSetShelf={onSetShelf}
                onMoveToCategory={onMoveToCategory}
                onExportNotes={onExportNotes}
                onDelete={onDeleteBook}
              />
            </div>
          </article>
        );
      })}
    </div>
  );

  if (categories.length === 0) {
    return renderGrid(books);
  }

  const groups: Array<{ key: string; label: string; items: BookRecord[] }> = [];
  for (const cat of categories) {
    const items = books.filter((b) => b.categoryId === cat.id);
    if (items.length > 0) {
      groups.push({ key: cat.id, label: cat.name, items });
    }
  }
  const general = books.filter(
    (b) => !b.categoryId || !categories.some((c) => c.id === b.categoryId),
  );
  if (general.length > 0) {
    groups.push({ key: 'general', label: 'General', items: general });
  }

  return (
    <div className="flex flex-col gap-10">
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col gap-4">
          <div className="flex items-baseline gap-2.5 border-b border-[var(--border)] pb-2">
            <h2 className="font-display text-[17px] font-semibold text-[var(--ink)]">
              {group.label}
            </h2>
            <span className="text-[12.5px] text-[var(--ink-muted)]">
              {group.items.length} {group.items.length === 1 ? 'book' : 'books'}
            </span>
          </div>
          {renderGrid(group.items)}
        </div>
      ))}
    </div>
  );
}
