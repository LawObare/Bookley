import { useState } from 'react';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { LibraryView } from '@/components/library/LibraryView';
import { db, type BookRecord } from '@/db/schema';
import { useLibrary } from '@/hooks/useLibrary';
import { useTheme } from '@/hooks/useTheme';
import { ReaderView } from '@/reader/ReaderView';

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

  const activeBook = activeBookId ? books.find((b) => b.id === activeBookId) ?? null : null;

  const handleOpenBook = async (book: BookRecord) => {
    // Auto-move to Reading on first open; never auto-mark Finished.
    await db.books.update(book.id, {
      shelf: book.shelf === 'unread' ? 'reading' : book.shelf,
      lastReadAt: new Date().toISOString(),
    });
    setActiveBookId(book.id);
  };

  if (activeBook) {
    return (
      <ReaderView
        book={activeBook}
        theme={theme}
        onSetTheme={setTheme}
        onClose={() => setActiveBookId(null)}
      />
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
