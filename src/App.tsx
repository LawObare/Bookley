import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { LibraryView } from '@/components/library/LibraryView';
import { db, type BookRecord } from '@/db/schema';
import { useLibrary } from '@/hooks/useLibrary';
import { useTheme } from '@/hooks/useTheme';

const ReaderView = lazy(() =>
  import('@/reader/ReaderView').then((mod) => ({ default: mod.ReaderView })),
);

function BookleyApp() {
  const {
    books,
    categories,
    importFiles,
    renameBook,
    updateBookCover,
    setBookShelf,
    setBookCategory,
    createCategory,
    renameCategory,
    updateCategoryDecor,
    reorderBookOnShelf,
    deleteCategory,
    deleteBook,
  } = useLibrary();
  const { theme, setTheme, toggleTheme } = useTheme();
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const pushedHistoryRef = useRef(false);

  const activeBook = activeBookId ? books.find((b) => b.id === activeBookId) ?? null : null;

  useEffect(() => {
    const onPopState = () => {
      pushedHistoryRef.current = false;
      setActiveBookId(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleOpenBook = async (book: BookRecord) => {
    // Auto-move to Reading on first open; never auto-mark Finished.
    await db.books.update(book.id, {
      shelf: book.shelf === 'unread' ? 'reading' : book.shelf,
      lastReadAt: new Date().toISOString(),
    });
    if (!pushedHistoryRef.current) {
      window.history.pushState({ bookleyReader: book.id }, '');
      pushedHistoryRef.current = true;
    }
    setActiveBookId(book.id);
  };

  const handleCloseReader = useCallback(() => {
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
      return;
    }
    setActiveBookId(null);
  }, []);

  if (activeBook) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[var(--desk)] text-[14px] text-[var(--ink-muted)]">
            Opening book…
          </div>
        }
      >
        <ReaderView
          book={activeBook}
          theme={theme}
          onSetTheme={setTheme}
          onClose={handleCloseReader}
        />
      </Suspense>
    );
  }

  return (
    <LibraryView
      books={books}
      categories={categories}
      theme={theme}
      onToggleTheme={toggleTheme}
      onOpenBook={(book) => void handleOpenBook(book)}
      onImportFiles={importFiles}
      onRenameBook={renameBook}
      onUpdateBookCover={updateBookCover}
      onSetShelf={setBookShelf}
      onMoveToCategory={setBookCategory}
      onCreateCategory={createCategory}
      onRenameCategory={renameCategory}
      onUpdateCategoryDecor={updateCategoryDecor}
      onReorderBook={reorderBookOnShelf}
      onDeleteCategory={deleteCategory}
      onDeleteBook={deleteBook}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BookleyApp />
    </ErrorBoundary>
  );
}
