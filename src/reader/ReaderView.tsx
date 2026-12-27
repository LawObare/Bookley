import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { GrabfoldBook, type GrabfoldBookHandle, type PageRef } from 'grabfold/react';
import { createPageTurnSound, type PageTurnSound } from 'grabfold/sound';
import { defaultPageTurnTakes } from 'grabfold/sounds';
import { supportsWebGL, webglFold } from 'grabfold/webgl';
import type * as pdfjsLib from 'pdfjs-dist';
import {
  ArrowLeft,
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  ListBullets,
  MagnifyingGlass,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Notebook,
  SlidersHorizontal,
  WarningCircle,
} from '@phosphor-icons/react';
import errorPdfSvg from '@/assets/illustrations/error-pdf.svg';
import { EmptyState } from '@/components/common/EmptyState';
import { exportBookNotes, triggerJsonDownload } from '@/db/backup';
import { PdfPasswordRequiredError } from '@/db/importPdf';
import {
  db,
  type AnnotationRecord,
  type BookRecord,
  type DarkPaperMode,
  type NormalizedRect,
  type PageLayoutMode,
  type PageTurnMode,
} from '@/db/schema';
import type { ThemeMode } from '@/hooks/useTheme';
import {
  deterministicNoteTilt,
  ERASER_SIZES,
  expandRangeToWholeWords,
  FOUNTAIN_INKS,
  getPreferredNoteFont,
  getUnionNormalizedRect,
  HIGHLIGHTER_TINTS,
  normalizeDomRects,
  type EraserSize,
  type MarkupSubtool,
  type ReaderTool,
} from './annotationUtils';
import {
  getGrabfoldShape,
  grabfoldPositionToPdfPage,
  pageRefToPdfPage,
  pdfPageToGrabfoldPosition,
} from './grabfoldAdapter';
import {
  clampSidebarWidth,
  CONTENTS_DEFAULT_WIDTH,
  CONTENTS_MAX_WIDTH,
  CONTENTS_MIN_WIDTH,
  NOTES_DEFAULT_WIDTH,
  NOTES_MAX_WIDTH,
  NOTES_MIN_WIDTH,
} from './outlineUtils';
import { extractOutline, openPdfDocument, type PdfOutlineItem } from './pdfEngine';
import { PdfPageCanvas, renderPdfPageToCanvas } from './PdfPageCanvas';
import { extractBookPageTexts, findTextMatchesInPages } from './pdfSearch';
import {
  ContentsPanel,
  NotesBookmarksPanel,
  ReaderMobileSheet,
  type ReaderMobileSheetTab,
} from './ReaderDrawer';
import { ReaderSearchBar } from './ReaderSearchBar';
import { ReaderSettingsPopover } from './ReaderSettingsPopover';
import {
  clampPage,
  formatPageRange,
  getDarkPaperFilter,
  getNextPage,
  getPrefetchWindow,
  getPrevPage,
  getVisiblePages,
  isCompactViewport,
  LruCache,
} from './readerUtils';
import {
  SelectionApplyButton,
  SelectionContextMenu,
  SelectionLookupButton,
  SelectionLookupPopover,
  type SelectionRect,
} from './SelectionLookupPopover';
import { cleanLookupQuery, type LookupContext } from './webLookup';
import { WritingDock } from './WritingDock';

interface PageSelectionPayload {
  text: string;
  anchorRect: SelectionRect;
  pageNumber?: number;
  noteAnchor?: { x: number; y: number };
  selectionRects?: NormalizedRect[];
  context?: LookupContext;
}

interface ReaderViewProps {
  book: BookRecord;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onClose: () => void;
}

const PREF_LAYOUT_KEY = 'bookley-reader-layout';
const PREF_DARK_PAPER_KEY = 'bookley-reader-dark-paper';
const PREF_TURN_MODE_KEY = 'bookley-reader-turn-mode';
const PREF_TURN_SOUND_KEY = 'bookley-reader-turn-sound';
const PREF_CONTENTS_OPEN_KEY = 'bookley-reader-contents-open';
const PREF_NOTES_OPEN_KEY = 'bookley-reader-notes-open';
const PREF_CONTENTS_WIDTH_KEY = 'bookley-reader-contents-width';
const PREF_NOTES_WIDTH_KEY = 'bookley-reader-notes-width';

export function ReaderView({ book, theme, onSetTheme, onClose }: ReaderViewProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState<number>(book.pageCount || 1);
  const [pageRatio, setPageRatio] = useState<number>(0.75);
  const [currentPage, setCurrentPage] = useState<number>(
    clampPage(book.currentPage || 1, book.pageCount || 1),
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passwordNeeded, setPasswordNeeded] = useState<{ incorrect: boolean } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [sessionPassword, setSessionPassword] = useState<string | undefined>(undefined);
  const [showSettings, setShowSettings] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState<ReaderMobileSheetTab | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageTexts, setPageTexts] = useState<string[] | null>(null);
  const [isIndexingSearch, setIsIndexingSearch] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);
  const [zoom, setZoom] = useState(1);
  const [activeTool, setActiveTool] = useState<ReaderTool>('read');
  const [markupSubtool, setMarkupSubtool] = useState<MarkupSubtool>('strike');
  const [activeInkColor, setActiveInkColor] = useState<string>(FOUNTAIN_INKS[0].color);
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>(
    HIGHLIGHTER_TINTS[0].color,
  );
  const [eraserSize, setEraserSize] = useState<EraserSize>('M');
  const eraserRadius = ERASER_SIZES.find((s) => s.id === eraserSize)?.radius ?? 20;
  const [undoStack, setUndoStack] = useState<AnnotationRecord[][]>([]);
  const [redoStack, setRedoStack] = useState<AnnotationRecord[][]>([]);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? isCompactViewport(window.innerWidth, window.innerHeight)
      : false,
  );
  const [chromeHidden, setChromeHidden] = useState(false);
  const [readerNotice, setReaderNotice] = useState<{
    message: string;
    isError?: boolean;
  } | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const [contentsWidth, setContentsWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return CONTENTS_DEFAULT_WIDTH;
    const raw = Number(window.localStorage.getItem(PREF_CONTENTS_WIDTH_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : CONTENTS_DEFAULT_WIDTH;
  });
  const [notesWidth, setNotesWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return NOTES_DEFAULT_WIDTH;
    const raw = Number(window.localStorage.getItem(PREF_NOTES_WIDTH_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : NOTES_DEFAULT_WIDTH;
  });
  const [pageLayout, setPageLayout] = useState<PageLayoutMode>(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(PREF_LAYOUT_KEY) : null;
    return stored === 'single' ? 'single' : 'spread';
  });
  const [showContents, setShowContents] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const stored = window.localStorage.getItem(PREF_CONTENTS_OPEN_KEY);
    if (stored === 'true' || stored === 'false') return stored === 'true';
    const layout = window.localStorage.getItem(PREF_LAYOUT_KEY);
    return window.innerWidth >= 1200 && layout === 'single';
  });
  const [showNotes, setShowNotes] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const stored = window.localStorage.getItem(PREF_NOTES_OPEN_KEY);
    if (stored === 'true' || stored === 'false') return stored === 'true';
    const layout = window.localStorage.getItem(PREF_LAYOUT_KEY);
    return window.innerWidth >= 1200 && layout === 'single';
  });
  const [darkPaperMode, setDarkPaperMode] = useState<DarkPaperMode>(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(PREF_DARK_PAPER_KEY) : null;
    if (stored === 'sepia' || stored === 'smart' || stored === 'original') return stored;
    return 'original';
  });
  const [pageTurnMode, setPageTurnMode] = useState<PageTurnMode>(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(PREF_TURN_MODE_KEY) : null;
    return stored === 'curl' ? 'curl' : 'fold';
  });
  const [pageTurnSound, setPageTurnSound] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(PREF_TURN_SOUND_KEY) === 'true';
  });
  const [selectionMenu, setSelectionMenu] = useState<
    (PageSelectionPayload & { clientX: number; clientY: number }) | null
  >(null);
  const [floatingSelection, setFloatingSelection] = useState<PageSelectionPayload | null>(null);
  const [lookupState, setLookupState] = useState<
    (Omit<PageSelectionPayload, 'text'> & { query: string }) | null
  >(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const bookHandleRef = useRef<GrabfoldBookHandle>(null);
  const soundRef = useRef<PageTurnSound | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const tapStartRef = useRef<{ x: number; y: number; time: number; pointerId: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 640,
  });

  const pageCacheRef = useRef<LruCache<number, pdfjsLib.PDFPageProxy>>(
    new LruCache<number, pdfjsLib.PDFPageProxy>(8),
  );
  const textureCacheRef = useRef<LruCache<string, HTMLCanvasElement>>(
    new LruCache<string, HTMLCanvasElement>(12),
  );

  // Live bookmarks & annotations for this book
  const bookmarks = useLiveQuery(
    () => db.bookmarks.where('bookId').equals(book.id).toArray(),
    [book.id],
    [],
  );
  const annotations = useLiveQuery(
    () => db.annotations.where('bookId').equals(book.id).toArray(),
    [book.id],
    [],
  );

  const searchMatches = useMemo(
    () => (pageTexts && searchQuery.trim() ? findTextMatchesInPages(pageTexts, searchQuery) : []),
    [pageTexts, searchQuery],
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

  const grabfoldShape = useMemo(
    () => getGrabfoldShape(pageCount, effectiveLayout),
    [pageCount, effectiveLayout],
  );
  const grabfoldPosition = useMemo(
    () => pdfPageToGrabfoldPosition(currentPage, pageCount, effectiveLayout),
    [currentPage, pageCount, effectiveLayout],
  );

  // Manage optional Web Audio page-turn sound (OFF by default)
  useEffect(() => {
    const sound = createPageTurnSound({
      takes: defaultPageTurnTakes,
      volume: 0.45,
      muted: true,
    });
    soundRef.current = sound;
    return () => {
      sound.dispose();
      soundRef.current = null;
    };
  }, []);

  useEffect(() => {
    const sound = soundRef.current;
    if (!sound) return;
    sound.muted = !pageTurnSound;
    if (pageTurnSound) {
      void sound.preload().catch(() => {});
    }
  }, [pageTurnSound]);

  // Track responsive viewport breakpoint (phones stay single-page in portrait AND landscape)
  useEffect(() => {
    const onResize = () => {
      setIsMobile(isCompactViewport(window.innerWidth, window.innerHeight));
      setViewportWidth(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Auto-restore immersive reader chrome whenever an overlay, tool, or zoom activates
  useEffect(() => {
    if (
      !isMobile ||
      activeTool !== 'read' ||
      zoom > 1 ||
      showSearch ||
      showSettings ||
      Boolean(mobileSheetTab) ||
      Boolean(lookupState)
    ) {
      setChromeHidden(false);
    }
  }, [isMobile, activeTool, zoom, showSearch, showSettings, mobileSheetTab, lookupState]);

  // Prevent native browser pinch-zoom inside the stage so our custom pinch handler runs smoothly
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, []);

  // Clear pending tap / notice timers on unmount
  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) clearTimeout(singleTapTimerRef.current);
      if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Observe reader stage size for crisp zoomed rendering and WebGL textures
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

  // Open PDF document (with session-only password support & aspect ratio detection)
  useEffect(() => {
    let active = true;
    let destroyFn: (() => Promise<void>) | null = null;
    pageCacheRef.current.clear();
    textureCacheRef.current.clear();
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
        setPageTexts(null);
        setCurrentPage((prev) => clampPage(prev, handle.doc.numPages));

        // Extract embedded table of contents (if present)
        void extractOutline(handle.doc).then((items) => {
          if (active) setOutline(items);
        });

        // Sample page 1 aspect ratio so the open book matches the PDF's real proportions
        try {
          const firstPage = await handle.doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (active && vp.width > 0 && vp.height > 0) {
            const ratio = Math.max(0.45, Math.min(2.0, vp.width / vp.height));
            setPageRatio(ratio);
          }
        } catch {
          // Keep default 3:4 ratio
        }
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
      textureCacheRef.current.clear();
      if (destroyFn) void destroyFn();
    };
  }, [book.id, book.storageKind, sessionPassword]);

  // Clear WebGL texture cache when theme or dark paper filter changes
  useEffect(() => {
    textureCacheRef.current.clear();
  }, [theme, darkPaperMode, effectiveLayout]);

  // Pre-warm neighboring pages in the LRU cache for smooth turning (smaller radius on mobile)
  useEffect(() => {
    if (!pdfDoc) return;
    const neighbors = getPrefetchWindow(visiblePages, pageCount, isMobile ? 1 : 2);
    for (const p of neighbors) {
      if (!pageCacheRef.current.get(p)) {
        void pdfDoc
          .getPage(p)
          .then((page) => pageCacheRef.current.set(p, page))
          .catch(() => {});
      }
    }
  }, [pdfDoc, visiblePages, pageCount, isMobile]);

  // Lazily extract PDF text the first time the user opens Ctrl+F search
  useEffect(() => {
    if (!showSearch || !pdfDoc || pageTexts !== null) return;
    const controller = new AbortController();
    setIsIndexingSearch(true);
    void extractBookPageTexts(pdfDoc, controller.signal)
      .then((texts) => {
        if (!controller.signal.aborted) {
          setPageTexts(texts);
          setIsIndexingSearch(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsIndexingSearch(false);
        }
      });
    return () => controller.abort();
  }, [showSearch, pdfDoc, pageTexts]);

  useEffect(() => {
    setActiveMatchIndex(0);
  }, [searchQuery]);

  // Reset scroll to the top of the page when changing pages while zoomed in
  useEffect(() => {
    if (zoom > 1 && stageRef.current) {
      stageRef.current.scrollTop = 0;
    }
  }, [currentPage, zoom]);

  // Persist reading progress quietly in Dexie
  const persistPage = useCallback(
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

  const handleScrub = useCallback(
    (targetPage: number) => {
      const clamped = clampPage(targetPage, pageCount);
      persistPage(clamped);
      if (zoom <= 1 && bookHandleRef.current) {
        bookHandleRef.current.jumpTo(
          pdfPageToGrabfoldPosition(clamped, pageCount, effectiveLayout),
        );
      }
    },
    [pageCount, persistPage, zoom, effectiveLayout],
  );

  const handleNext = useCallback(() => {
    if (zoom <= 1 && bookHandleRef.current) {
      void bookHandleRef.current.next();
      return;
    }
    persistPage(getNextPage(currentPage, pageCount, effectiveLayout));
  }, [zoom, currentPage, pageCount, effectiveLayout, persistPage]);

  const handlePrev = useCallback(() => {
    if (zoom <= 1 && bookHandleRef.current) {
      void bookHandleRef.current.prev();
      return;
    }
    persistPage(getPrevPage(currentPage, pageCount, effectiveLayout));
  }, [zoom, currentPage, pageCount, effectiveLayout, persistPage]);

  const handleToggleBookmark = useCallback(async () => {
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
  }, [currentBookmark, visiblePages, book.id]);

  const handleSelectSearchMatch = useCallback(
    (index: number) => {
      const match = searchMatches[index];
      if (!match) return;
      setActiveMatchIndex(index);
      handleScrub(match.pageNumber);
    },
    [searchMatches, handleScrub],
  );

  const showReaderNotice = useCallback((message: string, isError = false) => {
    setReaderNotice({ message, isError });
    if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      setReaderNotice(null);
    }, 2800);
  }, []);

  const handleExportNotes = useCallback(async () => {
    try {
      const json = await exportBookNotes(book.id);
      const slug =
        book.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'book';
      const outcome = await triggerJsonDownload(`${slug}.bookley.json`, json);
      if (outcome === 'saved') {
        showReaderNotice('Notes saved to Documents/Bookley.');
      } else if (outcome === 'downloaded') {
        showReaderNotice('Notes exported.');
      }
    } catch {
      showReaderNotice('Could not export notes.', true);
    }
  }, [book.id, book.title, showReaderNotice]);

  const readPageSelection = useCallback((snapToWords = false): PageSelectionPayload | null => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;

    let range = selection.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const el = node instanceof Element ? node : node.parentElement;
    const pageEl = el?.closest('[data-page-number]') ?? null;
    if (!pageEl || !stageRef.current?.contains(pageEl)) return null;

    const textLayer = pageEl.querySelector('.textLayer');
    if (snapToWords && textLayer) {
      const snapped = expandRangeToWholeWords(range, textLayer);
      if (snapped.toString() !== range.toString()) {
        try {
          selection.removeAllRanges();
          selection.addRange(snapped);
          range = snapped;
        } catch {
          // Keep original range if browser refuses range replacement
        }
      }
    }

    const text = cleanLookupQuery(range.toString());
    if (!text) return null;

    const rect = range.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) return null;

    const pageAttr = Number(pageEl.getAttribute('data-page-number'));
    const pageNumber = Number.isFinite(pageAttr) && pageAttr >= 1 ? pageAttr : undefined;
    const canvasEl = pageEl.querySelector('[data-page-canvas]');
    let noteAnchor: { x: number; y: number } | undefined;
    let selectionRects: NormalizedRect[] | undefined;
    if (canvasEl) {
      const cRect = canvasEl.getBoundingClientRect();
      if (cRect.width > 0 && cRect.height > 0) {
        const rects = normalizeDomRects(range.getClientRects(), cRect);
        if (rects.length > 0) selectionRects = rects;
        const rectTopNorm = (rect.top - cRect.top) / cRect.height;
        const rectBotNorm = (rect.bottom - cRect.top) / cRect.height;
        const y =
          rectTopNorm >= 0.075
            ? Math.max(0.01, rectTopNorm - 0.048)
            : Math.min(0.92, rectBotNorm + 0.026);
        noteAnchor = {
          x: Math.max(0.02, Math.min(0.84, (rect.left - cRect.left) / cRect.width)),
          y,
        };
      }
    }

    let context: LookupContext | undefined;
    if (textLayer) {
      let fullText = '';
      let selStart = -1;
      let selEnd = -1;
      const walker = document.createTreeWalker(textLayer, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        const val = current.textContent ?? '';
        if (val.length > 0) {
          if (fullText.length > 0 && !/\s$/.test(fullText) && !/^\s/.test(val)) {
            fullText += ' ';
          }
          const nodeStart = fullText.length;
          if (current === range.startContainer) {
            selStart = nodeStart + range.startOffset;
          }
          if (current === range.endContainer) {
            selEnd = nodeStart + range.endOffset;
          }
          fullText += val;
        }
        current = walker.nextNode();
      }
      if (selStart >= 0 && selEnd >= selStart) {
        const rawBefore = fullText.slice(Math.max(0, selStart - 140), selStart);
        const rawAfter = fullText.slice(selEnd, Math.min(fullText.length, selEnd + 140));
        const beforeParts = rawBefore.split(/[.!?]\s+/);
        const before = (beforeParts[beforeParts.length - 1] ?? '').replace(/\s+/g, ' ').trim();
        const afterMatch = rawAfter.match(/^(.*?[.!?])(?:\s|$)/);
        const after = (afterMatch ? afterMatch[1] : rawAfter).replace(/\s+/g, ' ').trim();
        const sentence = `${before} ${text} ${after}`.replace(/\s+/g, ' ').trim();
        if (before || after) {
          context = { sentence, before, after };
        }
      }
    }

    return {
      text,
      anchorRect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
      },
      pageNumber,
      noteAnchor,
      selectionRects,
      context,
    };
  }, []);

  // Dismiss lookup & context menus when switching away from Read mode or turning pages
  useEffect(() => {
    if (activeTool !== 'read') {
      setSelectionMenu(null);
      setFloatingSelection(null);
      setLookupState(null);
    }
  }, [activeTool]);

  useEffect(() => {
    setSelectionMenu(null);
    setFloatingSelection(null);
    setLookupState(null);
    if (singleTapTimerRef.current !== null) {
      clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  }, [currentPage]);

  // Unified floating lookup icon (Read) & touch apply pill (Highlight/Markup)
  useEffect(() => {
    const wantsFloatingSelection =
      activeTool === 'read' ||
      (isMobile && (activeTool === 'highlight' || activeTool === 'markup'));
    if (!wantsFloatingSelection) {
      setFloatingSelection(null);
      return;
    }

    let selectionTimer: ReturnType<typeof setTimeout> | null = null;
    let pointerTimer: ReturnType<typeof setTimeout> | null = null;

    const onPointerUp = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-note-editor]')) return;
      if (pointerTimer !== null) clearTimeout(pointerTimer);
      // Only auto-snap on mouse release so Android selection handles are never fought
      const shouldSnap = e.pointerType === 'mouse' && activeTool === 'read';
      pointerTimer = setTimeout(() => {
        setFloatingSelection(readPageSelection(shouldSnap));
      }, 10);
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        if (selectionTimer !== null) {
          clearTimeout(selectionTimer);
          selectionTimer = null;
        }
        setFloatingSelection(null);
        return;
      }
      if (selectionTimer !== null) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        setFloatingSelection(readPageSelection(false));
      }, 220);
    };

    const stage = stageRef.current;
    const onScroll = () => setFloatingSelection(null);

    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('selectionchange', onSelectionChange);
    stage?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('selectionchange', onSelectionChange);
      stage?.removeEventListener('scroll', onScroll);
      if (selectionTimer !== null) clearTimeout(selectionTimer);
      if (pointerTimer !== null) clearTimeout(pointerTimer);
    };
  }, [activeTool, isMobile, readPageSelection]);

  // Annotation CRUD with undo/redo snapshots persisted in Dexie
  const pushUndoSnapshot = useCallback(() => {
    setUndoStack((prev) => [...prev.slice(-29), annotations]);
    setRedoStack([]);
  }, [annotations]);

  const handleAddAnnotation = useCallback(
    (record: AnnotationRecord) => {
      pushUndoSnapshot();
      void db.annotations.put(record);
    },
    [pushUndoSnapshot],
  );

  const handleAddAnnotations = useCallback(
    (records: AnnotationRecord[]) => {
      if (records.length === 0) return;
      pushUndoSnapshot();
      void db.annotations.bulkPut(records);
    },
    [pushUndoSnapshot],
  );

  const handleUpdateAnnotation = useCallback(
    (record: AnnotationRecord) => {
      pushUndoSnapshot();
      void db.annotations.put(record);
    },
    [pushUndoSnapshot],
  );

  const handleDeleteAnnotation = useCallback(
    (id: string) => {
      pushUndoSnapshot();
      void db.annotations.delete(id);
    },
    [pushUndoSnapshot],
  );

  const handleApplyPageAnnotations = useCallback(
    (pageNumber: number, nextPageAnnotations: AnnotationRecord[]) => {
      pushUndoSnapshot();
      void db.transaction('rw', db.annotations, async () => {
        await db.annotations
          .where('[bookId+pageNumber]')
          .equals([book.id, pageNumber])
          .delete();
        if (nextPageAnnotations.length > 0) {
          await db.annotations.bulkPut(nextPageAnnotations);
        }
      });
    },
    [book.id, pushUndoSnapshot],
  );

  const restoreAnnotationsSnapshot = useCallback(
    async (snapshot: AnnotationRecord[]) => {
      await db.transaction('rw', db.annotations, async () => {
        await db.annotations.where('bookId').equals(book.id).delete();
        if (snapshot.length > 0) {
          await db.annotations.bulkPut(snapshot);
        }
      });
    },
    [book.id],
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev, annotations]);
    setUndoStack((prev) => prev.slice(0, -1));
    void restoreAnnotationsSnapshot(prevSnapshot);
  }, [undoStack, annotations, restoreAnnotationsSnapshot]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, annotations]);
    setRedoStack((prev) => prev.slice(0, -1));
    void restoreAnnotationsSnapshot(nextSnapshot);
  }, [redoStack, annotations, restoreAnnotationsSnapshot]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setShowSettings(false);
        setShowSearch(true);
        return;
      }
      if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
          event.preventDefault();
          handleUndo();
          return;
        }
      }
      if (mod && ((event.key.toLowerCase() === 'z' && event.shiftKey) || event.key.toLowerCase() === 'y')) {
        if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
          event.preventDefault();
          handleRedo();
          return;
        }
      }
      if (mod && (event.key === '=' || event.key === '+')) {
        event.preventDefault();
        setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))));
        return;
      }
      if (mod && event.key === '-') {
        event.preventDefault();
        setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
        return;
      }
      if (mod && event.key === '0') {
        event.preventDefault();
        setZoom(1);
        return;
      }

      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        if (event.key === 'Escape' && showSearch) {
          setShowSearch(false);
        }
        return;
      }

      const toolKeys: Record<string, ReaderTool> = {
        '1': 'read',
        '2': 'note',
        '3': 'highlight',
        '4': 'markup',
        '5': 'pen',
        '6': 'eraser',
      };
      if (!mod && toolKeys[event.key]) {
        event.preventDefault();
        setActiveTool(toolKeys[event.key]);
        return;
      }

      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        handleNext();
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        handlePrev();
      } else if (event.key === ' ') {
        event.preventDefault();
        if (event.shiftKey) handlePrev();
        else handleNext();
      } else if (event.key.toLowerCase() === 'b' && !mod) {
        event.preventDefault();
        void handleToggleBookmark();
      } else if (event.key === 'Escape') {
        if (lookupState) {
          setLookupState(null);
        } else if (selectionMenu) {
          setSelectionMenu(null);
        } else if (showSearch) {
          setShowSearch(false);
        } else if (showSettings) {
          setShowSettings(false);
        } else if (mobileSheetTab) {
          setMobileSheetTab(null);
        } else if (activeTool !== 'read') {
          setActiveTool('read');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleNext,
    handlePrev,
    handleToggleBookmark,
    handleUndo,
    handleRedo,
    lookupState,
    selectionMenu,
    showSearch,
    showSettings,
    mobileSheetTab,
    activeTool,
    onClose,
  ]);

  // Android hardware/gesture Back button integration (dismiss overlays before leaving Reader)
  useEffect(() => {
    const onBookleyBack = (event: Event) => {
      if (lookupState) {
        event.preventDefault();
        setLookupState(null);
      } else if (selectionMenu) {
        event.preventDefault();
        setSelectionMenu(null);
      } else if (showSearch) {
        event.preventDefault();
        setShowSearch(false);
      } else if (showSettings) {
        event.preventDefault();
        setShowSettings(false);
      } else if (mobileSheetTab) {
        event.preventDefault();
        setMobileSheetTab(null);
      } else if (activeTool !== 'read') {
        event.preventDefault();
        setActiveTool('read');
      } else if (zoom > 1) {
        event.preventDefault();
        setZoom(1);
      } else if (chromeHidden) {
        event.preventDefault();
        setChromeHidden(false);
      }
    };
    window.addEventListener('bookley-back', onBookleyBack);
    return () => window.removeEventListener('bookley-back', onBookleyBack);
  }, [lookupState, selectionMenu, showSearch, showSettings, mobileSheetTab, activeTool, zoom, chromeHidden]);

  const handleToggleContents = () => {
    if (isMobile) {
      setShowSettings(false);
      setShowSearch(false);
      setMobileSheetTab((prev) => (prev === 'contents' ? null : 'contents'));
      return;
    }
    setShowContents((prev) => {
      const next = !prev;
      window.localStorage.setItem(PREF_CONTENTS_OPEN_KEY, String(next));
      return next;
    });
  };

  const handleToggleNotes = () => {
    if (isMobile) {
      setShowSettings(false);
      setShowSearch(false);
      setMobileSheetTab((prev) => (prev === 'notes' || prev === 'bookmarks' ? null : 'notes'));
      return;
    }
    setShowNotes((prev) => {
      const next = !prev;
      window.localStorage.setItem(PREF_NOTES_OPEN_KEY, String(next));
      return next;
    });
  };

  const handleChangeLayout = (next: PageLayoutMode) => {
    setPageLayout(next);
    window.localStorage.setItem(PREF_LAYOUT_KEY, next);
  };

  const handleChangeDarkPaper = (next: DarkPaperMode) => {
    setDarkPaperMode(next);
    window.localStorage.setItem(PREF_DARK_PAPER_KEY, next);
  };

  const handleChangeTurnMode = (next: PageTurnMode) => {
    setPageTurnMode(next);
    window.localStorage.setItem(PREF_TURN_MODE_KEY, next);
  };

  const handleChangeTurnSound = (enabled: boolean) => {
    setPageTurnSound(enabled);
    window.localStorage.setItem(PREF_TURN_SOUND_KEY, String(enabled));
  };

  const darkFilter = getDarkPaperFilter(theme === 'dark', darkPaperMode);

  // Optional GPU cylinder curl via grabfold/webgl (gracefully falls back to DOM fold)
  const foldRenderer = useMemo(() => {
    if (!pdfDoc || pageTurnMode !== 'curl' || !supportsWebGL()) {
      return null;
    }
    return webglFold({
      cache: isMobile ? 6 : 12,
      radius: 0.14,
      segments: isMobile ? 28 : 48,
      maxPixelRatio: isMobile ? 1.5 : 2,
      texture: async (pageRef: PageRef) => {
        const pdfPage = pageRefToPdfPage(pageRef, pageCount, effectiveLayout);
        if (!pdfPage) return null;
        const key = `${pdfPage}-${theme}-${darkPaperMode}-${effectiveLayout}`;
        const cached = textureCacheRef.current.get(key);
        if (cached) return cached;
        const estW = effectiveLayout === 'spread' ? stageSize.width / 2 : stageSize.width;
        const estH = stageSize.height;
        const canvas = await renderPdfPageToCanvas(
          pdfDoc,
          pdfPage,
          Math.max(300, estW),
          Math.max(400, estH),
          darkFilter,
        );
        textureCacheRef.current.set(key, canvas);
        return canvas;
      },
    });
  }, [
    pdfDoc,
    pageTurnMode,
    pageCount,
    effectiveLayout,
    theme,
    darkPaperMode,
    stageSize.width,
    stageSize.height,
    darkFilter,
    isMobile,
  ]);

  const renderGrabfoldPage = useCallback(
    (pageRef: PageRef) => {
      if (!pdfDoc) return null;
      const pdfPage = pageRefToPdfPage(pageRef, pageCount, effectiveLayout);
      if (!pdfPage) {
        return <div className="h-full w-full bg-[var(--paper)]" aria-hidden="true" />;
      }
      const isBookmarked = bookmarks.some((bm) => bm.pageNumber === pdfPage);
      const pageAnnotations = annotations.filter((ann) => ann.pageNumber === pdfPage);
      return (
        <PdfPageCanvas
          doc={pdfDoc}
          bookId={book.id}
          pageNumber={pdfPage}
          fillContainer
          isDark={theme === 'dark'}
          darkPaperMode={darkPaperMode}
          isCompact={isMobile}
          isBookmarked={isBookmarked}
          annotations={pageAnnotations}
          activeTool={activeTool}
          markupSubtool={markupSubtool}
          activeInkColor={activeInkColor}
          activeHighlightColor={activeHighlightColor}
          eraserRadius={eraserRadius}
          onAddAnnotation={handleAddAnnotation}
          onUpdateAnnotation={handleUpdateAnnotation}
          onDeleteAnnotation={handleDeleteAnnotation}
          onApplyPageAnnotations={handleApplyPageAnnotations}
        />
      );
    },
    [
      pdfDoc,
      book.id,
      pageCount,
      effectiveLayout,
      bookmarks,
      annotations,
      theme,
      darkPaperMode,
      activeTool,
      markupSubtool,
      activeInkColor,
      activeHighlightColor,
      eraserRadius,
      handleAddAnnotation,
      handleUpdateAnnotation,
      handleDeleteAnnotation,
      handleApplyPageAnnotations,
      isMobile,
    ],
  );

  const effectiveContentsWidth = clampSidebarWidth(
    contentsWidth,
    CONTENTS_MIN_WIDTH,
    CONTENTS_MAX_WIDTH,
    viewportWidth,
    !isMobile && showNotes ? Math.min(notesWidth, NOTES_DEFAULT_WIDTH) : 0,
  );
  const effectiveNotesWidth = clampSidebarWidth(
    notesWidth,
    NOTES_MIN_WIDTH,
    NOTES_MAX_WIDTH,
    viewportWidth,
    !isMobile && showContents ? effectiveContentsWidth : 0,
  );

  const handleResizeContents = useCallback(
    (nextWidth: number) => {
      const clamped = clampSidebarWidth(
        nextWidth,
        CONTENTS_MIN_WIDTH,
        CONTENTS_MAX_WIDTH,
        viewportWidth,
        !isMobile && showNotes ? effectiveNotesWidth : 0,
      );
      setContentsWidth(clamped);
      window.localStorage.setItem(PREF_CONTENTS_WIDTH_KEY, String(clamped));
    },
    [viewportWidth, isMobile, showNotes, effectiveNotesWidth],
  );

  const handleResizeNotes = useCallback(
    (nextWidth: number) => {
      const clamped = clampSidebarWidth(
        nextWidth,
        NOTES_MIN_WIDTH,
        NOTES_MAX_WIDTH,
        viewportWidth,
        !isMobile && showContents ? effectiveContentsWidth : 0,
      );
      setNotesWidth(clamped);
      window.localStorage.setItem(PREF_NOTES_WIDTH_KEY, String(clamped));
    },
    [viewportWidth, isMobile, showContents, effectiveContentsWidth],
  );

  const handleResetContentsWidth = useCallback(() => {
    setContentsWidth(CONTENTS_DEFAULT_WIDTH);
    window.localStorage.setItem(PREF_CONTENTS_WIDTH_KEY, String(CONTENTS_DEFAULT_WIDTH));
  }, []);

  const handleResetNotesWidth = useCallback(() => {
    setNotesWidth(NOTES_DEFAULT_WIDTH);
    window.localStorage.setItem(PREF_NOTES_WIDTH_KEY, String(NOTES_DEFAULT_WIDTH));
  }, []);

  const isSpreadRendered = visiblePages.length === 2;
  const zoomedMaxWidth = Math.max(
    180,
    isSpreadRendered ? (stageSize.width - 28) / 2 : stageSize.width - 20,
  );
  const zoomedMaxHeight = Math.max(240, stageSize.height - 16);
  const progressPct = pageCount > 1 ? ((visiblePages[0] - 1) / (pageCount - 1)) * 100 : 100;

  return (
    <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-[var(--desk)] text-[var(--ink)]">
      {/* Minimal Top Bar (auto-hidden during immersive mobile reading) */}
      <header
        className={`safe-pt flex shrink-0 items-center justify-between gap-1 border-b border-[var(--border)] bg-[var(--paper)]/75 px-2 sm:gap-2 sm:px-4 ${
          isMobile && chromeHidden ? 'hidden' : ''
        }`}
      >
        <div className="flex min-w-0 min-h-[50px] items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to library"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[7px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)] sm:h-[36px] sm:w-[36px]"
          >
            <ArrowLeft size={19} />
          </button>
          <button
            type="button"
            onClick={handleToggleContents}
            aria-label="Table of contents"
            aria-expanded={isMobile ? mobileSheetTab === 'contents' : showContents}
            title="Contents"
            className={`inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--desk)] sm:h-[36px] sm:w-[36px] ${
              (isMobile ? mobileSheetTab === 'contents' : showContents)
                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <ListBullets size={19} />
          </button>
          <h1 className="font-display truncate pl-0.5 text-[14.5px] font-semibold text-[var(--ink)] sm:text-[16px]">
            {book.title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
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
            onClick={() => {
              setShowSettings(false);
              setShowSearch((prev) => !prev);
            }}
            aria-label="Search in book"
            aria-expanded={showSearch}
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--paper)] sm:h-[36px] sm:w-[36px] ${
              showSearch ? 'bg-[var(--paper)] text-[var(--primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <MagnifyingGlass size={19} />
          </button>

          <button
            type="button"
            onClick={handleToggleNotes}
            aria-label="Notes and bookmarks"
            aria-expanded={
              isMobile
                ? mobileSheetTab === 'notes' || mobileSheetTab === 'bookmarks'
                : showNotes
            }
            title="Notes & Bookmarks"
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--desk)] sm:h-[36px] sm:w-[36px] ${
              (isMobile
                ? mobileSheetTab === 'notes' || mobileSheetTab === 'bookmarks'
                : showNotes)
                ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Notebook size={19} />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleBookmark()}
            aria-label={currentBookmark ? 'Remove bookmark' : 'Bookmark page'}
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--paper)] sm:h-[36px] sm:w-[36px] ${
              currentBookmark ? 'text-[var(--primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <BookmarkSimple size={19} weight={currentBookmark ? 'fill' : 'regular'} />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setShowSettings((prev) => !prev);
            }}
            aria-label="Reading settings"
            aria-expanded={showSettings}
            className={`inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] transition-colors hover:bg-[var(--paper)] sm:h-[36px] sm:w-[36px] ${
              showSettings ? 'bg-[var(--paper)] text-[var(--primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
      </header>

      {showSearch && (
        <ReaderSearchBar
          query={searchQuery}
          isIndexing={isIndexingSearch}
          matches={searchMatches}
          activeMatchIndex={activeMatchIndex}
          onChangeQuery={setSearchQuery}
          onSelectMatch={handleSelectSearchMatch}
          onNext={() => {
            if (searchMatches.length === 0) return;
            handleSelectSearchMatch((activeMatchIndex + 1) % searchMatches.length);
          }}
          onPrev={() => {
            if (searchMatches.length === 0) return;
            handleSelectSearchMatch(
              (activeMatchIndex - 1 + searchMatches.length) % searchMatches.length,
            );
          }}
          onClose={() => setShowSearch(false)}
        />
      )}

      {showSettings && (
        <ReaderSettingsPopover
          theme={theme}
          darkPaperMode={darkPaperMode}
          pageLayout={pageLayout}
          pageTurnMode={pageTurnMode}
          pageTurnSound={pageTurnSound}
          isMobile={isMobile}
          zoom={zoom}
          onZoomIn={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
          onZoomOut={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
          onResetZoom={() => setZoom(1)}
          onChangeTheme={onSetTheme}
          onChangeDarkPaperMode={handleChangeDarkPaper}
          onChangePageLayout={handleChangeLayout}
          onChangePageTurnMode={handleChangeTurnMode}
          onChangePageTurnSound={handleChangeTurnSound}
          onExportNotes={() => void handleExportNotes()}
        />
      )}

      {isMobile && mobileSheetTab && (
        <ReaderMobileSheet
          outline={outline}
          bookmarks={bookmarks}
          annotations={annotations}
          currentPage={visiblePages[0]}
          initialTab={mobileSheetTab}
          onJumpToPage={(pageNumber) => {
            handleScrub(pageNumber);
            setMobileSheetTab(null);
          }}
          onDeleteBookmark={(id) => void db.bookmarks.delete(id)}
          onDeleteAnnotation={(id) => void db.annotations.delete(id)}
          onExportNotes={() => void handleExportNotes()}
          onClose={() => setMobileSheetTab(null)}
        />
      )}

      {/* Docked 3-Column Desktop Workspace: Contents | Book Stage | Notes & Bookmarks */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!isMobile && showContents && (
          <ContentsPanel
            outline={outline}
            currentPage={visiblePages[0]}
            width={effectiveContentsWidth}
            minWidth={CONTENTS_MIN_WIDTH}
            maxWidth={CONTENTS_MAX_WIDTH}
            onResize={handleResizeContents}
            onResetWidth={handleResetContentsWidth}
            onJumpToPage={(pageNumber) => handleScrub(pageNumber)}
            onClose={handleToggleContents}
          />
        )}

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Compact floating navigation & reset pill while zoomed in */}
          {zoom > 1 && pdfDoc && !loadError && !passwordNeeded && (
            <div
              role="group"
              aria-label="Zoomed page controls"
              className="absolute top-2.5 right-3 z-30 inline-flex items-center gap-0.5 rounded-full border border-[var(--border-strong)] bg-[var(--paper)]/95 px-1 py-0.5 shadow-[0_6px_18px_rgba(35,26,29,0.18)] backdrop-blur-xs"
            >
              <button
                type="button"
                onClick={handlePrev}
                disabled={visiblePages[0] <= 1}
                aria-label="Previous page"
                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-35"
              >
                <CaretLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom"
                className="min-w-[46px] px-1 text-center text-[12px] font-semibold tabular-nums text-[var(--ink)] hover:text-[var(--primary)]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleNext}
                disabled={visiblePages[visiblePages.length - 1] >= pageCount}
                aria-label="Next page"
                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-full text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-35"
              >
                <CaretRight size={16} />
              </button>
            </div>
          )}

          {/* Main Open-Book Stage (minimal desk margin for max reading area) */}
          <main
        ref={stageRef}
        className={`relative flex flex-1 ${
          zoom > 1
            ? 'items-start justify-start overflow-auto p-4'
            : 'items-center justify-center overflow-hidden px-2 py-1 sm:px-5 sm:py-2'
        }`}
        onPointerDown={(e) => {
          const targetNode = e.target as Node | null;
          const isInteractiveTarget =
            targetNode instanceof Element &&
            Boolean(
              targetNode.closest(
                '[role="dialog"], [data-note-editor], [data-note-id], button, input, textarea, select, a',
              ),
            );

          if (e.pointerType === 'touch') {
            touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touchPointersRef.current.size === 2) {
              const pts = Array.from(touchPointersRef.current.values());
              const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
              if (dist > 8) {
                pinchRef.current = { startDist: dist, startZoom: zoomRef.current };
              }
              tapStartRef.current = null;
              if (singleTapTimerRef.current !== null) {
                clearTimeout(singleTapTimerRef.current);
                singleTapTimerRef.current = null;
              }
              return;
            }
            if (
              touchPointersRef.current.size === 1 &&
              activeTool === 'read' &&
              !isInteractiveTarget
            ) {
              tapStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                time: Date.now(),
                pointerId: e.pointerId,
              };
            }
          }

          if (zoom <= 1 || activeTool !== 'read') return;
          const el = stageRef.current;
          if (!el) return;
          if (targetNode && !el.contains(targetNode)) return;
          if (isInteractiveTarget) return;
          const isMiddleClick = e.button === 1;
          const isLeftClickOutsidePage =
            e.button === 0 && !(e.target as Element | null)?.closest('[data-page-number]');
          if (!isMiddleClick && !isLeftClickOutsidePage) return;
          if (isMiddleClick) e.preventDefault();
          panStateRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: el.scrollLeft,
            scrollTop: el.scrollTop,
          };
          el.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
            touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const pinch = pinchRef.current;
            if (pinch && touchPointersRef.current.size >= 2) {
              const pts = Array.from(touchPointersRef.current.values());
              const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
              if (dist > 8) {
                const rawZoom = (dist / pinch.startDist) * pinch.startZoom;
                const clamped = Math.max(1, Math.min(2.5, Math.round(rawZoom * 20) / 20));
                setZoom(clamped);
              }
              return;
            }
            if (
              tapStartRef.current?.pointerId === e.pointerId &&
              Math.hypot(e.clientX - tapStartRef.current.x, e.clientY - tapStartRef.current.y) > 10
            ) {
              tapStartRef.current = null;
            }
          }

          const pan = panStateRef.current;
          const el = stageRef.current;
          if (!pan || !el || pan.pointerId !== e.pointerId) return;
          el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
          el.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
        }}
        onPointerUp={(e) => {
          if (e.pointerType === 'touch') {
            touchPointersRef.current.delete(e.pointerId);
            if (touchPointersRef.current.size < 2 && pinchRef.current) {
              pinchRef.current = null;
              tapStartRef.current = null;
            } else if (
              tapStartRef.current?.pointerId === e.pointerId &&
              Date.now() - tapStartRef.current.time < 260 &&
              activeTool === 'read'
            ) {
              const tap = tapStartRef.current;
              tapStartRef.current = null;
              const sel = window.getSelection();
              const hasSelection = Boolean(sel && !sel.isCollapsed);
              if (!hasSelection) {
                const now = Date.now();
                const prev = lastTapRef.current;
                if (
                  prev &&
                  now - prev.time < 280 &&
                  Math.hypot(tap.x - prev.x, tap.y - prev.y) < 28
                ) {
                  lastTapRef.current = null;
                  if (singleTapTimerRef.current !== null) {
                    clearTimeout(singleTapTimerRef.current);
                    singleTapTimerRef.current = null;
                  }
                  setZoom((z) => (z > 1.05 ? 1 : 1.75));
                } else {
                  lastTapRef.current = { x: tap.x, y: tap.y, time: now };
                  if (isMobile && zoomRef.current <= 1 && stageRef.current) {
                    const rect = stageRef.current.getBoundingClientRect();
                    const ratioX = (tap.x - rect.left) / Math.max(1, rect.width);
                    if (singleTapTimerRef.current !== null) {
                      clearTimeout(singleTapTimerRef.current);
                    }
                    singleTapTimerRef.current = setTimeout(() => {
                      singleTapTimerRef.current = null;
                      if (ratioX < 0.18) {
                        handlePrev();
                      } else if (ratioX > 0.82) {
                        handleNext();
                      } else {
                        setChromeHidden((prevHidden) => !prevHidden);
                      }
                    }, 260);
                  }
                }
              }
            } else if (tapStartRef.current?.pointerId === e.pointerId) {
              tapStartRef.current = null;
            }
          }

          if (panStateRef.current?.pointerId === e.pointerId) {
            try {
              stageRef.current?.releasePointerCapture(e.pointerId);
            } catch {
              // Ignore release error
            }
            panStateRef.current = null;
          }
        }}
        onPointerCancel={(e) => {
          if (e.pointerType === 'touch') {
            touchPointersRef.current.delete(e.pointerId);
            if (touchPointersRef.current.size < 2) {
              pinchRef.current = null;
            }
            tapStartRef.current = null;
          }
          panStateRef.current = null;
        }}
        onClick={() => {
          if (showSettings) setShowSettings(false);
        }}
        onContextMenu={(e) => {
          if (activeTool !== 'read') return;
          const payload = readPageSelection();
          if (!payload) return;
          e.preventDefault();
          setShowSettings(false);
          setSelectionMenu({ ...payload, clientX: e.clientX, clientY: e.clientY });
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
        ) : zoom <= 1 ? (
          <div className="relative flex h-full w-full items-center justify-center">
            {visiblePages[0] > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous page"
                className="absolute left-1 z-30 hidden h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)] lg:inline-flex"
              >
                <CaretLeft size={22} />
              </button>
            )}

            <div className="flex h-full w-full max-w-[1260px] items-center justify-center lg:px-10">
              <GrabfoldBook
                key={`${book.id}-${effectiveLayout}-${pageTurnMode}`}
                ref={bookHandleRef}
                sheets={grabfoldShape.sheets}
                covers="none"
                lastBack={grabfoldShape.lastBack}
                layout={effectiveLayout}
                fit="contain"
                pageRatio={pageRatio}
                position={grabfoldPosition}
                onPositionChange={(pos) => {
                  const nextPdf = grabfoldPositionToPdfPage(pos, pageCount, effectiveLayout);
                  if (nextPdf !== currentPage) {
                    persistPage(nextPdf);
                  }
                }}
                renderPage={renderGrabfoldPage}
                foldRenderer={foldRenderer}
                sound={soundRef.current}
                gestures={activeTool === 'read'}
                peek={activeTool === 'read'}
                flick={activeTool === 'read'}
                thickness={10}
                gutter={0.28}
                shadow={0.38}
                keyboard={false}
                label={book.title}
                className="h-full w-full"
              />
            </div>

            {visiblePages[visiblePages.length - 1] < pageCount && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next page"
                className="absolute right-1 z-30 hidden h-[40px] w-[40px] items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--paper)] hover:text-[var(--ink)] lg:inline-flex"
              >
                <CaretRight size={22} />
              </button>
            )}
          </div>
        ) : (
          /* Zoomed Pan Mode (zoom-locks-drag so panning illustrations never flips pages) */
          <div className="relative m-auto flex rounded-[4px] shadow-[0_22px_48px_rgba(35,26,29,0.22),0_2px_8px_rgba(35,26,29,0.08)]">
            {visiblePages.map((pNum, index) => {
              const side = isSpreadRendered ? (index === 0 ? 'left' : 'right') : 'single';
              const pageBookmarked = bookmarks.some((bm) => bm.pageNumber === pNum);
              const pageAnnotations = annotations.filter((ann) => ann.pageNumber === pNum);
              return (
                <PdfPageCanvas
                  key={pNum}
                  doc={pdfDoc}
                  bookId={book.id}
                  pageNumber={pNum}
                  maxWidth={zoomedMaxWidth}
                  maxHeight={zoomedMaxHeight}
                  zoom={zoom}
                  isDark={theme === 'dark'}
                  darkPaperMode={darkPaperMode}
                  side={side}
                  isCompact={isMobile}
                  isBookmarked={pageBookmarked}
                  annotations={pageAnnotations}
                  activeTool={activeTool}
                  markupSubtool={markupSubtool}
                  activeInkColor={activeInkColor}
                  activeHighlightColor={activeHighlightColor}
                  eraserRadius={eraserRadius}
                  onAddAnnotation={handleAddAnnotation}
                  onUpdateAnnotation={handleUpdateAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                  onApplyPageAnnotations={handleApplyPageAnnotations}
                />
              );
            })}
          </div>
        )}
      </main>

      {/* Writing Dock + Minimal Bottom Hairline Scrubber */}
      <footer
        className={`safe-pb flex shrink-0 flex-col items-center gap-2 px-3 pt-1 pb-2 text-[12.5px] text-[var(--ink-muted)] sm:gap-1.5 sm:px-4 ${
          isMobile && chromeHidden ? 'hidden' : ''
        }`}
      >
        {pdfDoc && !loadError && !passwordNeeded && (
          <WritingDock
            activeTool={activeTool}
            markupSubtool={markupSubtool}
            activeInkColor={activeInkColor}
            activeHighlightColor={activeHighlightColor}
            eraserSize={eraserSize}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onSelectTool={setActiveTool}
            onSelectMarkupSubtool={setMarkupSubtool}
            onSelectInkColor={setActiveInkColor}
            onSelectHighlightColor={setActiveHighlightColor}
            onSelectEraserSize={setEraserSize}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        )}

        <div className="flex h-[32px] w-full max-w-[540px] items-center justify-center gap-3 sm:h-[24px]">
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
              onChange={(e) => handleScrub(Number(e.target.value))}
              aria-label="Jump to page"
              className="absolute inset-0 h-8 w-full cursor-pointer opacity-0 sm:h-6"
            />
          </div>
          <span className="min-w-[36px] tabular-nums">{pageCount}</span>
        </div>
      </footer>
        </div>

        {!isMobile && showNotes && (
          <NotesBookmarksPanel
            outline={outline}
            bookmarks={bookmarks}
            annotations={annotations}
            currentPage={visiblePages[0]}
            width={effectiveNotesWidth}
            minWidth={NOTES_MIN_WIDTH}
            maxWidth={NOTES_MAX_WIDTH}
            onResize={handleResizeNotes}
            onResetWidth={handleResetNotesWidth}
            onJumpToPage={(pageNumber) => handleScrub(pageNumber)}
            onDeleteBookmark={(id) => void db.bookmarks.delete(id)}
            onDeleteAnnotation={(id) => void db.annotations.delete(id)}
            onExportNotes={() => void handleExportNotes()}
            onClose={handleToggleNotes}
          />
        )}
      </div>

      {activeTool === 'read' && floatingSelection && !lookupState && !selectionMenu && (
        <SelectionLookupButton
          anchorRect={floatingSelection.anchorRect}
          text={floatingSelection.text}
          preferBelow={isMobile}
          onLookup={() => {
            setLookupState({
              query: floatingSelection.text,
              anchorRect: floatingSelection.anchorRect,
              pageNumber: floatingSelection.pageNumber,
              noteAnchor: floatingSelection.noteAnchor,
              selectionRects: floatingSelection.selectionRects,
              context: floatingSelection.context,
            });
            setFloatingSelection(null);
          }}
        />
      )}

      {isMobile &&
        (activeTool === 'highlight' || activeTool === 'markup') &&
        floatingSelection &&
        floatingSelection.selectionRects &&
        floatingSelection.selectionRects.length > 0 &&
        floatingSelection.pageNumber && (
          <SelectionApplyButton
            anchorRect={floatingSelection.anchorRect}
            label={
              activeTool === 'highlight'
                ? 'Highlight'
                : markupSubtool === 'underline'
                  ? 'Underline'
                  : markupSubtool === 'circle'
                    ? 'Circle'
                    : 'Strike'
            }
            color={activeTool === 'highlight' ? activeHighlightColor : activeInkColor}
            onApply={() => {
              const now = new Date().toISOString();
              const kind = activeTool === 'highlight' ? 'highlight' : markupSubtool;
              handleAddAnnotation({
                id: crypto.randomUUID(),
                bookId: book.id,
                pageNumber: floatingSelection.pageNumber!,
                kind,
                color: activeTool === 'highlight' ? activeHighlightColor : activeInkColor,
                payload: {
                  kind,
                  rects: floatingSelection.selectionRects!,
                  text: floatingSelection.text,
                },
                createdAt: now,
                updatedAt: now,
              });
              window.getSelection()?.removeAllRanges();
              setFloatingSelection(null);
            }}
            onCancel={() => {
              window.getSelection()?.removeAllRanges();
              setFloatingSelection(null);
            }}
          />
        )}

      {readerNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-[calc(58px+env(safe-area-inset-top,0px))] left-1/2 z-50 -translate-x-1/2 rounded-[7px] border px-3.5 py-2 text-[12.5px] font-medium shadow-[var(--shadow-soft)] ${
            readerNotice.isError
              ? 'border-[var(--error)]/40 bg-[var(--error-bg)] text-[var(--error)]'
              : 'border-[var(--border)] bg-[var(--paper)] text-[var(--ink)]'
          }`}
        >
          {readerNotice.message}
        </div>
      )}

      {selectionMenu && (
        <SelectionContextMenu
          text={selectionMenu.text}
          clientX={selectionMenu.clientX}
          clientY={selectionMenu.clientY}
          onLookup={() => {
            setLookupState({
              query: selectionMenu.text,
              anchorRect: selectionMenu.anchorRect,
              pageNumber: selectionMenu.pageNumber,
              noteAnchor: selectionMenu.noteAnchor,
              selectionRects: selectionMenu.selectionRects,
              context: selectionMenu.context,
            });
            setSelectionMenu(null);
          }}
          onFindInBook={() => {
            setShowSettings(false);
            setShowSearch(true);
            setSearchQuery(selectionMenu.text);
            setSelectionMenu(null);
          }}
          onCopy={() => {
            void navigator.clipboard?.writeText(selectionMenu.text).catch(() => {
              // Ignore clipboard errors silently
            });
            setSelectionMenu(null);
          }}
          onClose={() => setSelectionMenu(null)}
        />
      )}

      {lookupState && (
        <SelectionLookupPopover
          query={lookupState.query}
          anchorRect={lookupState.anchorRect}
          context={lookupState.context}
          canInsertNote={Boolean(lookupState.pageNumber && lookupState.noteAnchor)}
          onInsertNote={(noteText) => {
            if (!lookupState.pageNumber || !lookupState.noteAnchor) return;
            const noteId = crypto.randomUUID();
            const now = new Date().toISOString();
            const isLong = noteText.length > 50;
            const initialX = isLong
              ? Math.min(lookupState.noteAnchor.x, 0.58)
              : lookupState.noteAnchor.x;
            const selRects = lookupState.selectionRects;
            const anchorRect = selRects ? getUnionNormalizedRect(selRects) : null;
            const records: AnnotationRecord[] = [];
            if (selRects && selRects.length > 0) {
              records.push({
                id: crypto.randomUUID(),
                bookId: book.id,
                pageNumber: lookupState.pageNumber,
                kind: 'underline',
                color: activeInkColor,
                payload: {
                  kind: 'underline',
                  rects: selRects,
                  text: lookupState.query,
                },
                createdAt: now,
                updatedAt: now,
              });
            }
            records.push({
              id: noteId,
              bookId: book.id,
              pageNumber: lookupState.pageNumber,
              kind: 'note',
              color: activeInkColor,
              payload: {
                kind: 'note',
                x: initialX,
                y: lookupState.noteAnchor.y,
                width: isLong ? 0.34 : undefined,
                anchorRect: anchorRect ?? undefined,
                size: '2XS',
                font: getPreferredNoteFont(),
                tiltDeg: deterministicNoteTilt(noteId),
                text: noteText,
              },
              createdAt: now,
              updatedAt: now,
            });
            handleAddAnnotations(records);
            window.getSelection()?.removeAllRanges();
            setLookupState(null);
          }}
          onClose={() => setLookupState(null)}
        />
      )}
    </div>
  );
}
