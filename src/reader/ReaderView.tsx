import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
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
  applyPinchRubberBand,
  clampZoom,
  computeZoomAnchorScroll,
  MAX_READER_ZOOM,
} from './mobileGestureUtils';
import {
  clampSidebarWidth,
  CONTENTS_DEFAULT_WIDTH,
  CONTENTS_MAX_WIDTH,
  CONTENTS_MIN_WIDTH,
  findChapterTitleForPage,
  NOTES_DEFAULT_WIDTH,
  NOTES_MAX_WIDTH,
  NOTES_MIN_WIDTH,
} from './outlineUtils';
import { BookmarkPopover } from './BookmarkPopover';
import { extractOutline, openPdfDocument, type PdfOutlineItem } from './pdfEngine';
import { preRenderPageToBitmapCache, sharedPageBitmapCache } from './pageBitmapCache';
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
  normalizeBookmarkLabel,
} from './readerUtils';
import {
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
  const [showBookmarkPopover, setShowBookmarkPopover] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState<ReaderMobileSheetTab | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageTexts, setPageTexts] = useState<string[] | null>(null);
  const [isIndexingSearch, setIsIndexingSearch] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);
  const [zoom, setZoom] = useState(1);
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const reduceMotion = useReducedMotion();
  const isPageTurningRef = useRef(false);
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
  const mobilePageTransformRef = useRef<HTMLDivElement>(null);
  const bookHandleRef = useRef<GrabfoldBookHandle>(null);
  const soundRef = useRef<PageTurnSound | null>(null);
  const panStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnGuardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingZoomAnchorRef = useRef<{
    u: number;
    v: number;
    targetScreenX: number;
    targetScreenY: number;
  } | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;

  const findActivePageElement = useCallback((stage: HTMLElement | null): Element | null => {
    if (!stage) return mobilePageTransformRef.current;
    const surface = stage.querySelector('[data-zoom-surface="true"]');
    if (surface && surface.getBoundingClientRect().width > 10) return surface;
    const exact = stage.querySelector(`[data-page-canvas="${currentPageRef.current}"]`);
    if (exact && exact.getBoundingClientRect().width > 10) return exact;
    const first = stage.querySelector('[data-page-canvas]');
    if (first && first.getBoundingClientRect().width > 10) return first;
    return mobilePageTransformRef.current;
  }, []);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 640,
  });
  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;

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

  useEffect(() => {
    setShowBookmarkPopover(false);
  }, [currentPage]);

  useEffect(() => {
    if (!currentBookmark) {
      setShowBookmarkPopover(false);
    }
  }, [currentBookmark]);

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
      showBookmarkPopover ||
      Boolean(mobileSheetTab) ||
      Boolean(lookupState)
    ) {
      setChromeHidden(false);
    }
  }, [
    isMobile,
    activeTool,
    zoom,
    showSearch,
    showSettings,
    showBookmarkPopover,
    mobileSheetTab,
    lookupState,
  ]);

  // Clear pending tap / turn-guard / notice timers on unmount
  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) clearTimeout(singleTapTimerRef.current);
      if (turnGuardTimerRef.current !== null) clearTimeout(turnGuardTimerRef.current);
      if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const handleTurnStart = useCallback(() => {
    isPageTurningRef.current = true;
    if (turnGuardTimerRef.current !== null) clearTimeout(turnGuardTimerRef.current);
    turnGuardTimerRef.current = setTimeout(() => {
      turnGuardTimerRef.current = null;
      isPageTurningRef.current = false;
    }, 900);
  }, []);

  const handleTurnEnd = useCallback(() => {
    if (turnGuardTimerRef.current !== null) {
      clearTimeout(turnGuardTimerRef.current);
      turnGuardTimerRef.current = null;
    }
    isPageTurningRef.current = false;
  }, []);

  // Observe reader stage size while ignoring Android soft-keyboard height shrinks
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const activeEl = document.activeElement;
      const isKeyboardInput =
        activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement;
      setStageSize((prev) => {
        if (
          isMobileRef.current &&
          isKeyboardInput &&
          Math.abs(rect.width - prev.width) < 2 &&
          rect.height < prev.height
        ) {
          return prev;
        }
        if (Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1) {
          return prev;
        }
        return { width: rect.width, height: rect.height };
      });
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
    sharedPageBitmapCache.clear();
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
      sharedPageBitmapCache.clear();
      if (destroyFn) void destroyFn();
    };
  }, [book.id, book.storageKind, sessionPassword]);

  // Clear WebGL texture cache when theme or dark paper filter changes
  useEffect(() => {
    textureCacheRef.current.clear();
  }, [theme, darkPaperMode, effectiveLayout]);

  // Pre-warm neighboring pages (PDFProxy LRU + bounded bitmap snapshots) so fast flips stay at 60fps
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
    if (zoom > 1 || stageSize.width < 10 || stageSize.height < 10) return;

    let cancelled = false;
    const targetW = isMobile
      ? Math.max(180, stageSize.width - 12)
      : Math.max(180, stageSize.width / (effectiveLayout === 'spread' ? 2 : 1));
    const targetH = isMobile
      ? Math.max(220, stageSize.height - 160)
      : Math.max(240, stageSize.height);

    const timer = setTimeout(() => {
      if (isPageTurningRef.current) return;
      void (async () => {
        // Prioritize next page first, then previous, then outer spread neighbors
        const ordered = [...neighbors].sort((a, b) => {
          const aForward = a > visiblePages[visiblePages.length - 1] ? 0 : 1;
          const bForward = b > visiblePages[visiblePages.length - 1] ? 0 : 1;
          if (aForward !== bForward) return aForward - bForward;
          return Math.abs(a - currentPage) - Math.abs(b - currentPage);
        });
        for (const p of ordered) {
          if (cancelled || isPageTurningRef.current) return;
          await preRenderPageToBitmapCache(pdfDoc, book.id, p, targetW, targetH, isMobile);
        }
      })();
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    pdfDoc,
    book.id,
    visiblePages,
    currentPage,
    pageCount,
    isMobile,
    zoom,
    stageSize.width,
    stageSize.height,
    effectiveLayout,
  ]);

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

  // Reset scroll to the top-left of the page ONLY when changing pages while zoomed in
  useEffect(() => {
    if (stageRef.current && zoomRef.current > 1) {
      stageRef.current.scrollTop = 0;
      stageRef.current.scrollLeft = 0;
    }
  }, [currentPage]);

  // Clear live pinch transforms and atomically pin the focal point after zoom commits
  useLayoutEffect(() => {
    const wrap = mobilePageTransformRef.current;
    if (wrap) {
      wrap.style.transform = '';
      wrap.style.transformOrigin = '';
      wrap.style.transition = '';
      wrap.style.willChange = '';
    }
    const stage = stageRef.current;
    if (!stage) {
      pendingZoomAnchorRef.current = null;
      return;
    }
    if (zoom <= 1) {
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
      pendingZoomAnchorRef.current = null;
      return;
    }
    const anchor = pendingZoomAnchorRef.current;
    if (!anchor) return;
    pendingZoomAnchorRef.current = null;
    const pageEl = findActivePageElement(stage);
    if (!pageEl) return;
    const stageRect = stage.getBoundingClientRect();
    const pageRect = pageEl.getBoundingClientRect();
    const newOriginX = pageRect.left - stageRect.left + stage.scrollLeft;
    const newOriginY = pageRect.top - stageRect.top + stage.scrollTop;
    const { scrollLeft, scrollTop } = computeZoomAnchorScroll({
      u: anchor.u,
      v: anchor.v,
      newOriginX,
      newOriginY,
      newWidth: pageRect.width,
      newHeight: pageRect.height,
      targetScreenX: anchor.targetScreenX,
      targetScreenY: anchor.targetScreenY,
    });
    stage.scrollLeft = scrollLeft;
    stage.scrollTop = scrollTop;
  }, [zoom, findActivePageElement]);

  const commitZoomAtPoint = useCallback(
    (
      nextZoom: number,
      focalClientX?: number,
      focalClientY?: number,
      panDeltaX = 0,
      panDeltaY = 0,
    ) => {
      const clamped = clampZoom(nextZoom);
      if (clamped <= 1) {
        pendingZoomAnchorRef.current = null;
        setZoom(1);
        return;
      }
      if (clamped === zoomRef.current) {
        pendingZoomAnchorRef.current = null;
        return;
      }
      const stage = stageRef.current;
      const pageEl = findActivePageElement(stage);
      if (stage && pageEl) {
        const stageRect = stage.getBoundingClientRect();
        const pageRect = pageEl.getBoundingClientRect();
        const fx = focalClientX ?? stageRect.left + stageRect.width / 2;
        const fy = focalClientY ?? stageRect.top + stageRect.height / 2;
        const u = Math.max(0, Math.min(1, (fx - pageRect.left) / Math.max(1, pageRect.width)));
        const v = Math.max(0, Math.min(1, (fy - pageRect.top) / Math.max(1, pageRect.height)));
        pendingZoomAnchorRef.current = {
          u,
          v,
          targetScreenX: fx - stageRect.left + panDeltaX,
          targetScreenY: fy - stageRect.top + panDeltaY,
        };
      }
      setZoom(clamped);
    },
    [findActivePageElement],
  );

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

  // Clean mobile TouchEvent handler: 60fps GPU pinch (any tool) + double-tap & center chrome tap.
  // GrabfoldBook owns 100% of 1-finger page-flip drags at zoom <= 1; native scroll owns zoom > 1.
  useEffect(() => {
    if (!isMobile) return;
    const el = stageRef.current;
    if (!el) return;

    let pinch: {
      startDist: number;
      startMidX: number;
      startMidY: number;
      startZoom: number;
      startScrollLeft: number;
      startScrollTop: number;
      originInPageX: number;
      originInPageY: number;
      pageRectAtStart: DOMRect;
      liveRatio: number;
      tx: number;
      ty: number;
    } | null = null;

    let tap: {
      startX: number;
      startY: number;
      startTime: number;
      hadSelectionOnStart: boolean;
    } | null = null;

    let justPinchedUntil = 0;
    let waitingForAllFingersUp = false;

    const isControlTarget = (target: EventTarget | null) =>
      target instanceof Element &&
      Boolean(target.closest('[role="dialog"], [data-note-editor], button, input, textarea, select, a'));

    const isNoteTarget = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('[data-note-id]'));

    const beginPinch = (touches: TouchList) => {
      const t0 = touches[0];
      const t1 = touches[1];
      const startDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (startDist < 8) return;
      bookHandleRef.current?.book?.cancelDrag();
      const startMidX = (t0.clientX + t1.clientX) / 2;
      const startMidY = (t0.clientY + t1.clientY) / 2;
      const pageEl = findActivePageElement(el);
      const pageRectAtStart = pageEl ? pageEl.getBoundingClientRect() : el.getBoundingClientRect();
      const wrapRect = mobilePageTransformRef.current?.getBoundingClientRect() ?? pageRectAtStart;

      pinch = {
        startDist,
        startMidX,
        startMidY,
        startZoom: zoomRef.current,
        startScrollLeft: el.scrollLeft,
        startScrollTop: el.scrollTop,
        originInPageX: startMidX - wrapRect.left,
        originInPageY: startMidY - wrapRect.top,
        pageRectAtStart,
        liveRatio: 1,
        tx: 0,
        ty: 0,
      };
      tap = null;
      if (singleTapTimerRef.current !== null) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
    };

    const finishPinch = (p: NonNullable<typeof pinch>) => {
      justPinchedUntil = Date.now() + 180;
      const wrap = mobilePageTransformRef.current;
      const finalZoom = clampZoom(p.startZoom * p.liveRatio);
      if (finalZoom === p.startZoom) {
        if (wrap) {
          wrap.style.transition = '';
          wrap.style.transform = '';
          wrap.style.transformOrigin = '';
          wrap.style.willChange = '';
        }
        if (p.startZoom > 1) {
          el.scrollLeft = Math.max(0, p.startScrollLeft - p.tx);
          el.scrollTop = Math.max(0, p.startScrollTop - p.ty);
        }
        return;
      }
      if (finalZoom <= 1) {
        pendingZoomAnchorRef.current = null;
        setZoom(1);
        return;
      }
      const stageRect = el.getBoundingClientRect();
      const u = Math.max(
        0,
        Math.min(1, (p.startMidX - p.pageRectAtStart.left) / Math.max(1, p.pageRectAtStart.width)),
      );
      const v = Math.max(
        0,
        Math.min(1, (p.startMidY - p.pageRectAtStart.top) / Math.max(1, p.pageRectAtStart.height)),
      );
      pendingZoomAnchorRef.current = {
        u,
        v,
        targetScreenX: p.startMidX - stageRect.left + p.tx,
        targetScreenY: p.startMidY - stageRect.top + p.ty,
      };
      setZoom(finalZoom);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isControlTarget(e.target)) return;
      if (e.touches.length >= 2) {
        beginPinch(e.touches);
        return;
      }
      if (e.touches.length === 1) {
        if (Date.now() < justPinchedUntil) return;
        if (activeToolRef.current !== 'read' || isNoteTarget(e.target)) return;
        const t = e.touches[0];
        const sel = window.getSelection();
        tap = {
          startX: t.clientX,
          startY: t.clientY,
          startTime: Date.now(),
          hadSelectionOnStart: Boolean(sel && !sel.isCollapsed),
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        if (!pinch) {
          if (isControlTarget(e.target)) return;
          beginPinch(e.touches);
        }
        if (!pinch) return;
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        if (dist > 8) {
          pinch.liveRatio = applyPinchRubberBand(dist / pinch.startDist, pinch.startZoom);
          pinch.tx = midX - pinch.startMidX;
          pinch.ty = midY - pinch.startMidY;
          const wrap = mobilePageTransformRef.current;
          if (wrap) {
            wrap.style.transition = 'none';
            wrap.style.willChange = 'transform';
            wrap.style.transformOrigin = `${pinch.originInPageX}px ${pinch.originInPageY}px`;
            wrap.style.transform = `translate3d(${pinch.tx}px, ${pinch.ty}px, 0) scale(${pinch.liveRatio})`;
          }
        }
      } else if (waitingForAllFingersUp) {
        e.preventDefault();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        const activePinch = pinch;
        pinch = null;
        if (e.touches.length > 0) {
          waitingForAllFingersUp = true;
        }
        finishPinch(activePinch);
        return;
      }

      if (waitingForAllFingersUp && e.touches.length === 0) {
        waitingForAllFingersUp = false;
        return;
      }

      if (!tap || e.touches.length > 0) return;
      const activeTap = tap;
      tap = null;

      if (Date.now() < justPinchedUntil) return;
      if (bookHandleRef.current?.book?.isTurning) return;
      const changed = e.changedTouches[0];
      if (!changed) return;
      const dx = changed.clientX - activeTap.startX;
      const dy = changed.clientY - activeTap.startY;
      const elapsed = Date.now() - activeTap.startTime;

      const sel = window.getSelection();
      const hasSelection = Boolean(sel && !sel.isCollapsed);
      if (
        Math.hypot(dx, dy) < 10 &&
        elapsed < 250 &&
        !activeTap.hadSelectionOnStart &&
        !hasSelection &&
        activeToolRef.current === 'read'
      ) {
        const now = Date.now();
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 280 &&
          Math.hypot(changed.clientX - prev.x, changed.clientY - prev.y) < 32
        ) {
          lastTapRef.current = null;
          if (singleTapTimerRef.current !== null) {
            clearTimeout(singleTapTimerRef.current);
            singleTapTimerRef.current = null;
          }
          if (zoomRef.current > 1.05) {
            commitZoomAtPoint(1);
          } else {
            commitZoomAtPoint(1.75, changed.clientX, changed.clientY);
          }
        } else {
          lastTapRef.current = { x: changed.clientX, y: changed.clientY, time: now };
          if (zoomRef.current <= 1) {
            if (singleTapTimerRef.current !== null) {
              clearTimeout(singleTapTimerRef.current);
            }
            singleTapTimerRef.current = setTimeout(() => {
              singleTapTimerRef.current = null;
              setChromeHidden((prevHidden) => !prevHidden);
            }, 260);
          }
        }
      }
    };

    const onTouchCancel = () => {
      if (pinch) {
        const activePinch = pinch;
        pinch = null;
        finishPinch(activePinch);
      }
      waitingForAllFingersUp = false;
      tap = null;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [isMobile, commitZoomAtPoint, findActivePageElement]);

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

  const handleSelectTool = useCallback((tool: ReaderTool) => {
    setActiveTool(tool);
    if (tool !== 'read') {
      setShowSearch(false);
      setShowSettings(false);
      setShowBookmarkPopover(false);
      setSelectionMenu(null);
      setFloatingSelection(null);
      setLookupState(null);
      window.getSelection()?.removeAllRanges();
    }
  }, []);

  const handleRenameBookmark = useCallback(
    async (id: string, rawLabel: string) => {
      const existing = bookmarks.find((bm) => bm.id === id);
      if (!existing) return;
      const label = normalizeBookmarkLabel(rawLabel, existing.pageNumber);
      await db.bookmarks.update(id, { label });
    },
    [bookmarks],
  );

  const handleDeleteBookmark = useCallback(
    async (id: string) => {
      if (currentBookmark?.id === id) {
        setShowBookmarkPopover(false);
      }
      await db.bookmarks.delete(id);
    },
    [currentBookmark],
  );

  const handleToggleBookmark = useCallback(async () => {
    setShowSearch(false);
    setShowSettings(false);
    if (currentBookmark) {
      setShowBookmarkPopover((prev) => !prev);
    } else {
      const targetPage = visiblePages[0];
      await db.bookmarks.put({
        id: crypto.randomUUID(),
        bookId: book.id,
        pageNumber: targetPage,
        label: `Page ${targetPage}`,
        createdAt: new Date().toISOString(),
      });
      setShowBookmarkPopover(true);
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
          rectTopNorm >= 0.095
            ? Math.max(0.01, rectTopNorm - 0.068)
            : Math.min(0.92, rectBotNorm + 0.028);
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

  // Dismiss lookup & context menus and clear text selection when switching away from Read mode
  useEffect(() => {
    if (activeTool !== 'read') {
      setSelectionMenu(null);
      setFloatingSelection(null);
      setLookupState(null);
      window.getSelection()?.removeAllRanges();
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

  // Unified floating lookup trigger in Read mode (tolerates tiny touch scroll jitter)
  useEffect(() => {
    if (activeTool !== 'read') {
      setFloatingSelection(null);
      return;
    }

    let selectionTimer: ReturnType<typeof setTimeout> | null = null;
    let pointerTimer: ReturnType<typeof setTimeout> | null = null;
    const stage = stageRef.current;
    let scrollOrigin: { top: number; left: number } | null = null;

    const captureSelection = (shouldSnap: boolean) => {
      const payload = readPageSelection(shouldSnap);
      if (payload && stage) {
        scrollOrigin = { top: stage.scrollTop, left: stage.scrollLeft };
      } else {
        scrollOrigin = null;
      }
      setFloatingSelection(payload);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-note-editor]')) return;
      if (pointerTimer !== null) clearTimeout(pointerTimer);
      // Only auto-snap on mouse release so Android selection handles are never fought
      const shouldSnap = e.pointerType === 'mouse';
      pointerTimer = setTimeout(() => {
        captureSelection(shouldSnap);
      }, 10);
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        if (selectionTimer !== null) {
          clearTimeout(selectionTimer);
          selectionTimer = null;
        }
        scrollOrigin = null;
        setFloatingSelection(null);
        return;
      }
      if (selectionTimer !== null) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(() => {
        captureSelection(false);
      }, 220);
    };

    const onScroll = () => {
      if (!stage || !scrollOrigin) return;
      if (
        Math.abs(stage.scrollTop - scrollOrigin.top) > 20 ||
        Math.abs(stage.scrollLeft - scrollOrigin.left) > 20
      ) {
        scrollOrigin = null;
        setFloatingSelection(null);
      }
    };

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
  }, [activeTool, readPageSelection]);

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
        commitZoomAtPoint(zoomRef.current + 0.25);
        return;
      }
      if (mod && event.key === '-') {
        event.preventDefault();
        commitZoomAtPoint(zoomRef.current - 0.25);
        return;
      }
      if (mod && event.key === '0') {
        event.preventDefault();
        commitZoomAtPoint(1);
        return;
      }

      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        if (event.key === 'Escape' && showSearch) {
          setShowSearch(false);
        } else if (event.key === 'Escape' && showBookmarkPopover) {
          setShowBookmarkPopover(false);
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
        } else if (showBookmarkPopover) {
          setShowBookmarkPopover(false);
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
    commitZoomAtPoint,
    lookupState,
    selectionMenu,
    showSearch,
    showSettings,
    showBookmarkPopover,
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
      } else if (showBookmarkPopover) {
        event.preventDefault();
        setShowBookmarkPopover(false);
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
  }, [
    lookupState,
    selectionMenu,
    showSearch,
    showSettings,
    showBookmarkPopover,
    mobileSheetTab,
    activeTool,
    zoom,
    chromeHidden,
  ]);

  const handleToggleContents = () => {
    if (isMobile) {
      setShowSettings(false);
      setShowSearch(false);
      setShowBookmarkPopover(false);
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
      setShowBookmarkPopover(false);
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
        const curSize = stageSizeRef.current;
        const estW = effectiveLayout === 'spread' ? curSize.width / 2 : curSize.width;
        const estH = curSize.height;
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
          disableTextSelection={isMobile && (activeTool === 'highlight' || activeTool === 'markup')}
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
  const mobileMaxWidth = Math.max(180, stageSize.width - 12);
  const mobileMaxHeight = Math.max(220, stageSize.height - 160);
  const zoomedMaxWidth = Math.max(
    180,
    isSpreadRendered ? (stageSize.width - 28) / 2 : stageSize.width - 20,
  );
  const zoomedMaxHeight = Math.max(240, stageSize.height - 16);
  const progressPct = pageCount > 1 ? ((visiblePages[0] - 1) / (pageCount - 1)) * 100 : 100;
  const sidebarTransition =
    reduceMotion || isResizingSidebar
      ? { duration: 0 }
      : ({ duration: 0.24, ease: [0.22, 1, 0.36, 1] } as const);

  return (
    <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-[var(--desk)] text-[var(--ink)]">
      {/* Minimal Top Bar (overlay slide-away on mobile so hiding chrome never reflows the page) */}
      <header
        className={
          isMobile
            ? `safe-pt fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-1 border-b border-[var(--border)] bg-[var(--paper)]/92 px-2 backdrop-blur-md transition-transform duration-200 ease-out ${
                chromeHidden ? 'pointer-events-none -translate-y-full' : 'translate-y-0'
              }`
            : 'safe-pt flex shrink-0 items-center justify-between gap-1 border-b border-[var(--border)] bg-[var(--paper)]/75 px-2 sm:gap-2 sm:px-4'
        }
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
          {isMobile && zoom > 1 && pdfDoc && !loadError && !passwordNeeded ? (
            <div
              role="group"
              aria-label="Zoom controls"
              className="ml-0.5 inline-flex items-center gap-0.5 rounded-full border border-[var(--border-strong)] bg-[var(--canvas)] px-1 py-0.5"
            >
              <button
                type="button"
                onClick={() => commitZoomAtPoint(zoom - 0.25)}
                disabled={zoom <= 1}
                aria-label="Zoom out"
                className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-[var(--ink-secondary)] active:bg-[var(--desk)] disabled:opacity-35"
              >
                <MagnifyingGlassMinus size={14} />
              </button>
              <button
                type="button"
                onClick={() => commitZoomAtPoint(1)}
                title="Reset zoom"
                className="min-w-[40px] px-0.5 text-center text-[11.5px] font-semibold tabular-nums text-[var(--ink)] active:text-[var(--primary)]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => commitZoomAtPoint(zoom + 0.25)}
                disabled={zoom >= MAX_READER_ZOOM}
                aria-label="Zoom in"
                className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-[var(--ink-secondary)] active:bg-[var(--desk)] disabled:opacity-35"
              >
                <MagnifyingGlassPlus size={14} />
              </button>
            </div>
          ) : (
            <h1 className="font-display truncate pl-0.5 text-[14.5px] font-semibold text-[var(--ink)] sm:text-[16px]">
              {book.title}
            </h1>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {/* Compact Zoom Controls */}
          <div className="mr-1 hidden items-center gap-0.5 rounded-[7px] border border-[var(--border)] bg-[var(--paper)] px-1 py-0.5 sm:inline-flex">
            <button
              type="button"
              onClick={() => commitZoomAtPoint(zoom - 0.25)}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-40"
            >
              <MagnifyingGlassMinus size={15} />
            </button>
            <button
              type="button"
              onClick={() => commitZoomAtPoint(1)}
              title="Reset zoom"
              className="min-w-[42px] text-center text-[12px] font-medium text-[var(--ink-secondary)]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => commitZoomAtPoint(zoom + 0.25)}
              disabled={zoom >= MAX_READER_ZOOM}
              aria-label="Zoom in"
              className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--desk)] disabled:opacity-40"
            >
              <MagnifyingGlassPlus size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const opening = !showSearch;
              setShowSettings(false);
              setShowBookmarkPopover(false);
              if (opening) {
                setLookupState(null);
                setSelectionMenu(null);
                setFloatingSelection(null);
                window.getSelection()?.removeAllRanges();
                if (isMobile && activeTool !== 'read') {
                  setActiveTool('read');
                }
              }
              setShowSearch(opening);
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
            data-bookmark-toggle="true"
            onClick={() => void handleToggleBookmark()}
            aria-label={currentBookmark ? 'Edit or remove bookmark' : 'Bookmark page'}
            aria-expanded={showBookmarkPopover}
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
              setShowBookmarkPopover(false);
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
          onZoomIn={() => commitZoomAtPoint(zoom + 0.25)}
          onZoomOut={() => commitZoomAtPoint(zoom - 0.25)}
          onResetZoom={() => commitZoomAtPoint(1)}
          onChangeTheme={onSetTheme}
          onChangeDarkPaperMode={handleChangeDarkPaper}
          onChangePageLayout={handleChangeLayout}
          onChangePageTurnMode={handleChangeTurnMode}
          onChangePageTurnSound={handleChangeTurnSound}
          onExportNotes={() => void handleExportNotes()}
        />
      )}

      {showBookmarkPopover && currentBookmark && (
        <BookmarkPopover
          bookmark={currentBookmark}
          chapterTitle={findChapterTitleForPage(outline, currentBookmark.pageNumber)}
          isMobile={isMobile}
          onSave={(label) => {
            void handleRenameBookmark(currentBookmark.id, label);
            setShowBookmarkPopover(false);
          }}
          onRemove={() => void handleDeleteBookmark(currentBookmark.id)}
          onClose={() => setShowBookmarkPopover(false)}
        />
      )}

      <AnimatePresence>
        {isMobile && mobileSheetTab && (
          <ReaderMobileSheet
            key="mobile-sheet"
            outline={outline}
            bookmarks={bookmarks}
            annotations={annotations}
            currentPage={visiblePages[0]}
            initialTab={mobileSheetTab}
            onJumpToPage={(pageNumber) => {
              handleScrub(pageNumber);
              setMobileSheetTab(null);
            }}
            onRenameBookmark={(id, label) => void handleRenameBookmark(id, label)}
            onDeleteBookmark={(id) => void handleDeleteBookmark(id)}
            onDeleteAnnotation={(id) => void db.annotations.delete(id)}
            onExportNotes={() => void handleExportNotes()}
            onClose={() => setMobileSheetTab(null)}
          />
        )}
      </AnimatePresence>

      {/* Docked 3-Column Desktop Workspace: Contents | Book Stage | Notes & Bookmarks */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>
          {!isMobile && showContents && (
            <motion.div
              key="contents-sidebar"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: effectiveContentsWidth, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={sidebarTransition}
              className="h-full shrink-0 overflow-hidden"
            >
              <motion.div
                initial={{ x: -16 }}
                animate={{ x: 0 }}
                exit={{ x: -16 }}
                transition={sidebarTransition}
                style={{ width: effectiveContentsWidth }}
                className="h-full"
              >
                <ContentsPanel
                  outline={outline}
                  currentPage={visiblePages[0]}
                  width={effectiveContentsWidth}
                  minWidth={CONTENTS_MIN_WIDTH}
                  maxWidth={CONTENTS_MAX_WIDTH}
                  onResize={handleResizeContents}
                  onResetWidth={handleResetContentsWidth}
                  onResizeStateChange={setIsResizingSidebar}
                  onJumpToPage={(pageNumber) => handleScrub(pageNumber)}
                  onClose={handleToggleContents}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Compact floating navigation & reset pill while zoomed in (desktop only; mobile uses header) */}
          {!isMobile && zoom > 1 && pdfDoc && !loadError && !passwordNeeded && (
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
                onClick={() => commitZoomAtPoint(1)}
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
        style={{ overflowAnchor: 'none' }}
        className={
          isMobile
            ? `relative flex flex-1 ${
                zoom > 1
                  ? 'items-start justify-start overflow-auto'
                  : 'items-center justify-center overflow-hidden px-1.5 pt-[calc(54px+env(safe-area-inset-top,0px))] pb-[calc(102px+env(safe-area-inset-bottom,0px))]'
              }`
            : `relative flex flex-1 ${
                zoom > 1
                  ? 'items-start justify-start overflow-auto p-4'
                  : 'items-center justify-center overflow-hidden px-2 py-1 sm:px-5 sm:py-2'
              }`
        }
        onPointerDown={(e) => {
          if (isMobile || e.pointerType === 'touch') return;
          if (zoom <= 1 || activeTool !== 'read') return;
          const el = stageRef.current;
          if (!el) return;
          const targetNode = e.target as Node | null;
          if (targetNode && !el.contains(targetNode)) return;
          const isInteractiveTarget =
            targetNode instanceof Element &&
            Boolean(
              targetNode.closest(
                '[role="dialog"], [data-note-editor], [data-note-id], button, input, textarea, select, a',
              ),
            );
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
          if (isMobile) return;
          if (e.buttons === 0) {
            panStateRef.current = null;
            return;
          }
          const pan = panStateRef.current;
          const el = stageRef.current;
          if (!pan || !el || pan.pointerId !== e.pointerId) return;
          el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
          el.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
        }}
        onPointerUp={(e) => {
          if (isMobile) return;
          if (panStateRef.current?.pointerId === e.pointerId) {
            try {
              stageRef.current?.releasePointerCapture(e.pointerId);
            } catch {
              // Ignore release error
            }
            panStateRef.current = null;
          }
        }}
        onPointerCancel={() => {
          panStateRef.current = null;
        }}
        onClick={() => {
          if (showSettings) setShowSettings(false);
        }}
        onContextMenu={(e) => {
          if (isMobile) {
            e.preventDefault();
            return;
          }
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
        ) : isMobile && zoom <= 1 ? (
          /* Real Grabfold book flip animation on mobile (with GPU pinch wrapper & stable bounds) */
          <div className="relative flex h-full w-full items-center justify-center">
            <div
              ref={mobilePageTransformRef}
              data-zoom-surface="true"
              style={{ width: mobileMaxWidth, height: mobileMaxHeight }}
              className="relative flex items-center justify-center"
            >
              <GrabfoldBook
                key={`${book.id}-${effectiveLayout}-${pageTurnMode}-mobile`}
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
                onTurnStart={handleTurnStart}
                onTurn={handleTurnEnd}
                renderPage={renderGrabfoldPage}
                foldRenderer={foldRenderer}
                sound={soundRef.current}
                gestures={activeTool === 'read'}
                peek={false}
                flick={activeTool === 'read'}
                grabBlock={false}
                thickness={4}
                duration={480}
                dragThreshold={12}
                gutter={0.28}
                shadow={0.38}
                keyboard={false}
                label={book.title}
                className="h-full w-full"
              />
            </div>
          </div>
        ) : isMobile ? (
          /* Zoomed native 2D inertial pan stage on mobile (keeps zoom controls & < > buttons) */
          <div className="inline-flex min-h-full min-w-full px-3 pt-[calc(64px+env(safe-area-inset-top,0px))] pb-[calc(124px+env(safe-area-inset-bottom,0px))]">
            <div
              ref={mobilePageTransformRef}
              data-zoom-surface="true"
              className="relative m-auto flex rounded-[4px] shadow-[0_14px_34px_rgba(35,26,29,0.18),0_2px_6px_rgba(35,26,29,0.08)]"
            >
              <PdfPageCanvas
                key="mobile-zoomed-page"
                doc={pdfDoc}
                bookId={book.id}
                pageNumber={currentPage}
                maxWidth={mobileMaxWidth}
                maxHeight={mobileMaxHeight}
                fallbackRatio={pageRatio}
                zoom={zoom}
                isDark={theme === 'dark'}
                darkPaperMode={darkPaperMode}
                side="single"
                isCompact
                disableTextSelection={activeTool === 'highlight' || activeTool === 'markup'}
                isBookmarked={bookmarks.some((bm) => bm.pageNumber === currentPage)}
                annotations={annotations.filter((ann) => ann.pageNumber === currentPage)}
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
            </div>
          </div>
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

            <div
              data-zoom-surface="true"
              className="flex h-full w-full max-w-[1260px] items-center justify-center lg:px-10"
            >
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
                onTurnStart={handleTurnStart}
                onTurn={handleTurnEnd}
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
          <div
            data-zoom-surface="true"
            className="relative m-auto flex rounded-[4px] shadow-[0_22px_48px_rgba(35,26,29,0.22),0_2px_8px_rgba(35,26,29,0.08)]"
          >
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
                  fallbackRatio={pageRatio}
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

      {/* Writing Dock + Minimal Bottom Hairline Scrubber (overlay slide-away on mobile) */}
      <footer
        className={
          isMobile
            ? `safe-pb fixed inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 border-t border-[var(--border)]/60 bg-[var(--paper)]/92 px-3 pt-1.5 pb-2 text-[12.5px] text-[var(--ink-muted)] backdrop-blur-md transition-transform duration-200 ease-out ${
                chromeHidden ? 'pointer-events-none translate-y-full' : 'translate-y-0'
              }`
            : 'safe-pb flex shrink-0 flex-col items-center gap-2 px-3 pt-1 pb-2 text-[12.5px] text-[var(--ink-muted)] sm:gap-1.5 sm:px-4'
        }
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
            onSelectTool={handleSelectTool}
            onSelectMarkupSubtool={setMarkupSubtool}
            onSelectInkColor={setActiveInkColor}
            onSelectHighlightColor={setActiveHighlightColor}
            onSelectEraserSize={setEraserSize}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        )}

        <div className="flex h-[36px] w-full max-w-[540px] items-center justify-center gap-2 sm:h-[24px] sm:gap-3">
          <button
            type="button"
            onClick={handlePrev}
            disabled={visiblePages[0] <= 1}
            aria-label="Previous page"
            className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--paper)] text-[var(--ink-secondary)] active:bg-[var(--desk)] disabled:opacity-35 lg:hidden"
          >
            <CaretLeft size={18} />
          </button>
          <span className="min-w-[60px] text-center tabular-nums sm:min-w-[68px] sm:text-right">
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
          <span className="hidden min-w-[36px] tabular-nums sm:inline">{pageCount}</span>
          <button
            type="button"
            onClick={handleNext}
            disabled={visiblePages[visiblePages.length - 1] >= pageCount}
            aria-label="Next page"
            className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--paper)] text-[var(--ink-secondary)] active:bg-[var(--desk)] disabled:opacity-35 lg:hidden"
          >
            <CaretRight size={18} />
          </button>
        </div>
      </footer>
        </div>

        <AnimatePresence initial={false}>
          {!isMobile && showNotes && (
            <motion.div
              key="notes-sidebar"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: effectiveNotesWidth, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={sidebarTransition}
              className="h-full shrink-0 overflow-hidden"
            >
              <motion.div
                initial={{ x: 16 }}
                animate={{ x: 0 }}
                exit={{ x: 16 }}
                transition={sidebarTransition}
                style={{ width: effectiveNotesWidth }}
                className="h-full"
              >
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
                  onResizeStateChange={setIsResizingSidebar}
                  onJumpToPage={(pageNumber) => handleScrub(pageNumber)}
                  onRenameBookmark={(id, label) => void handleRenameBookmark(id, label)}
                  onDeleteBookmark={(id) => void handleDeleteBookmark(id)}
                  onDeleteAnnotation={(id) => void db.annotations.delete(id)}
                  onExportNotes={() => void handleExportNotes()}
                  onClose={handleToggleNotes}
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {activeTool === 'read' &&
        floatingSelection &&
        !lookupState &&
        !selectionMenu &&
        !showSearch &&
        !showSettings &&
        !showBookmarkPopover &&
        !mobileSheetTab && (
        <SelectionLookupButton
          anchorRect={floatingSelection.anchorRect}
          text={floatingSelection.text}
          isMobile={isMobile}
          chromeHidden={chromeHidden}
          onLookup={() => {
            setShowSearch(false);
            setShowSettings(false);
            setShowBookmarkPopover(false);
            setLookupState({
              query: floatingSelection.text,
              anchorRect: floatingSelection.anchorRect,
              pageNumber: floatingSelection.pageNumber,
              noteAnchor: floatingSelection.noteAnchor,
              selectionRects: floatingSelection.selectionRects,
              context: floatingSelection.context,
            });
            setFloatingSelection(null);
            window.getSelection()?.removeAllRanges();
          }}
          onCopy={() => {
            void navigator.clipboard?.writeText(floatingSelection.text).catch(() => {});
            window.getSelection()?.removeAllRanges();
            setFloatingSelection(null);
            showReaderNotice('Copied to clipboard.');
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
            setShowSearch(false);
            setShowSettings(false);
            setShowBookmarkPopover(false);
            setLookupState({
              query: selectionMenu.text,
              anchorRect: selectionMenu.anchorRect,
              pageNumber: selectionMenu.pageNumber,
              noteAnchor: selectionMenu.noteAnchor,
              selectionRects: selectionMenu.selectionRects,
              context: selectionMenu.context,
            });
            setSelectionMenu(null);
            window.getSelection()?.removeAllRanges();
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
          isMobile={isMobile}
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
