import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CaretLeft, CaretRight, PaintBrush, Trash } from '@phosphor-icons/react';
import type {
  BookRecord,
  BookShelf,
  ShelfCategoryRecord,
  ShelfDecorId,
  ShelfDecorPlacement,
} from '@/db/schema';
import type { ShelfStylePreferences } from '@/hooks/useShelfCustomization';
import { BookContextMenu } from './BookContextMenu';
import { isShelfDecorId, SHELF_WOOD_THEMES, ShelfDecorItem } from './ShelfDecor';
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
    slot: number,
  ) => void;
  onExportNotes: (book: BookRecord) => void;
  onDeleteBook: (book: BookRecord) => void;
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

type DragItem =
  | { type: 'book'; bookId: string; fromKey: string }
  | { type: 'decor'; decorIndex: number; decorId: ShelfDecorId; fromKey: string };

interface DropTarget {
  shelfKey: string;
  slot: number;
}

function resolveDecorPlacements(
  decor: ShelfDecorId[],
  placements?: ShelfDecorPlacement[],
): ShelfDecorPlacement[] {
  if (placements && placements.length === decor.length) {
    return placements.filter((p) => isShelfDecorId(p.id));
  }
  return decor
    .filter(isShelfDecorId)
    .map((id, idx) => ({
      id,
      slot: placements?.[idx]?.slot ?? 999,
    }));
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
  onCustomizeCategory,
  onDeleteCategory,
}: StandingBookshelfProps) {
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [selectedDecor, setSelectedDecor] = useState<{
    shelfKey: string;
    decorIndex: number;
  } | null>(null);
  const [confirmDeleteShelfKey, setConfirmDeleteShelfKey] = useState<string | null>(null);
  const [booksPerTier, setBooksPerTier] = useState<number>(12);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const shelfContainerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const wood = SHELF_WOOD_THEMES[shelfStyle.wood];

  // Dynamically wrap long shelves into stacked wooden bookcase tiers so books never overflow
  useEffect(() => {
    const el = shelfContainerRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      if (width > 120) {
        setBooksPerTier(
          width < 640
            ? Math.max(4, Math.floor((width - 48) / 48))
            : Math.max(3, Math.floor((width - 220) / 52)),
        );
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

  const clearDrag = () => {
    setDragItem(null);
    setDropTarget(null);
  };

  const handleShelfDrop = (event: DragEvent<HTMLDivElement>, group: ShelfGroup) => {
    if (!dragItem) return;
    event.preventDefault();
    event.stopPropagation();
    const targetCategoryId = group.category ? group.category.id : null;
    const targetSlot =
      dropTarget && dropTarget.shelfKey === group.key ? dropTarget.slot : 999;

    if (dragItem.type === 'book') {
      const insertIndex = targetSlot === 999 ? group.books.length : targetSlot;
      onReorderBook(dragItem.bookId, targetCategoryId, insertIndex);
    } else {
      onMoveDecor(dragItem.fromKey, dragItem.decorIndex, group.key, targetSlot);
    }
    setSelectedBookId(null);
    clearDrag();
  };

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
        const isShelfHovered = dragItem !== null && dropTarget?.shelfKey === group.key;
        const tiers: Array<{ startIdx: number; books: BookRecord[] }> = [];
        if (group.books.length === 0) {
          tiers.push({ startIdx: 0, books: [] });
        } else {
          for (let start = 0; start < group.books.length; start += booksPerTier) {
            tiers.push({ startIdx: start, books: group.books.slice(start, start + booksPerTier) });
          }
        }

        const renderDecorNode = (item: ShelfDecorPlacement, decorIndex: number) => {
          const isBeingDragged =
            dragItem?.type === 'decor' &&
            dragItem.fromKey === group.key &&
            dragItem.decorIndex === decorIndex;
          const isDecorSelected =
            selectedDecor?.shelfKey === group.key &&
            selectedDecor.decorIndex === decorIndex;
          const rawSlot =
            item.slot >= group.books.length || item.slot < 0 ? group.books.length : item.slot;
          const canMoveLeft = rawSlot > 0;
          const canMoveRight = rawSlot < group.books.length;

          return (
            <div
              key={`decor-${group.key}-${decorIndex}-${item.id}`}
              draggable
              onDragStart={(e) => {
                e.stopPropagation();
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', `decor:${item.id}`);
                setSelectedBookId(null);
                setSelectedDecor(null);
                setDragItem({
                  type: 'decor',
                  decorIndex,
                  decorId: item.id,
                  fromKey: group.key,
                });
              }}
              onDragEnd={clearDrag}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedBookId(null);
                setSelectedDecor((prev) =>
                  prev?.shelfKey === group.key && prev.decorIndex === decorIndex
                    ? null
                    : { shelfKey: group.key, decorIndex },
                );
              }}
              title="Tap or drag to move prop"
              className={`relative shrink-0 self-end cursor-grab drop-shadow-[0_6px_4px_rgba(0,0,0,0.42)] transition-transform hover:-translate-y-[2px] active:cursor-grabbing ${
                isBeingDragged ? 'opacity-45' : ''
              } ${isDecorSelected ? 'z-30 -translate-y-[2px] ring-2 ring-[var(--primary)]/70 rounded-[6px]' : ''}`}
            >
              {isDecorSelected && (
                <div
                  role="group"
                  aria-label="Move prop"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute -top-9 left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-[var(--border-strong)] bg-[var(--paper)] p-0.5 shadow-md"
                >
                  <button
                    type="button"
                    disabled={!canMoveLeft}
                    aria-label="Move prop left"
                    onClick={() => onMoveDecor(group.key, decorIndex, group.key, rawSlot - 1)}
                    className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-[var(--ink)] hover:bg-[var(--desk)] disabled:opacity-30"
                  >
                    <CaretLeft size={14} weight="bold" />
                  </button>
                  <button
                    type="button"
                    disabled={!canMoveRight}
                    aria-label="Move prop right"
                    onClick={() => {
                      const next = rawSlot + 1 >= group.books.length ? 999 : rawSlot + 1;
                      onMoveDecor(group.key, decorIndex, group.key, next);
                    }}
                    className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-[var(--ink)] hover:bg-[var(--desk)] disabled:opacity-30"
                  >
                    <CaretRight size={14} weight="bold" />
                  </button>
                </div>
              )}
              <ShelfDecorItem id={item.id} />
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
                const rightDecorItems: ReactNode[] = [];

                tier.books.forEach((book, localIdx) => {
                  const bookIdx = tier.startIdx + localIdx;
                  group.decor.forEach((item, decorIndex) => {
                    if (Math.max(0, item.slot) === bookIdx) {
                      leftRightItems.push(renderDecorNode(item, decorIndex));
                    }
                  });

                  if (dropTarget?.shelfKey === group.key && dropTarget.slot === bookIdx && dragItem) {
                    leftRightItems.push(renderDropLine(`drop-${group.key}-${bookIdx}`));
                  }

                  const isSelected = selectedBookId === book.id;
                  const isBookDragged = dragItem?.type === 'book' && dragItem.bookId === book.id;
                  const { width: spineW, height: bookH } = computeSpineDimensions(book);
                  const textColor = getContrastTextColor(book.coverColor);
                  const coverUrl = coverUrls[book.id];
                  const W = BOOK_WIDTH;
                  const T = spineW;
                  const H = bookH;

                  leftRightItems.push(
                    <div
                      key={book.id}
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `book:${book.id}`);
                        setSelectedBookId(null);
                        setDragItem({ type: 'book', bookId: book.id, fromKey: group.key });
                      }}
                      onDragEnd={clearDrag}
                      onDragOver={(e) => {
                        if (!dragItem) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const nextSlot = e.clientX < rect.left + rect.width / 2 ? bookIdx : bookIdx + 1;
                        if (dropTarget?.shelfKey !== group.key || dropTarget.slot !== nextSlot) {
                          setDropTarget({ shelfKey: group.key, slot: nextSlot });
                        }
                      }}
                      onDrop={(e) => handleShelfDrop(e, group)}
                      className={`relative shrink-0 cursor-pointer transition-[width,margin] duration-[460ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                        isSelected ? 'z-20 mx-3' : 'z-1'
                      } ${isBookDragged ? 'opacity-45' : ''}`}
                      style={{
                        width: isSelected ? W : T,
                        height: H,
                        transformStyle: 'preserve-3d',
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={isSelected ? `Open ${book.title}` : `Show front cover of ${book.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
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
                            ? { rotateY: 34, x: 14, z: 32, y: -8 }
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

                if (
                  dropTarget?.shelfKey === group.key &&
                  dropTarget.slot === endIdx &&
                  dragItem &&
                  tier.books.length > 0 &&
                  isLastTier
                ) {
                  leftRightItems.push(renderDropLine(`drop-${group.key}-end`));
                }

                if (isLastTier) {
                  group.decor.forEach((item, decorIndex) => {
                    if (item.slot >= group.books.length || item.slot < 0) {
                      rightDecorItems.push(renderDecorNode(item, decorIndex));
                    }
                  });
                }

                return (
                  <div
                    key={`${group.key}-tier-${tierIdx}`}
                    className={`relative overflow-visible rounded-[8px] border border-black/25 shadow-[inset_0_16px_30px_rgba(0,0,0,0.38)] transition-shadow ${
                      isShelfHovered ? 'ring-2 ring-inset ring-[var(--primary)]/60' : ''
                    }`}
                    style={{ backgroundColor: wood.back }}
                    onClick={() => {
                      setSelectedBookId(null);
                      setSelectedDecor(null);
                    }}
                    onDragOver={(e) => {
                      if (!dragItem) return;
                      e.preventDefault();
                      const fallbackSlot = isLastTier ? 999 : endIdx;
                      if (dropTarget?.shelfKey !== group.key || dropTarget.slot !== fallbackSlot) {
                        setDropTarget({ shelfKey: group.key, slot: fallbackSlot });
                      }
                    }}
                    onDrop={(e) => handleShelfDrop(e, group)}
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
                      className="scrollbar-none relative flex min-h-[252px] flex-nowrap items-end gap-[6px] overflow-x-auto px-5 pt-10 pb-[18px] sm:overflow-visible sm:px-12 sm:pt-9 sm:pb-[14px]"
                      style={{ perspective: '1800px', perspectiveOrigin: '50% 32%' }}
                    >
                      {group.books.length === 0 ? (
                        <p className="self-center py-8 text-[13.5px] text-white/55">
                          Empty shelf — move a book here from its menu or drag one in.
                        </p>
                      ) : (
                        leftRightItems
                      )}

                      {rightDecorItems.length > 0 && (
                        <div className="ml-auto flex shrink-0 items-end gap-2 self-end">
                          {rightDecorItems}
                        </div>
                      )}
                    </div>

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
    </div>
  );
}
