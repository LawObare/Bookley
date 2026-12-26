import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeft,
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  SlidersHorizontal,
  WarningCircle,
} from '@phosphor-icons/react';
import errorPdfSvg from '@/assets/illustrations/error-pdf.svg';
import { EmptyState } from '@/components/common/EmptyState';
import { PdfPasswordRequiredError } from '@/db/importPdf';
import { db, type BookRecord, type DarkPaperMode, type PageLayoutMode } from '@/db/schema';
import type { ThemeMode } from '@/hooks/useTheme';
import { openPdfDocument } from './pdfEngine';
import { PdfPageCanvas } from './PdfPageCanvas';
import { ReaderSettingsPopover } from './ReaderSettingsPopover';
import {
  clampPage,
  formatPageRange,
  getNextPage,
  getPrefetchWindow,
  getPrevPage,
  getVisiblePages,
  LruCache,
} from './readerUtils';

interface ReaderViewProps {
  book: BookRecord;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onClose: () => void;
}

const PREF_LAYOUT_KEY = 'bookley-reader-layout';
const PREF_DARK_PAPER_KEY = 'bookley-reader-dark-paper';

export function ReaderView({ book, theme, onSetTheme, onClose }: ReaderViewProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState<number>(book.pageCount || 1);
  const [currentPage, setCurrentPage] = useState<number>(clampPage(book.currentPage || 1, book.pageCount || 1));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passwordNeeded, setPasswordNeeded] = useState<{ incorrect: boolean } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [sessionPassword, setSessionPassword] = useState<string | undefined>(undefined);
  const [showSettings, setShowSettings] = useState(false);
  const [zoom, setZoom] = useState(1);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [pageLayout, setPageLayout] = useState<PageLayoutMode>(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(PREF_LAYOUT_KEY) : null;
    return stored === 'single' ? 'single' : 'spread';
  });
  const [darkPaperMode, setDarkPaperMode] = useState<DarkPaperMode>(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(PREF_DARK_PAPER_KEY) : null;
    if (stored === 'sepia' || stored === 'smart' || stored === 'original') return stored;
    return 'original';
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 640,
  });

  // Bounded LRU cache of pre-fetched PDFPageProxy references for instant flipping
  const pageCacheRef = useRef<LruCache<number, pdfjsLib.PDFPageProxy>>(
    new LruCache<number, pdfjsLib.PDFPageProxy>(8),
  );

  // Live bookmarks for this book
  const bookmarks = useLiveQuery(
    () => db.bookmarks.where('bookId').equals(book.id).toArray(),
    [book.id],
    [],
  );

  const effectiveLayout: PageLayoutMode = isMobile ? 'single' : pageLayout;
  const visiblePages = useMemo(
    () => getVisiblePages(currentPage, pageCount, effectiveLayout),
    [currentPage, pageCount, effectiveLayout],
  );
  const currentBookmark = useMemo(
    () => bookmarks.find((bm) => visiblePages.includes(bm.pageNumber)) ?? null,
    [bookmarks, visiblePages],
  );

  // Track responsive viewport breakpoint (< 768px forces single-page)
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Observe reader stage size for crisp dynamic fit-to-screen rendering
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Open PDF document (with session-only password support)
  useEffect(() => {
    let active = true;
    let destroyFn: (() => Promise<void>) | null = null;
    pageCacheRef.current.clear();
    setLoadError(null);

    const load = async () => {
      try {
        const handle = await openPdfDocument(book, sessionPassword);
        if (!active) {
          await handle.destroy();
          return;
        }
        destroyFn = handle.destroy;
        setPasswordNeeded(null);
        setPdfDoc(handle.doc);
        setPageCount(handle.doc.numPages);
        setCurrentPage((prev) => clampPage(prev, handle.doc.numPages));
      } catch (error) {
        if (!active) return;
        if (error instanceof PdfPasswordRequiredError) {
          setPasswordNeeded({ incorrect: error.incorrectPassword });
          return;
        }
        setLoadError(error instanceof Error ? error.message : 'This book could not be opened.');
      }
    };

    void load();

    return () => {
      active = false;
      pageCacheRef.current.clear();
      if (destroyFn) void destroyFn();
    };
  }, [book.id, book.storageKind, sessionPassword]);

  // Pre-warm neighboring pages in the LRU cache for smooth turning
  useEffect(() => {
    if (!pdfDoc) return;
    const neighbors = getPrefetchWindow(visiblePages, pageCount, 2);
    for (const p of neighbors) {
      if (!pageCacheRef.current.get(p)) {
        void pdfDoc
          .getPage(p)
          .then((page) => pageCacheRef.current.set(p, page))
          .catch(() => {});
      }
    }
  }, [pdfDoc, visiblePages, pageCount]);

  // Persist reading progress quietly in Dexie
  const goToPage = useCallback(
    (target: number) => {
      const clamped = clampPage(target, pageCount);
      setCurrentPage(clamped);
      void db.books.update(book.id, {
        currentPage: clamped,
        lastReadAt: new Date().toISOString(),
      });
    },
    [book.id, pageCount],
  );

  const handleNext = useCallback(() => {
    goToPage(getNextPage(currentPage, pageCount, effectiveLayout));
  }, [currentPage, pageCount, effectiveLayout, goToPage]);

  const handlePrev = useCallback(() => {
    goToPage(getPrevPage(currentPage, pageCount, effectiveLayout));
  }, [currentPage, pageCount, effectiveLayout, goToPage]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        handlePrev();
      } else if (event.key === 'Escape') {
        if (showSettings) {
          setShowSettings(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, showSettings, onClose]);

  const handleToggleBookmark = async () => {
    if (currentBookmark) {
      await db.bookmarks.delete(currentBookmark.id);
    } else {
      const targetPage = visiblePages[0];
      await db.bookmarks.put({
        id: crypto.randomUUID(),
        bookId: book.id,
        pageNumber: targetPage,
        label: `Page ${targetPage}`,
        createdAt: new Date().toISOString(),
      });
    }
  };

  const handleChangeLayout = (next: PageLayoutMode) => {
    setPageLayout(next);
    window.localStorage.setItem(PREF_LAYOUT_KEY, next);
  };

  const handleChangeDarkPaper = (next: DarkPaperMode) => {
    setDarkPaperMode(next);
    window.localStorage.setItem(PREF_DARK_PAPER_KEY, next);
  };

  // Compute max width/height for each rendered page inside the open book stage
  const isSpreadRendered = visiblePages.length === 2;
  const pageMaxWidth = Math.max(
    180,
    isSpreadRendered ? (stageSize.width - 28) / 2 : stageSize.width - 20,
  );
  const pageMaxHeight = Math.max(240, stageSize.height - 16);

  const progressPct = pageCount > 1 ? ((visiblePages[0] - 1) / (pageCount - 1)) * 100 : 100;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--desk)] text-[var(--ink)]">
      {/* Minimal Top Bar */}
      <header className="flex h-[50px] shrink-0 items-center justify-between gap-2 px-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to library"
            className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[7px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)]"
          >
            <ArrowLeft size={19} />
          </button>
          <h1 className="font-display truncate text-[15px] font-semibold text-[var(--ink)] sm:text-[16px]">
            {book.title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {/* Compact Zoom Controls */}
          <div className="mr-1 hidden items-center gap-0.5 rounded-[7px] border border-[var(--border)] bg-[var(--paper)] px-1 py-0.5 sm:inline-flex">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-40"
            >
              <MagnifyingGlassMinus size={15} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="Reset zoom"
              className="min-w-[42px] text-center text-[12px] font-medium text-[var(--ink-secondary)]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2.5}
              aria-label="Zoom in"
              className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-40"
            >
              <MagnifyingGlassPlus size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleBookmark()}
            aria-label={currentBookmark ? 'Remove bookmark' : 'Bookmark page'}
            className={`inline-flex h-[36px] w-[36px] items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--paper)] ${
              currentBookmark ? 'text-[var(--primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <BookmarkSimple size={19} weight={currentBookmark ? 'fill' : 'regular'} />
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((prev) => !prev)}
            aria-label="Reading settings"
            aria-expanded={showSettings}
            className={`inline-flex h-[36px] w-[36px] items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--paper)] ${
              showSettings ? 'bg-[var(--paper)] text-[var(--primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
      </header>

      {showSettings && (
        <ReaderSettingsPopover
          theme={theme}
          darkPaperMode={darkPaperMode}
          pageLayout={pageLayout}
          isMobile={isMobile}
          onChangeTheme={onSetTheme}
          onChangeDarkPaperMode={handleChangeDarkPaper}
          onChangePageLayout={handleChangeLayout}
        />
      )}

      {/* Main Open-Book Stage (minimal desk margin for max reading area) */}
      <main
        ref={stageRef}
        className={`relative flex flex-1 items-center justify-center px-2 py-1 sm:px-5 sm:py-2 ${
          zoom > 1 ? 'overflow-auto' : 'overflow-hidden'
        }`}
        onClick={() => {
          if (showSettings) setShowSettings(false);
        }}
      >
        {loadError ? (
          <EmptyState
            illustration={errorPdfSvg}
            illustrationAlt="Error opening PDF"
            title="Could not open this book"
            description={loadError}
            actionLabel="Back to Library"
            onAction={onClose}
          />
        ) : passwordNeeded ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSessionPassword(passwordInput);
            }}
            className="w-full max-w-[360px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              This book is locked
            </h2>
            <p className="mt-1.5 text-[14px] text-[var(--ink-muted)]">
              Enter the password for “{book.title}”. Kept only for this session.
            </p>
            <input
              type="password"
              autoFocus
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="PDF password"
              className="mt-4 w-full rounded-[7px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3.5 py-2.5 text-[14.5px] text-[var(--ink)]"
            />
            {passwordNeeded.incorrect && (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[var(--error)]">
                <WarningCircle size={16} aria-hidden="true" />
                <span>Incorrect password. Please try again.</span>
              </p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-[14px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Back
              </button>
              <button
                type="submit"
                className="rounded-[7px] bg-[var(--primary)] px-4 py-2 text-[14px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
              >
                Unlock
              </button>
            </div>
          </form>
        ) : !pdfDoc ? (
          <p className="text-[14px] text-[var(--ink-muted)]">Opening book…</p>
        ) : (
          <div className="relative flex items-center justify-center">
            {/* Subtle edge navigation arrows on desktop (hidden when zoomed in so panning is uninterrupted) */}
            {zoom <= 1 && visiblePages[0] > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous page"
                className="absolute left-0 z-30 -translate-x-12 hidden h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)] lg:inline-flex"
              >
                <CaretLeft size={22} />
              </button>
            )}

            {/* Physical Open-Book Sheet */}
            <div className="relative flex rounded-[4px] shadow-[0_22px_48px_rgba(35,26,29,0.22),0_2px_8px_rgba(35,26,29,0.08)]">
              {/* Subtle left/right stacked paper-edge strips */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[4px] bottom-[4px] -left-[5px] w-[5px] rounded-l-[2px]"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, var(--border) 0 1px, var(--paper) 1px 2.5px)',
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[4px] -right-[5px] bottom-[4px] w-[5px] rounded-r-[2px]"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, var(--paper) 0 1.5px, var(--border) 1.5px 2.5px)',
                }}
              />

              {visiblePages.map((pNum, index) => {
                const side = isSpreadRendered ? (index === 0 ? 'left' : 'right') : 'single';
                const pageBookmarked = bookmarks.some((bm) => bm.pageNumber === pNum);
                return (
                  <PdfPageCanvas
                    key={pNum}
                    doc={pdfDoc}
                    pageNumber={pNum}
                    maxWidth={pageMaxWidth}
                    maxHeight={pageMaxHeight}
                    zoom={zoom}
                    isDark={theme === 'dark'}
                    darkPaperMode={darkPaperMode}
                    side={side}
                    isBookmarked={pageBookmarked}
                  />
                );
              })}

              {/* Tap-edge page turn zones (only active when not zoomed in so selection/pan stays effortless) */}
              {zoom <= 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous page"
                    onClick={handlePrev}
                    className="absolute inset-y-0 left-0 z-20 w-[14%] cursor-w-resize bg-transparent"
                  />
                  <button
                    type="button"
                    aria-label="Next page"
                    onClick={handleNext}
                    className="absolute inset-y-0 right-0 z-20 w-[14%] cursor-e-resize bg-transparent"
                  />
                </>
              )}
            </div>

            {zoom <= 1 && visiblePages[visiblePages.length - 1] < pageCount && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next page"
                className="absolute right-0 z-30 translate-x-12 hidden h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)] lg:inline-flex"
              >
                <CaretRight size={22} />
              </button>
            )}
          </div>
        )}
      </main>

      {/* Minimal Bottom Hairline Scrubber */}
      <footer className="flex h-[40px] shrink-0 items-center justify-center gap-3 px-4 pb-1 text-[12.5px] text-[var(--ink-muted)]">
        <span className="min-w-[68px] text-right tabular-nums">
          {formatPageRange(visiblePages, pageCount)}
        </span>
        <div className="relative flex w-full max-w-[460px] items-center">
          <div className="h-[2px] w-full rounded-full bg-[var(--border-strong)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-150"
              style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
            />
          </div>
          <input
            type="range"
            min={1}
            max={Math.max(1, pageCount)}
            value={visiblePages[0]}
            onChange={(e) => goToPage(Number(e.target.value))}
            aria-label="Jump to page"
            className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
          />
        </div>
        <span className="min-w-[36px] tabular-nums">{pageCount}</span>
      </footer>
    </div>
  );
}
