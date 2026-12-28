import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CaretLeft, CaretRight, PaintBrush, Plus, Trash } from '@phosphor-icons/react';
import type {
  BookRecord,
  BookShelf,
  ShelfCategoryRecord,
  ShelfDecorId,
  ShelfDecorPlacement,
} from '@/db/schema';
import type { ShelfStylePreferences } from '@/hooks/useShelfCustomization';
import { BookContextMenu } from './BookContextMenu';
import {
  clampDecorX,
  DECOR_X_MAX,
  DECOR_X_MIN,
  isShelfDecorId,
  partitionShelfBooksIntoTiers,
  resolveFreeDecorX,
  SHELF_WOOD_THEMES,
  ShelfDecorItem,
} from './ShelfDecor';
import { computeSpineDimensions, getContrastTextColor } from './colorUtils';

interface StandingBookshelfProps {
  books: BookRecord[];
  categories: ShelfCategoryRecord[];
  shelfStyle: ShelfStylePreferences;
  isDark: boolean;
  showGeneralWhenFiltered?: boolean;
  onOpenBook: (book: BookRecord) => void;
  onShowDetails: (book: BookRecord) => void;
  onRenameBook: (book: BookRecord) => void;
  onChangeCover: (book: BookRecord) => void;
  onSetShelf: (book: BookRecord, shelf: BookShelf) => void;
  onMoveToCategory: (book: BookRecord, categoryId: string | null) => void;
  onReorderBook: (bookId: string, targetCategoryId: string | null, insertIndex: number) => void;
  onMoveDecor: (
    fromShelfKey: string,
    decorIndex: number,
    toShelfKey: string,
    target: { slot: number; x?: number; tier?: number },
  ) => void;
  onExportNotes: (book: BookRecord) => void;
  onDeleteBook: (book: BookRecord) => void;
  onAddPdfToCategory?: (categoryId: string | null) => void;
  onCustomizeCategory: (category: ShelfCategoryRecord | null) => void;
  onDeleteCategory: (category: ShelfCategoryRecord) => void;
}

const BOOK_WIDTH = 132;
const PAGES_BG = 'repeating-linear-gradient(90deg, #f6f1e4 0 1.2px, #e2d9c4 1.2px 2.4px)';

const faceBase = (w: number, h: number): CSSProperties => ({
  position: 'absolute',
  left: -w / 2,
  top: -h / 2,
  width: w,
  height: h,
  backfaceVisibility: 'hidden',
  WebkitBackfaceVisibility: 'hidden',
});

interface ShelfGroup {
  key: string;
  label: string | null;
  category: ShelfCategoryRecord | null;
  books: BookRecord[];
  decor: ShelfDecorPlacement[];
}

interface BookDragState {
  bookId: string;
  bookTitle: string;
  coverColor: string;
  fromKey: string;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
}

interface BookDragPreview {
  bookId: string;
  bookTitle: string;
  coverColor: string;
  clientX: number;
  clientY: number;
  target: DropTarget | null;
}

interface DecorDragPreview {
  shelfKey: string;
  tier: number;
  mode: 'free' | 'slot';
  x: number;
  slot: number;
}

interface DropTarget {
  shelfKey: string;
  slot: number;
}

function resolveDecorPlacements(
  decor: ShelfDecorId[],
  placements?: ShelfDecorPlacement[],
): ShelfDecorPlacement[] {
  if (placements && placements.length === decor.length) {
    return placements
      .filter((p) => isShelfDecorId(p.id))
      .map((p) => ({
        id: p.id,
        slot: p.slot,
        ...(typeof p.x === 'number' && Number.isFinite(p.x) ? { x: clampDecorX(p.x) } : {}),
        ...(typeof p.tier === 'number' && Number.isInteger(p.tier) && p.tier >= 0
          ? { tier: p.tier }
          : {}),
      }));
  }
  return decor
    .filter(isShelfDecorId)
    .map((id, idx) => {
      const existing = placements?.[idx];
      return {
        id,
        slot: existing?.slot ?? 999,
        ...(typeof existing?.x === 'number' && Number.isFinite(existing.x)
          ? { x: clampDecorX(existing.x) }
          : {}),
        ...(typeof existing?.tier === 'number' &&
        Number.isInteger(existing.tier) &&
        existing.tier >= 0
          ? { tier: existing.tier }
          : {}),
      };
    });
}

function sortShelfBooks(list: BookRecord[]): BookRecord[] {
  return [...list].sort((a, b) => {
    const ao = a.shelfOrder ?? Number.MAX_SAFE_INTEGER;
    const bo = b.shelfOrder ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return b.addedAt.localeCompare(a.addedAt);
  });
}

export function StandingBookshelf({
  books,
  categories,
  shelfStyle,
  isDark,
  showGeneralWhenFiltered = true,
  onOpenBook,
  onShowDetails,
  onRenameBook,
  onChangeCover,
  onSetShelf,
  onMoveToCategory,
  onReorderBook,
  onMoveDecor,
  onExportNotes,
  onDeleteBook,
  onAddPdfToCategory,
  onCustomizeCategory,
  onDeleteCategory,
}: StandingBookshelfProps) {
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [selectedDecor, setSelectedDecor] = useState<{
    shelfKey: string;
    decorIndex: number;
  } | null>(null);
  const [confirmDeleteShelfKey, setConfirmDeleteShelfKey] = useState<string | null>(null);
  const [shelfWidth, setShelfWidth] = useState<number>(960);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [bookDragPreview, setBookDragPreview] = useState<BookDragPreview | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const bookDragRef = useRef<BookDragState | null>(null);
  const bookDragPreviewRef = useRef<BookDragPreview | null>(null);
  bookDragPreviewRef.current = bookDragPreview;
  const justDraggedBookUntilRef = useRef<number>(0);
  const groupsRef = useRef<ShelfGroup[]>([]);
  const onReorderBookRef = useRef(onReorderBook);
  onReorderBookRef.current = onReorderBook;
  const [decorDragPreview, setDecorDragPreview] = useState<{
    fromKey: string;
    decorIndex: number;
    decorId: ShelfDecorId;
    target: DecorDragPreview;
  } | null>(null);
  const decorDragRef = useRef<{
    fromKey: string;
    decorIndex: number;
    decorId: ShelfDecorId;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const decorDragPreviewRef = useRef<{
    fromKey: string;
    decorIndex: number;
    decorId: ShelfDecorId;
    target: DecorDragPreview;
  } | null>(null);
  decorDragPreviewRef.current = decorDragPreview;
  const onMoveDecorRef = useRef(onMoveDecor);
  onMoveDecorRef.current = onMoveDecor;
  const shelfContainerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const wood = SHELF_WOOD_THEMES[shelfStyle.wood];
  const isCompactShelf = shelfWidth < 640;
  const openBookWidth = isCompactShelf ? 112 : BOOK_WIDTH;
  const spineScale = isCompactShelf ? 0.86 : 1;
  const decorScale = isCompactShelf ? 0.82 : 1;

  // Dynamically wrap long shelves into stacked wooden bookcase tiers so books never overflow
  useEffect(() => {
    const el = shelfContainerRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 120) {
        setShelfWidth(Math.round(width));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-reset 2-step shelf delete confirmation after 4s or on Escape
  useEffect(() => {
    if (!confirmDeleteShelfKey) return;
    const timer = window.setTimeout(() => setConfirmDeleteShelfKey(null), 4000);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmDeleteShelfKey(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmDeleteShelfKey]);

  useEffect(() => {
    const created: Record<string, string> = {};
    for (const book of books) {
      if (book.coverBlob) {
        created[book.id] = URL.createObjectURL(book.coverBlob);
      }
    }
    setCoverUrls(created);
    return () => {
      for (const url of Object.values(created)) {
        URL.revokeObjectURL(url);
      }
    };
  }, [books]);

  useEffect(() => {
    if (!selectedBookId && !selectedDecor) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedBookId(null);
        setSelectedDecor(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedBookId, selectedDecor]);

  // Pointer-event dragging for books across shelves (reliable on Windows WebView2, Linux, macOS, and touch)
  useEffect(() => {
    const hitTestBookTarget = (clientX: number, clientY: number): DropTarget | null => {
      const container = shelfContainerRef.current;
      if (!container) return null;
      const tierEls = Array.from(
        container.querySelectorAll<HTMLElement>('[data-shelf-tier="true"]'),
      );
      if (tierEls.length === 0) return null;

      let chosen: HTMLElement | null = null;
      let bestDist = 48;
      for (const el of tierEls) {
        const rect = el.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          chosen = el;
          break;
        }
        const dist = clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
        if (dist < bestDist) {
          bestDist = dist;
          chosen = el;
        }
      }
      if (!chosen) return null;

      const shelfKey = chosen.dataset.shelfKey ?? '';
      const bookEls = Array.from(chosen.querySelectorAll<HTMLElement>('[data-shelf-book]'));
      if (bookEls.length === 0) {
        return { shelfKey, slot: 999 };
      }

      for (const bookEl of bookEls) {
        const bRect = bookEl.getBoundingClientRect();
        if (clientX < bRect.left + bRect.width / 2) {
          return { shelfKey, slot: Number(bookEl.dataset.shelfBook ?? '0') };
        }
      }
      const lastIdx = Number(bookEls[bookEls.length - 1].dataset.shelfBook ?? '0');
      return { shelfKey, slot: lastIdx + 1 };
    };

    const onMove = (event: PointerEvent) => {
      const drag = bookDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 8) {
          return;
        }
        drag.moved = true;
        setSelectedBookId(null);
        setSelectedDecor(null);
      }
      event.preventDefault();
      if (event.clientY < 64) {
        window.scrollBy(0, -14);
      } else if (event.clientY > window.innerHeight - 64) {
        window.scrollBy(0, 14);
      }
      const target = hitTestBookTarget(event.clientX, event.clientY);
      setDropTarget(target);
      setBookDragPreview({
        bookId: drag.bookId,
        bookTitle: drag.bookTitle,
        coverColor: drag.coverColor,
        clientX: event.clientX,
        clientY: event.clientY,
        target,
      });
    };

    const onUp = (event: PointerEvent) => {
      const drag = bookDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      bookDragRef.current = null;
      const preview = bookDragPreviewRef.current;
      setBookDragPreview(null);
      setDropTarget(null);

      if (!drag.moved) return;
      justDraggedBookUntilRef.current = Date.now() + 260;

      const target = preview?.target;
      if (!target) return;
      const targetGroup = groupsRef.current.find((g) => g.key === target.shelfKey);
      if (!targetGroup) return;
      const targetCategoryId = targetGroup.category ? targetGroup.category.id : null;
      const insertIndex = target.slot === 999 ? targetGroup.books.length : target.slot;
      onReorderBookRef.current(drag.bookId, targetCategoryId, insertIndex);
      setSelectedBookId(null);
    };

    const onCancel = (event: PointerEvent) => {
      const drag = bookDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      bookDragRef.current = null;
      setBookDragPreview(null);
      setDropTarget(null);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, []);

  // Pointer-event dragging for shelf props (works identically on desktop mouse and mobile touch)
  useEffect(() => {
    const hitTestDecorTarget = (
      clientX: number,
      clientY: number,
    ): DecorDragPreview | null => {
      const container = shelfContainerRef.current;
      if (!container) return null;
      const tierEls = Array.from(
        container.querySelectorAll<HTMLElement>('[data-shelf-tier="true"]'),
      );
      if (tierEls.length === 0) return null;

      let chosen: HTMLElement | null = null;
      let bestDist = 36;
      for (const el of tierEls) {
        const rect = el.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          chosen = el;
          break;
        }
        const dist = clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
        if (dist < bestDist) {
          bestDist = dist;
          chosen = el;
        }
      }
      if (!chosen) return null;

      const shelfKey = chosen.dataset.shelfKey ?? '';
      const tier = Number(chosen.dataset.tierIndex ?? '0');
      const tierRect = chosen.getBoundingClientRect();
      const inset = tierRect.width < 640 ? 20 : 34;
      const innerLeft = tierRect.left + inset;
      const innerWidth = Math.max(1, tierRect.width - inset * 2);

      const bookEls = Array.from(
        chosen.querySelectorAll<HTMLElement>('[data-shelf-book]'),
      );
      if (bookEls.length > 0) {
        const firstRect = bookEls[0].getBoundingClientRect();
        const lastRect = bookEls[bookEls.length - 1].getBoundingClientRect();
        if (clientX >= firstRect.left - 10 && clientX <= lastRect.right + 8) {
          for (const bookEl of bookEls) {
            const bRect = bookEl.getBoundingClientRect();
            if (clientX < bRect.left + bRect.width / 2) {
              const bookIdx = Number(bookEl.dataset.shelfBook ?? '0');
              return {
                shelfKey,
                tier,
                mode: 'slot',
                x: clampDecorX((clientX - innerLeft) / innerWidth),
                slot: bookIdx,
              };
            }
          }
          const lastIdx = Number(
            bookEls[bookEls.length - 1].dataset.shelfBook ?? '0',
          );
          return {
            shelfKey,
            tier,
            mode: 'slot',
            x: clampDecorX((clientX - innerLeft) / innerWidth),
            slot: lastIdx + 1,
          };
        }
        if (clientX > lastRect.right + 8) {
          const minOpenX = (lastRect.right + 34 - innerLeft) / innerWidth;
          return {
            shelfKey,
            tier,
            mode: 'free',
            x: clampDecorX(Math.max((clientX - innerLeft) / innerWidth, minOpenX)),
            slot: 999,
          };
        }
      }

      return {
        shelfKey,
        tier,
        mode: 'free',
        x: clampDecorX((clientX - innerLeft) / innerWidth),
        slot: 999,
      };
    };

    const onMove = (event: PointerEvent) => {
      const drag = decorDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) {
          return;
        }
        drag.moved = true;
        setSelectedBookId(null);
        setSelectedDecor(null);
      }
      event.preventDefault();
      const target = hitTestDecorTarget(event.clientX, event.clientY);
      if (target) {
        setDecorDragPreview({
          fromKey: drag.fromKey,
          decorIndex: drag.decorIndex,
          decorId: drag.decorId,
          target,
        });
      }
    };

    const onUp = (event: PointerEvent) => {
      const drag = decorDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      decorDragRef.current = null;
      const preview = decorDragPreviewRef.current;
      setDecorDragPreview(null);

      if (!drag.moved) {
        setSelectedBookId(null);
        setSelectedDecor((prev) =>
          prev?.shelfKey === drag.fromKey && prev.decorIndex === drag.decorIndex
            ? null
            : { shelfKey: drag.fromKey, decorIndex: drag.decorIndex },
        );
        return;
      }

      if (preview) {
        onMoveDecorRef.current(
          drag.fromKey,
          drag.decorIndex,
          preview.target.shelfKey,
          preview.target.mode === 'slot'
            ? { slot: preview.target.slot }
            : { slot: 999, x: preview.target.x, tier: preview.target.tier },
        );
      }
    };

    const onCancel = (event: PointerEvent) => {
      const drag = decorDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      decorDragRef.current = null;
      setDecorDragPreview(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, []);

  const spring = reduceMotion
    ? { duration: 0 }
    : ({ type: 'spring', duration: 0.56, bounce: 0.1 } as const);

  // Build categorized shelves (plus a General shelf for uncategorized books)
  const groups: ShelfGroup[] = [];
  if (categories.length === 0) {
    groups.push({
      key: 'default',
      label: null,
      category: null,
      books: sortShelfBooks(books),
      decor: resolveDecorPlacements(shelfStyle.defaultDecor, shelfStyle.defaultDecorPlacements),
    });
  } else {
    for (const cat of categories) {
      groups.push({
        key: cat.id,
        label: cat.name,
        category: cat,
        books: sortShelfBooks(books.filter((b) => b.categoryId === cat.id)),
        decor: resolveDecorPlacements(cat.decor, cat.decorPlacements),
      });
    }
    if (showGeneralWhenFiltered) {
      const uncategorized = books.filter(
        (b) => !b.categoryId || !categories.some((c) => c.id === b.categoryId),
      );
      if (uncategorized.length > 0) {
        groups.push({
          key: 'general',
          label: 'General',
          category: null,
          books: sortShelfBooks(uncategorized),
          decor: resolveDecorPlacements(shelfStyle.defaultDecor, shelfStyle.defaultDecorPlacements),
        });
      }
    }
  }

  groupsRef.current = groups;

  const renderDropLine = (key: string) => (
    <span
      key={key}
      aria-hidden="true"
      className="pointer-events-none h-[196px] w-[3px] shrink-0 self-end rounded-full bg-[var(--primary)] shadow-[0_0_8px_rgba(190,24,93,0.45)]"
    />
  );

  return (
    <div ref={shelfContainerRef} className="flex flex-col gap-9">
      {groups.map((group) => {
        const isShelfHovered =
          (bookDragPreview !== null && dropTarget?.shelfKey === group.key) ||
          decorDragPreview?.target.shelfKey === group.key;
        const inlineDecorSlots = new Set<number>();
        let freeDecorCount = 0;
        group.decor.forEach((item) => {
          const isInlineBookend =
            item.x === undefined && item.slot >= 0 && item.slot < group.books.length;
          if (isInlineBookend) {
            inlineDecorSlots.add(item.slot);
          } else {
            freeDecorCount += 1;
          }
        });
        const tiers = partitionShelfBooksIntoTiers(group.books, {
          shelfWidth,
          freeDecorCount,
          inlineDecorSlots,
        });

        // Partition props into inline bookend items vs freely positioned shelf-floor items
        const freeDecorByTier: Array<
          Array<{ item: ShelfDecorPlacement; decorIndex: number; resolvedX: number }>
        > = tiers.map(() => []);
        let freeCounter = 0;
        group.decor.forEach((item, decorIndex) => {
          const isInlineBookend =
            item.x === undefined && item.slot >= 0 && item.slot < group.books.length;
          if (isInlineBookend) return;
          const targetTier =
            item.tier !== undefined
              ? Math.max(0, Math.min(item.tier, tiers.length - 1))
              : tiers.length - 1;
          freeDecorByTier[targetTier].push({
            item,
            decorIndex,
            resolvedX: resolveFreeDecorX(item, freeCounter),
          });
          freeCounter += 1;
        });

        const renderDecorNode = (
          item: ShelfDecorPlacement,
          decorIndex: number,
          mode: 'inline' | 'free',
          resolvedX: number,
          tierIdx: number,
        ) => {
          const isBeingDragged =
            decorDragPreview?.fromKey === group.key &&
            decorDragPreview.decorIndex === decorIndex;
          const isDecorSelected =
            selectedDecor?.shelfKey === group.key &&
            selectedDecor.decorIndex === decorIndex;

          const canMoveLeft = mode === 'free' ? resolvedX > DECOR_X_MIN + 0.005 : item.slot > 0;
          const canMoveRight = mode === 'free' ? resolvedX < DECOR_X_MAX - 0.005 : true;

          return (
            <div
              key={`decor-${group.key}-${decorIndex}-${item.id}`}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                decorDragRef.current = {
                  fromKey: group.key,
                  decorIndex,
                  decorId: item.id,
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  moved: false,
                };
              }}
              onClick={(e) => e.stopPropagation()}
              title="Drag anywhere on a shelf · Tap to nudge"
              style={
                mode === 'free'
                  ? { left: `${resolvedX * 100}%`, bottom: 12 }
                  : { transform: 'translateZ(2px)' }
              }
              className={`${
                mode === 'free'
                  ? 'pointer-events-auto absolute -translate-x-1/2'
                  : `relative shrink-0 self-end ${
                      item.slot > 0 ? 'ml-[26px] mr-[22px]' : 'mr-[22px]'
                    }`
              } cursor-grab touch-none select-none drop-shadow-[0_6px_4px_rgba(0,0,0,0.42)] transition-opacity active:cursor-grabbing ${
                isBeingDragged ? 'opacity-30' : ''
              } ${
                isDecorSelected
                  ? 'z-30 rounded-[6px] ring-2 ring-[var(--primary)]/70'
                  : mode === 'inline'
                    ? 'z-[2]'
                    : ''
              }`}
            >
              {isDecorSelected && (
                <div
                  role="group"
                  aria-label="Move prop"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute -top-9 left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-[var(--border-strong)] bg-[var(--paper)] p-0.5 shadow-md"
                >
                  <button
                    type="button"
                    disabled={!canMoveLeft}
                    aria-label="Move prop left"
                    onClick={() => {
                      if (mode === 'free') {
                        onMoveDecor(group.key, decorIndex, group.key, {
                          slot: 999,
                          x: clampDecorX(resolvedX - 0.08),
                          tier: tierIdx,
                        });
                      } else {
                        onMoveDecor(group.key, decorIndex, group.key, {
                          slot: Math.max(0, item.slot - 1),
                        });
                      }
                    }}
                    className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-[var(--ink)] hover:bg-[var(--desk)] disabled:opacity-30"
                  >
                    <CaretLeft size={14} weight="bold" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveRight}
                    aria-label="Move prop right"
                    onClick={() => {
                      if (mode === 'free') {
                        onMoveDecor(group.key, decorIndex, group.key, {
                          slot: 999,
                          x: clampDecorX(resolvedX + 0.08),
                          tier: tierIdx,
                        });
                      } else if (item.slot + 1 < group.books.length) {
                        onMoveDecor(group.key, decorIndex, group.key, {
                          slot: item.slot + 1,
                        });
                      } else {
                        onMoveDecor(group.key, decorIndex, group.key, {
                          slot: 999,
                          x: 0.65,
                          tier: tierIdx,
                        });
                      }
                    }}
                    className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-[var(--ink)] hover:bg-[var(--desk)] disabled:opacity-30"
                  >
                    <CaretRight size={14} weight="bold" />
                  </button>
                </div>
              )}
              <ShelfDecorItem id={item.id} scale={decorScale} />
            </div>
          );
        };

        const isConfirmingDelete = confirmDeleteShelfKey === group.key;

        return (
          <div key={group.key} className="flex flex-col gap-2">
            {/* Shelf Heading (top-left, no book counts) & shelf actions */}
            {group.label && (
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-[17px] font-semibold text-[var(--ink)]">
                  {group.label}
                </h2>

                <div className="flex items-center gap-1">
                  {onAddPdfToCategory && (
                    <button
                      type="button"
                      onClick={() => onAddPdfToCategory(group.category ? group.category.id : null)}
                      title={`Add PDF to ${group.label}`}
                      aria-label={`Add PDF to ${group.label}`}
                      className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] sm:h-[30px] sm:w-[30px]"
                    >
                      <Plus size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCustomizeCategory(group.category)}
                    title={`Customize ${group.label} shelf`}
                    aria-label={`Customize ${group.label} shelf`}
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[6px] text-[var(--ink-muted)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] sm:h-[30px] sm:w-[30px]"
                  >
                    <PaintBrush size={15} />
                  </button>
                  {group.category && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isConfirmingDelete) {
                          setConfirmDeleteShelfKey(null);
                          onDeleteCategory(group.category!);
                        } else {
                          setConfirmDeleteShelfKey(group.key);
                        }
                      }}
                      title={
                        isConfirmingDelete
                          ? `Confirm removing ${group.label} shelf`
                          : `Delete ${group.label} shelf`
                      }
                      aria-label={
                        isConfirmingDelete
                          ? `Confirm delete ${group.label} shelf`
                          : `Delete ${group.label} shelf`
                      }
                      className={`inline-flex h-[34px] items-center justify-center gap-1 rounded-[6px] transition-colors sm:h-[30px] ${
                        isConfirmingDelete
                          ? 'bg-[var(--error-bg)] px-2 text-[11.5px] font-semibold text-[var(--error)]'
                          : 'w-[34px] text-[var(--ink-muted)] hover:bg-[var(--error-bg)] hover:text-[var(--error)] sm:w-[30px]'
                      }`}
                    >
                      <Trash size={15} />
                      {isConfirmingDelete && <span>Delete?</span>}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3.5">
              {tiers.map((tier, tierIdx) => {
                const isLastTier = tierIdx === tiers.length - 1;
                const endIdx = tier.startIdx + tier.books.length;
                const leftRightItems: ReactNode[] = [];
                const tierFreeDecor = freeDecorByTier[tierIdx] ?? [];
                const tierHasSelectedBook = tier.books.some((b) => b.id === selectedBookId);
                const previewOnThisTier =
                  decorDragPreview &&
                  decorDragPreview.target.shelfKey === group.key &&
                  decorDragPreview.target.tier === tierIdx
                    ? decorDragPreview
                    : null;
                const tierHasActiveProp =
                  Boolean(previewOnThisTier?.target.mode === 'free') ||
                  tierFreeDecor.some(
                    (entry) =>
                      selectedDecor?.shelfKey === group.key &&
                      selectedDecor.decorIndex === entry.decorIndex,
                  );

                tier.books.forEach((book, localIdx) => {
                  const bookIdx = tier.startIdx + localIdx;
                  group.decor.forEach((item, decorIndex) => {
                    if (
                      item.x === undefined &&
                      item.slot >= 0 &&
                      item.slot < group.books.length &&
                      item.slot === bookIdx
                    ) {
                      leftRightItems.push(
                        renderDecorNode(item, decorIndex, 'inline', 0, tierIdx),
                      );
                    }
                  });

                  const showBookDropLine =
                    dropTarget?.shelfKey === group.key &&
                    dropTarget.slot === bookIdx &&
                    bookDragPreview !== null;
                  const showDecorSlotLine =
                    decorDragPreview?.target.mode === 'slot' &&
                    decorDragPreview.target.shelfKey === group.key &&
                    decorDragPreview.target.slot === bookIdx;
                  if (showBookDropLine || showDecorSlotLine) {
                    leftRightItems.push(renderDropLine(`drop-${group.key}-${bookIdx}`));
                  }

                  const isSelected = selectedBookId === book.id;
                  const isBookDragged = bookDragPreview?.bookId === book.id;
                  const rawDim = computeSpineDimensions(book);
                  const spineW = Math.round(rawDim.width * spineScale);
                  const bookH = isCompactShelf ? Math.round(rawDim.height * 0.92) : rawDim.height;
                  const textColor = getContrastTextColor(book.coverColor);
                  const coverUrl = coverUrls[book.id];
                  const W = openBookWidth;
                  const T = spineW;
                  const H = bookH;

                  leftRightItems.push(
                    <div
                      key={book.id}
                      data-shelf-book={bookIdx}
                      onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        if (
                          (e.target as Element | null)?.closest(
                            'button, [role="menu"], [role="menuitem"], a, input',
                          )
                        ) {
                          return;
                        }
                        e.stopPropagation();
                        bookDragRef.current = {
                          bookId: book.id,
                          bookTitle: book.title,
                          coverColor: book.coverColor,
                          fromKey: group.key,
                          pointerId: e.pointerId,
                          startX: e.clientX,
                          startY: e.clientY,
                          moved: false,
                        };
                      }}
                      className={`relative shrink-0 cursor-pointer select-none transition-[width,margin] duration-[460ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        isSelected ? 'z-20 mx-2 sm:mx-3' : 'z-1'
                      } ${isBookDragged ? 'opacity-40' : ''}`}
                      style={{
                        width: isSelected ? W : T,
                        height: H,
                        perspective: '1400px',
                        perspectiveOrigin: '50% 32%',
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={isSelected ? `Open ${book.title}` : `Show front cover of ${book.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (Date.now() < justDraggedBookUntilRef.current) return;
                        setSelectedDecor(null);
                        if (isSelected) {
                          onOpenBook(book);
                        } else {
                          setSelectedBookId(book.id);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (isSelected) {
                            onOpenBook(book);
                          } else {
                            setSelectedBookId(book.id);
                          }
                        }
                      }}
                    >
                      <motion.div
                        className="absolute left-1/2"
                        style={{
                          top: H / 2,
                          width: 0,
                          height: 0,
                          transformStyle: 'preserve-3d',
                        }}
                        initial={false}
                        animate={
                          isSelected
                            ? { rotateY: 34, x: isCompactShelf ? 8 : 14, z: 32, y: -8 }
                            : { rotateY: 90, x: 0, z: -W / 2, y: 0 }
                        }
                        transition={spring}
                      >
                        {/* Spine face */}
                        <div
                          style={{
                            ...faceBase(T, H),
                            transform: `translateX(${-W / 2}px) rotateY(-90deg)`,
                            background: `linear-gradient(90deg, rgba(255,255,255,0.16) 0%, transparent 22%, transparent 72%, rgba(0,0,0,0.24) 100%), ${book.coverColor}`,
                            borderRadius: '3px 3px 0 0',
                            color: textColor,
                            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
                          }}
                          className="flex flex-col items-center justify-between px-1 py-3"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-0 right-[3px] left-[3px] h-[3px] rounded-t-[2px] bg-[#E8E1DD]/75"
                          />
                          <span
                            className="font-display mt-1 max-h-[132px] overflow-hidden text-ellipsis whitespace-nowrap text-[12px] font-medium leading-none"
                            style={{ writingMode: 'vertical-rl' }}
                          >
                            {book.title}
                          </span>
                          {book.author && (
                            <span
                              className="max-h-[44px] overflow-hidden text-ellipsis whitespace-nowrap text-[8px] uppercase tracking-[0.06em] opacity-80"
                              style={{ writingMode: 'vertical-rl' }}
                            >
                              {book.author.split(' ').slice(-1)[0]}
                            </span>
                          )}
                        </div>

                        {/* Front cover (revealed angled on 1st click) */}
                        <div
                          style={{
                            ...faceBase(W, H),
                            transform: `translateZ(${T / 2}px)`,
                            backgroundColor: book.coverColor,
                            color: textColor,
                            borderRadius: '2px 5px 5px 2px',
                            boxShadow: isSelected ? '0 14px 28px rgba(0,0,0,0.36)' : 'none',
                          }}
                          className="overflow-hidden"
                        >
                          {coverUrl ? (
                            <img
                              src={coverUrl}
                              alt={book.title}
                              draggable={false}
                              className="h-full w-full select-none object-cover"
                            />
                          ) : (
                            <div
                              className="flex h-full w-full flex-col justify-between p-2.5"
                              style={{
                                backgroundImage:
                                  'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, transparent 45%, rgba(0,0,0,0.14) 100%)',
                              }}
                            >
                              <div className="flex h-full w-full flex-col justify-between rounded-[2px] border border-current/20 p-2.5">
                                <div className="flex flex-col gap-1.5">
                                  <span className="h-[1px] w-6 bg-current opacity-55" />
                                  <span className="font-display line-clamp-5 text-[13px] font-semibold leading-snug tracking-[-0.01em]">
                                    {book.title}
                                  </span>
                                </div>
                                {book.author ? (
                                  <span className="line-clamp-1 text-[9px] font-medium uppercase tracking-[0.11em] opacity-80">
                                    {book.author}
                                  </span>
                                ) : (
                                  <span className="text-[8.5px] uppercase tracking-[0.12em] opacity-55">
                                    {book.pageCount} pp
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {isSelected && (
                            <div className="absolute top-1.5 right-1.5 z-20">
                              <BookContextMenu
                                book={book}
                                categories={categories}
                                onShowDetails={onShowDetails}
                                onRename={onRenameBook}
                                onChangeCover={onChangeCover}
                                onSetShelf={onSetShelf}
                                onMoveToCategory={onMoveToCategory}
                                onExportNotes={onExportNotes}
                                onDelete={onDeleteBook}
                                onMoveLeft={
                                  bookIdx > 0
                                    ? () =>
                                        onReorderBook(
                                          book.id,
                                          group.category ? group.category.id : null,
                                          bookIdx - 1,
                                        )
                                    : undefined
                                }
                                onMoveRight={
                                  bookIdx < group.books.length - 1
                                    ? () =>
                                        onReorderBook(
                                          book.id,
                                          group.category ? group.category.id : null,
                                          bookIdx + 1,
                                        )
                                    : undefined
                                }
                                surfaceClassName="!h-[34px] !w-[34px] bg-[var(--paper)]/92 text-[var(--ink)] shadow-sm backdrop-blur-sm sm:!h-[26px] sm:!w-[26px]"
                              />
                            </div>
                          )}
                        </div>

                        {/* Back Cover */}
                        <div
                          style={{
                            ...faceBase(W, H),
                            transform: `translateZ(${-T / 2}px) rotateY(180deg)`,
                            backgroundColor: book.coverColor,
                            backgroundImage:
                              'linear-gradient(90deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.08) 100%)',
                            borderRadius: 4,
                          }}
                        />

                        {/* Right Paper-Edge Block */}
                        <div
                          style={{
                            ...faceBase(Math.max(4, T - 4), Math.max(4, H - 6)),
                            transform: `translateX(${W / 2 - 1}px) rotateY(90deg)`,
                            background: PAGES_BG,
                          }}
                        />

                        {/* Top Paper-Edge Block */}
                        <div
                          style={{
                            ...faceBase(W - 2, Math.max(4, T - 4)),
                            transform: `translateY(${-H / 2 + 3}px) rotateX(90deg)`,
                            background: PAGES_BG,
                          }}
                        />
                      </motion.div>
                    </div>,
                  );
                });

                const showEndBookDrop =
                  dropTarget?.shelfKey === group.key &&
                  dropTarget.slot === endIdx &&
                  bookDragPreview !== null &&
                  tier.books.length > 0 &&
                  isLastTier;
                const showEndDecorSlotDrop =
                  decorDragPreview?.target.mode === 'slot' &&
                  decorDragPreview.target.shelfKey === group.key &&
                  decorDragPreview.target.slot === endIdx &&
                  tier.books.length > 0 &&
                  isLastTier;
                if (showEndBookDrop || showEndDecorSlotDrop) {
                  leftRightItems.push(renderDropLine(`drop-${group.key}-end`));
                }

                return (
                  <div
                    key={`${group.key}-tier-${tierIdx}`}
                    data-shelf-tier="true"
                    data-shelf-key={group.key}
                    data-tier-index={tierIdx}
                    className={`relative overflow-visible rounded-[8px] border border-black/25 shadow-[inset_0_16px_30px_rgba(0,0,0,0.38)] transition-shadow ${
                      isShelfHovered ? 'ring-2 ring-inset ring-[var(--primary)]/60' : ''
                    }`}
                    style={{ backgroundColor: wood.back }}
                    onClick={() => {
                      setSelectedBookId(null);
                      setSelectedDecor(null);
                    }}
                  >
                    {/* 3D Recessed Bookcase Interior */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 bottom-[26px] overflow-hidden rounded-t-[7px]"
                    >
                      <div
                        className="absolute inset-x-0 top-0 h-[18px]"
                        style={{
                          backgroundColor: wood.ceiling,
                          backgroundImage:
                            'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.36) 100%)',
                          clipPath: 'polygon(0 0, 100% 0, calc(100% - 34px) 100%, 34px 100%)',
                        }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 w-[34px]"
                        style={{
                          backgroundColor: wood.side,
                          backgroundImage:
                            'linear-gradient(90deg, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.34) 100%)',
                          clipPath: 'polygon(0 0, 100% 18px, 100% calc(100% - 38px), 0 100%)',
                        }}
                      />
                      <div
                        className="absolute inset-y-0 right-0 w-[34px]"
                        style={{
                          backgroundColor: wood.side,
                          backgroundImage:
                            'linear-gradient(270deg, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.34) 100%)',
                          clipPath: 'polygon(0 18px, 100% 0, 100% 100%, 0 calc(100% - 38px))',
                        }}
                      />
                      <div
                        className="absolute inset-x-[34px] top-[18px] bottom-[38px]"
                        style={{
                          boxShadow:
                            'inset 0 10px 18px rgba(0,0,0,0.34), inset 10px 0 16px rgba(0,0,0,0.22), inset -10px 0 16px rgba(0,0,0,0.22), inset 0 -6px 10px rgba(0,0,0,0.22)',
                        }}
                      />
                      <div
                        className="absolute inset-x-0 bottom-0 h-[38px]"
                        style={{
                          backgroundColor: wood.floor,
                          backgroundImage:
                            'linear-gradient(180deg, rgba(0,0,0,0.32) 0%, rgba(0,0,0,0.08) 38%, rgba(255,255,255,0.08) 100%)',
                          clipPath: 'polygon(34px 0, calc(100% - 34px) 0, 100% 100%, 0 100%)',
                        }}
                      />
                    </div>

                    {/* Optional warm Dark Mode evening shelf lamp glow */}
                    {isDark && shelfStyle.eveningGlow && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-[120px] rounded-t-[8px]"
                        style={{
                          background:
                            'radial-gradient(ellipse 75% 90% at 50% 0%, rgba(253, 230, 138, 0.2) 0%, rgba(253, 230, 138, 0.05) 55%, transparent 100%)',
                        }}
                      />
                    )}

                    <div
                      className={`relative flex min-h-[234px] flex-nowrap items-end gap-[6px] overflow-visible px-5 pt-10 pb-[18px] sm:min-h-[252px] sm:px-12 sm:pt-9 sm:pb-[14px] ${
                        tierHasSelectedBook ? 'z-20' : 'z-[2]'
                      }`}
                    >
                      {group.books.length === 0 ? (
                        <p className="self-center py-8 text-[13.5px] text-white/55">
                          Empty shelf — move a book here from its menu or drag one in.
                        </p>
                      ) : (
                        leftRightItems
                      )}
                    </div>

                    {/* Free-placement floor layer: place props anywhere left, center, or right */}
                    {(tierFreeDecor.length > 0 || previewOnThisTier?.target.mode === 'free') && (
                      <div
                        className={`pointer-events-none absolute inset-x-[20px] top-0 bottom-[26px] sm:inset-x-[34px] ${
                          tierHasActiveProp ? 'z-30' : 'z-[4]'
                        }`}
                      >
                        {tierFreeDecor.map(({ item, decorIndex, resolvedX }) =>
                          renderDecorNode(item, decorIndex, 'free', resolvedX, tierIdx),
                        )}
                        {previewOnThisTier?.target.mode === 'free' && (
                          <div
                            aria-hidden="true"
                            style={{
                              left: `${previewOnThisTier.target.x * 100}%`,
                              bottom: 16,
                            }}
                            className="pointer-events-none absolute -translate-x-1/2 rounded-[6px] opacity-90 drop-shadow-[0_12px_10px_rgba(0,0,0,0.48)] ring-2 ring-[var(--primary)]/75"
                          >
                            <ShelfDecorItem id={previewOnThisTier.decorId} scale={decorScale} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Clean beveled wooden shelf ledge */}
                    <div
                      className="relative h-[26px] rounded-b-[7px] border-t-2 border-white/10 border-b-4 shadow-[0_6px_14px_rgba(0,0,0,0.24)]"
                      style={{
                        backgroundColor: wood.wood,
                        borderBottomColor: wood.lip,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {bookDragPreview && (
        <div
          aria-hidden="true"
          style={{
            left: bookDragPreview.clientX + 12,
            top: bookDragPreview.clientY - 18,
          }}
          className="pointer-events-none fixed z-50 flex max-w-[220px] items-center gap-2 rounded-[7px] border border-[var(--border-strong)] bg-[var(--paper)]/96 px-2.5 py-1.5 text-[12.5px] font-medium text-[var(--ink)] shadow-[0_10px_24px_rgba(0,0,0,0.22)] backdrop-blur-xs"
        >
          <span
            aria-hidden="true"
            className="h-5 w-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: bookDragPreview.coverColor }}
          />
          <span className="truncate">{bookDragPreview.bookTitle}</span>
        </div>
      )}
    </div>
  );
}
