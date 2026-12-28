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
    isLoading,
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
  const activeBookIdRef = useRef<string | null>(null);
  activeBookIdRef.current = activeBookId;

  const activeBook = activeBookId ? books.find((b) => b.id === activeBookId) ?? null : null;

  useEffect(() => {
    const onPopState = () => {
      pushedHistoryRef.current = false;
      setActiveBookId(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleOpenBook = useCallback(async (book: BookRecord) => {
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
  }, []);

  const handleCloseReader = useCallback(() => {
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
      return;
    }
    setActiveBookId(null);
  }, []);

  // Android native hardware Back button & "Open with Bookley" PDF intent support
  useEffect(() => {
    let active = true;
    let removeBack: (() => Promise<void>) | null = null;
    let removeUrlOpen: (() => Promise<void>) | null = null;

    const handleIncomingPdfUrl = async (rawUrl: string) => {
      if (!rawUrl || (!rawUrl.startsWith('content://') && !rawUrl.startsWith('file://'))) {
        return;
      }
      try {
        const { Capacitor } = await import('@capacitor/core');
        let bytes: ArrayBuffer | null = null;
        try {
          const converted = Capacitor.convertFileSrc(rawUrl);
          const res = await fetch(converted);
          if (res.ok) bytes = await res.arrayBuffer();
        } catch {
          // Fall through to Capacitor Filesystem read
        }
        if (!bytes) {
          const { Filesystem } = await import('@capacitor/filesystem');
          const result = await Filesystem.readFile({ path: rawUrl });
          if (typeof result.data === 'string') {
            const { base64ToArrayBuffer } = await import('@/db/storage');
            bytes = base64ToArrayBuffer(result.data);
          } else {
            bytes = await result.data.arrayBuffer();
          }
        }
        const rawSegment = decodeURIComponent(rawUrl.split('/').pop()?.split('?')[0] ?? '');
        const filename = rawSegment.toLowerCase().endsWith('.pdf')
          ? rawSegment
          : `${rawSegment || 'Shared Book'}.pdf`;
        const file = new File([bytes], filename, { type: 'application/pdf' });
        const results = await importFiles([file]);
        const opened = results[0]?.book;
        if (active && opened) {
          await handleOpenBook(opened);
        }
      } catch {
        // Ignore invalid or unreadable external intents quietly
      }
    };

    void (async () => {
      try {
        const { Capacitor } = await import('@capacitor/core');
        if (!Capacitor.isNativePlatform() || !active) return;
        const { App: CapApp } = await import('@capacitor/app');

        const backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
          const evt = new CustomEvent('bookley-back', { cancelable: true });
          window.dispatchEvent(evt);
          if (evt.defaultPrevented) return;
          if (activeBookIdRef.current) {
            handleCloseReader();
            return;
          }
          if (canGoBack) {
            window.history.back();
          } else {
            void CapApp.exitApp();
          }
        });
        removeBack = () => backHandle.remove();

        const urlHandle = await CapApp.addListener('appUrlOpen', ({ url }) => {
          void handleIncomingPdfUrl(url);
        });
        removeUrlOpen = () => urlHandle.remove();

        const launch = await CapApp.getLaunchUrl();
        if (launch?.url) {
          void handleIncomingPdfUrl(launch.url);
        }
      } catch {
        // Ignore on web/desktop runtimes
      }
    })();

    return () => {
      active = false;
      if (removeBack) void removeBack();
      if (removeUrlOpen) void removeUrlOpen();
    };
  }, [handleCloseReader, handleOpenBook, importFiles]);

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
      isLoading={isLoading}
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
