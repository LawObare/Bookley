import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Books,
  CheckCircle,
  FolderSimplePlus,
  Info,
  MagnifyingGlass,
  Moon,
  PaintBrush,
  Plus,
  SpinnerGap,
  SquaresFour,
  Sun,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import emptyLibrarySvg from '@/assets/illustrations/empty-library.svg';
import emptySearchSvg from '@/assets/illustrations/empty-search.svg';
import { CircularProgress } from '@/components/common/CircularProgress';
import { EmptyState } from '@/components/common/EmptyState';
import {
  detectBackupKind,
  exportBookNotes,
  exportFullLibraryBackup,
  importBookNotes,
  importFullLibraryBackup,
  triggerJsonDownload,
} from '@/db/backup';
import {
  HARDCOVER_PALETTE,
  InvalidPdfError,
  PdfPasswordRequiredError,
  resizeImageToCoverBlob,
  resolveUploadCategoryId,
} from '@/db/importPdf';
import type {
  BookRecord,
  BookShelf,
  ShelfCategoryRecord,
  ShelfDecorId,
  ShelfDecorPlacement,
} from '@/db/schema';
import { useAppUpdater } from '@/hooks/useAppUpdater';
import { useShelfCustomization } from '@/hooks/useShelfCustomization';
import type { ThemeMode } from '@/hooks/useTheme';
import { BookCover } from './BookCover';
import { getBookProgressPercent } from './colorUtils';
import { CoverGrid } from './CoverGrid';
import { LicensesModal } from './LicensesModal';
import {
  isShelfDecorId,
  MAX_DECOR_PER_SHELF,
  pickDefaultDecorX,
} from './ShelfDecor';
import { ShelfCustomizeModal } from './ShelfCustomizeModal';
import { StandingBookshelf } from './StandingBookshelf';

type LibraryViewMode = 'shelf' | 'grid';
type NoticeTone = 'info' | 'success' | 'error';

interface NoticeState {
  tone: NoticeTone;
  message: string;
}

const VIEW_MODE_KEY = 'bookley-library-view';

interface LibraryViewProps {
  books: BookRecord[];
  categories: ShelfCategoryRecord[];
  isLoading?: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenBook: (book: BookRecord) => void;
  onImportFiles: (
    files: FileList | File[],
    password?: string,
    categoryId?: string | null,
  ) => Promise<Array<{ status: 'added' | 'duplicate'; book: BookRecord }>>;
  onRenameBook: (id: string, title: string, author: string) => Promise<void>;
  onUpdateBookCover: (
    id: string,
    coverBlob: Blob | undefined,
    coverColor?: string,
  ) => Promise<void>;
  onSetShelf: (id: string, shelf: BookShelf) => Promise<void>;
  onMoveToCategory: (id: string, categoryId: string | null) => Promise<void>;
  onCreateCategory: (name: string) => Promise<ShelfCategoryRecord>;
  onRenameCategory: (id: string, name: string) => Promise<void>;
  onUpdateCategoryDecor: (
    id: string,
    decor: ShelfDecorId[],
    decorPlacements?: ShelfDecorPlacement[],
  ) => Promise<void>;
  onReorderBook: (bookId: string, targetCategoryId: string | null, insertIndex: number) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onDeleteBook: (book: BookRecord) => Promise<void>;
}

export function LibraryView({
  books,
  categories,
  isLoading = false,
  theme,
  onToggleTheme,
  onOpenBook,
  onImportFiles,
  onRenameBook,
  onUpdateBookCover,
  onSetShelf,
  onMoveToCategory,
  onCreateCategory,
  onRenameCategory,
  onUpdateCategoryDecor,
  onReorderBook,
  onDeleteCategory,
  onDeleteBook,
}: LibraryViewProps) {
  const { shelfStyle, updateShelfStyle } = useShelfCustomization();
  const updater = useAppUpdater();
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<LibraryViewMode>(() => {
    const stored =
      typeof window !== 'undefined' ? window.localStorage.getItem(VIEW_MODE_KEY) : null;
    return stored === 'grid' ? 'grid' : 'shelf';
  });
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showLicenses, setShowLicenses] = useState(false);
  const [pendingPasswordFile, setPendingPasswordFile] = useState<{
    file: File;
    incorrect: boolean;
    categoryId: string | null;
  } | null>(null);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<File[] | null>(null);
  const [uploadCategoryId, setUploadCategoryId] = useState<string | null>(null);
  const [lastUploadCategoryId, setLastUploadCategoryId] = useState<string | null>(null);
  const [showInlineNewShelf, setShowInlineNewShelf] = useState(false);
  const [inlineNewShelfName, setInlineNewShelfName] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [editingBook, setEditingBook] = useState<BookRecord | null>(null);
  const [detailsBook, setDetailsBook] = useState<BookRecord | null>(null);
  const [coverEditingBook, setCoverEditingBook] = useState<BookRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [showNewShelf, setShowNewShelf] = useState(false);
  const [newShelfName, setNewShelfName] = useState('');
  const [customizingTarget, setCustomizingTarget] = useState<{
    open: boolean;
    category: ShelfCategoryRecord | null;
  }>({ open: false, category: null });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const presetUploadCategoryRef = useRef<string | null | 'unset'>('unset');

  const openFilePicker = (presetCategoryId: string | null | 'unset' = 'unset') => {
    presetUploadCategoryRef.current = presetCategoryId;
    fileInputRef.current?.click();
  };

  const changeViewMode = (next: LibraryViewMode) => {
    setViewMode(next);
    window.localStorage.setItem(VIEW_MODE_KEY, next);
  };

  const showNotice = (tone: NoticeTone, message: string) => {
    setNotice({ tone, message });
    window.setTimeout(() => {
      setNotice((current) => (current?.message === message ? null : current));
    }, 3600);
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return books;
    return books.filter((book) => {
      const catName = book.categoryId
        ? (categories.find((c) => c.id === book.categoryId)?.name ?? '').toLowerCase()
        : 'general';
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [books, categories, searchQuery]);

  const visibleCategories = useMemo(() => {
    if (categories.length === 0) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((cat) => {
      if (cat.name.toLowerCase().includes(q)) return true;
      return filteredBooks.some((b) => b.categoryId === cat.id);
    });
  }, [categories, filteredBooks, searchQuery]);

  const showGeneralShelf = useMemo(() => {
    if (categories.length === 0) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if ('general'.includes(q)) return true;
    return filteredBooks.some(
      (b) => !b.categoryId || !categories.some((c) => c.id === b.categoryId),
    );
  }, [categories, filteredBooks, searchQuery]);

  const handleIngest = async (
    files: FileList | File[],
    password?: string,
    categoryId: string | null = null,
  ) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setIsImporting(true);
    try {
      for (const file of fileArray) {
        try {
          const [result] = await onImportFiles([file], password, categoryId);
          setPendingPasswordFile(null);
          setPasswordInput('');
          if (result.status === 'duplicate') {
            showNotice('info', 'Already on your shelf — opened your copy.');
            onOpenBook(result.book);
          } else {
            const shelfName = categoryId
              ? categories.find((c) => c.id === categoryId)?.name ?? null
              : null;
            showNotice(
              'success',
              shelfName
                ? `Added “${result.book.title}” to ${shelfName}.`
                : `Added “${result.book.title}”.`,
            );
          }
        } catch (error) {
          if (error instanceof PdfPasswordRequiredError) {
            setPendingPasswordFile({
              file,
              incorrect: error.incorrectPassword,
              categoryId,
            });
            return;
          }
          if (error instanceof InvalidPdfError) {
            showNotice('error', error.message);
          } else {
            showNotice('error', 'This file could not be opened.');
          }
        }
      }
    } finally {
      setIsImporting(false);
    }
  };

  const openUploadShelfModal = (files: File[]) => {
    setUploadCategoryId(resolveUploadCategoryId(lastUploadCategoryId, categories));
    setShowInlineNewShelf(false);
    setInlineNewShelfName('');
    setPendingUploadFiles(files);
  };

  const closeUploadShelfModal = () => {
    setPendingUploadFiles(null);
    setShowInlineNewShelf(false);
    setInlineNewShelfName('');
  };

  const handleConfirmUploadShelf = async () => {
    const files = pendingUploadFiles;
    if (!files || files.length === 0) return;

    let targetCategoryId: string | null;
    if (showInlineNewShelf && inlineNewShelfName.trim()) {
      const created = await onCreateCategory(inlineNewShelfName.trim());
      targetCategoryId = created.id;
    } else {
      targetCategoryId = resolveUploadCategoryId(uploadCategoryId, categories);
    }

    setLastUploadCategoryId(targetCategoryId);
    closeUploadShelfModal();
    void handleIngest(files, undefined, targetCategoryId);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    const preset = presetUploadCategoryRef.current;
    presetUploadCategoryRef.current = 'unset';
    if (files.length === 0) return;

    if (preset !== 'unset') {
      void handleIngest(files, undefined, preset);
    } else if (categories.length > 0) {
      openUploadShelfModal(files);
    } else {
      void handleIngest(files, undefined, null);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = event.dataTransfer.files ? Array.from(event.dataTransfer.files) : [];
    if (files.length === 0) return;
    if (categories.length > 0) {
      openUploadShelfModal(files);
    } else {
      void handleIngest(files, undefined, null);
    }
  };

  const handleCreateShelf = async () => {
    const trimmed = newShelfName.trim();
    if (!trimmed) return;
    await onCreateCategory(trimmed);
    setNewShelfName('');
    setShowNewShelf(false);
    showNotice('success', `Created shelf “${trimmed}”.`);
  };

  const handleExportBookNotes = async (book: BookRecord) => {
    try {
      const json = await exportBookNotes(book.id);
      const slug =
        book.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'book';
      const outcome = await triggerJsonDownload(`${slug}.bookley.json`, json);
      showNotice(
        'success',
        outcome === 'saved'
          ? `Saved notes for “${book.title}” to Documents/Bookley.`
          : `Exported notes for “${book.title}”.`,
      );
    } catch {
      showNotice('error', 'Could not export notes.');
    }
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportFullLibraryBackup();
      const outcome = await triggerJsonDownload(
        `bookley-backup-${new Date().toISOString().slice(0, 10)}.json`,
        json,
      );
      showNotice(
        'success',
        outcome === 'saved'
          ? 'Backup saved to Documents/Bookley.'
          : outcome === 'shared'
            ? 'Backup ready to share.'
            : 'Library backup saved.',
      );
    } catch {
      showNotice('error', 'Could not export backup.');
    }
  };

  const handleImportBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const kind = detectBackupKind(text);
      if (kind === 'book-notes') {
        const res = await importBookNotes(text);
        showNotice('success', `Imported notes for “${res.bookTitle}”.`);
      } else if (kind === 'full-backup') {
        await importFullLibraryBackup(text);
        showNotice('success', 'Backup restored.');
      } else {
        showNotice('error', 'Unrecognized Bookley backup file.');
      }
    } catch (error) {
      showNotice('error', error instanceof Error ? error.message : 'Invalid backup file.');
    }
  };

  // Close open Library modals cleanly on Escape and Android hardware Back button
  useEffect(() => {
    const closeTopModal = (): boolean => {
      if (pendingPasswordFile) {
        setPendingPasswordFile(null);
        setPasswordInput('');
        return true;
      }
      if (pendingUploadFiles) {
        closeUploadShelfModal();
        return true;
      }
      if (editingBook) {
        setEditingBook(null);
        return true;
      }
      if (coverEditingBook) {
        setCoverEditingBook(null);
        return true;
      }
      if (detailsBook) {
        setDetailsBook(null);
        return true;
      }
      if (customizingTarget.open) {
        setCustomizingTarget({ open: false, category: null });
        return true;
      }
      if (showLicenses) {
        setShowLicenses(false);
        return true;
      }
      if (showNewShelf) {
        setShowNewShelf(false);
        return true;
      }
      return false;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      closeTopModal();
    };
    const onBookleyBack = (event: Event) => {
      if (closeTopModal()) {
        event.preventDefault();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('bookley-back', onBookleyBack);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('bookley-back', onBookleyBack);
    };
  }, [
    pendingPasswordFile,
    pendingUploadFiles,
    editingBook,
    coverEditingBook,
    detailsBook,
    customizingTarget.open,
    showLicenses,
    showNewShelf,
  ]);

  const openRename = (book: BookRecord) => {
    setEditingBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author);
  };

  const handleSaveRename = async () => {
    if (!editingBook || !editTitle.trim()) return;
    await onRenameBook(editingBook.id, editTitle, editAuthor);
    setEditingBook(null);
    showNotice('success', 'Book updated.');
  };

  const handleUploadCustomCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !coverEditingBook) return;
    try {
      const { blob, color } = await resizeImageToCoverBlob(file);
      await onUpdateBookCover(coverEditingBook.id, blob, color);
      setCoverEditingBook(null);
      showNotice('success', 'Cover updated.');
    } catch {
      showNotice('error', 'Could not read that image file.');
    }
  };

  const handlePickClothColor = async (color: string) => {
    if (!coverEditingBook) return;
    await onUpdateBookCover(coverEditingBook.id, undefined, color);
    setCoverEditingBook(null);
    showNotice('success', 'Switched to clothbound hardcover.');
  };

  const handleSetShelf = async (book: BookRecord, shelf: BookShelf) => {
    await onSetShelf(book.id, shelf);
    showNotice('success', shelf === 'finished' ? 'Marked as Finished.' : 'Moved to Reading.');
  };

  const handleMoveToCategory = async (book: BookRecord, categoryId: string | null) => {
    await onMoveToCategory(book.id, categoryId);
    const label = categoryId
      ? categories.find((c) => c.id === categoryId)?.name ?? 'shelf'
      : 'General';
    showNotice('success', `Moved “${book.title}” to ${label}.`);
  };

  const handleDeleteCategory = async (category: ShelfCategoryRecord) => {
    await onDeleteCategory(category.id);
    showNotice('info', `Removed shelf “${category.name}” (books kept).`);
  };

  const handleRenameCategory = async (categoryId: string, name: string) => {
    await onRenameCategory(categoryId, name);
    setCustomizingTarget((prev) =>
      prev.category && prev.category.id === categoryId
        ? { ...prev, category: { ...prev.category, name } }
        : prev,
    );
    showNotice('success', `Renamed shelf to “${name}”.`);
  };

  const handleReorderBook = (
    bookId: string,
    targetCategoryId: string | null,
    insertIndex: number,
  ) => {
    void onReorderBook(bookId, targetCategoryId, insertIndex);
  };

  const getPlacementsForShelf = (shelfKey: string): ShelfDecorPlacement[] => {
    if (shelfKey === 'default' || shelfKey === 'general') {
      const decor = shelfStyle.defaultDecor;
      const existing = shelfStyle.defaultDecorPlacements;
      if (existing && existing.length === decor.length) {
        return existing.map((p) => ({ ...p }));
      }
      return decor.map((id, idx) => ({
        id,
        slot: existing?.[idx]?.slot ?? 999,
        ...(existing?.[idx]?.x !== undefined ? { x: existing[idx].x } : {}),
        ...(existing?.[idx]?.tier !== undefined ? { tier: existing[idx].tier } : {}),
      }));
    }
    const cat = categories.find((c) => c.id === shelfKey);
    if (!cat) return [];
    if (cat.decorPlacements && cat.decorPlacements.length === cat.decor.length) {
      return cat.decorPlacements.map((p) => ({ ...p }));
    }
    return cat.decor.map((id, idx) => ({
      id,
      slot: cat.decorPlacements?.[idx]?.slot ?? 999,
      ...(cat.decorPlacements?.[idx]?.x !== undefined ? { x: cat.decorPlacements[idx].x } : {}),
      ...(cat.decorPlacements?.[idx]?.tier !== undefined
        ? { tier: cat.decorPlacements[idx].tier }
        : {}),
    }));
  };

  const savePlacementsForShelf = (shelfKey: string, next: ShelfDecorPlacement[]) => {
    const capped = next.slice(0, MAX_DECOR_PER_SHELF);
    const decorIds = capped.map((p) => p.id);
    if (shelfKey === 'default' || shelfKey === 'general') {
      updateShelfStyle({ defaultDecor: decorIds, defaultDecorPlacements: capped });
    } else {
      void onUpdateCategoryDecor(shelfKey, decorIds, capped);
    }
  };

  const handleMoveDecor = (
    fromShelfKey: string,
    decorIndex: number,
    toShelfKey: string,
    target: { slot: number; x?: number; tier?: number },
  ) => {
    const sourcePlacements = getPlacementsForShelf(fromShelfKey);
    const moved = sourcePlacements[decorIndex];
    if (!moved) return;

    const nextItem: ShelfDecorPlacement = {
      id: moved.id,
      slot: target.slot,
      ...(target.x !== undefined ? { x: target.x } : {}),
      ...(target.tier !== undefined ? { tier: target.tier } : {}),
    };

    if (fromShelfKey === toShelfKey) {
      const updated = sourcePlacements.map((item, idx) =>
        idx === decorIndex ? nextItem : item,
      );
      savePlacementsForShelf(fromShelfKey, updated);
      return;
    }

    const nextSource = sourcePlacements.filter((_, idx) => idx !== decorIndex);
    const destPlacements = getPlacementsForShelf(toShelfKey);
    const nextDest = [...destPlacements, nextItem].slice(-MAX_DECOR_PER_SHELF);
    savePlacementsForShelf(fromShelfKey, nextSource);
    savePlacementsForShelf(toShelfKey, nextDest);
  };

  const handleDelete = async (book: BookRecord) => {
    await onDeleteBook(book);
    showNotice('info', `Removed “${book.title}”.`);
  };

  const headingLabel = 'All Books';

  const activeDecor = (
    customizingTarget.category
      ? customizingTarget.category.decor
      : shelfStyle.defaultDecor
  ).filter(isShelfDecorId);

  const handleChangeDecor = (decor: ShelfDecorId[]) => {
    const currentPlacements = customizingTarget.category
      ? getPlacementsForShelf(customizingTarget.category.id)
      : getPlacementsForShelf('default');
    const nextPlacements: ShelfDecorPlacement[] = [];
    for (const id of decor) {
      const match = currentPlacements.find((p) => p.id === id);
      if (match) {
        nextPlacements.push({ ...match });
      } else {
        nextPlacements.push({
          id,
          slot: 999,
          x: pickDefaultDecorX(nextPlacements),
        });
      }
    }

    if (customizingTarget.category) {
      void onUpdateCategoryDecor(customizingTarget.category.id, decor, nextPlacements);
      setCustomizingTarget((prev) =>
        prev.category
          ? { ...prev, category: { ...prev.category, decor, decorPlacements: nextPlacements } }
          : prev,
      );
    } else {
      updateShelfStyle({ defaultDecor: decor, defaultDecorPlacements: nextPlacements });
    }
  };

  return (
    <div
      className="flex min-h-screen flex-col bg-[var(--canvas)] text-[var(--ink)]"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) {
          setIsDragging(false);
          return;
        }
        handleDrop(e);
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={backupInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportBackup}
      />

      {/* Minimal Single-Row Header */}
      <header className="safe-pt border-b border-[var(--border)] bg-[var(--paper)] px-3 py-2.5 sm:px-4 sm:py-3 md:px-7">
        <div className="mx-auto flex max-w-[1220px] flex-nowrap items-center justify-between gap-2 sm:gap-3 md:gap-5">
          <span className="font-brand shrink-0 text-[25px] leading-none tracking-[0.01em] text-[var(--ink)] sm:text-[28px] md:text-[36px]">
            Bookley
          </span>

          {/* Desktop Center Search */}
          <div className="hidden items-center gap-5 md:flex">
            <label className="flex w-[220px] items-center gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-[13.5px] text-[var(--ink-muted)]">
              <MagnifyingGlass size={16} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shelf..."
                aria-label="Search shelf"
                className="w-full bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div
              role="group"
              aria-label="Library view mode"
              className="inline-flex overflow-hidden rounded-[7px] border border-[var(--border)] bg-[var(--canvas)]"
            >
              <button
                type="button"
                aria-label="Standing Bookshelf view"
                aria-pressed={viewMode === 'shelf'}
                onClick={() => changeViewMode('shelf')}
                className={`inline-flex h-[34px] w-[34px] items-center justify-center transition-colors sm:h-[38px] sm:w-[38px] ${
                  viewMode === 'shelf'
                    ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Books size={17} />
              </button>
              <button
                type="button"
                aria-label="Cover Grid view"
                aria-pressed={viewMode === 'grid'}
                onClick={() => changeViewMode('grid')}
                className={`inline-flex h-[34px] w-[34px] items-center justify-center transition-colors sm:h-[38px] sm:w-[38px] ${
                  viewMode === 'grid'
                    ? 'bg-[var(--primary-tint)] text-[var(--primary)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <SquaresFour size={17} />
              </button>
            </div>

            {viewMode === 'shelf' && (
              <button
                type="button"
                onClick={() => setCustomizingTarget({ open: true, category: null })}
                title="Customize shelf"
                aria-label="Customize shelf"
                className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] sm:h-[38px] sm:w-[38px]"
              >
                <PaintBrush size={18} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNewShelf(true)}
              title="New shelf category"
              aria-label="New shelf category"
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] sm:h-[38px] sm:w-[38px]"
            >
              <FolderSimplePlus size={18} />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[7px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)] sm:h-[38px] sm:w-[38px]"
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>

            <button
              type="button"
              disabled={isImporting}
              aria-label={isImporting ? 'Adding PDF' : 'Add PDF'}
              onClick={() => openFilePicker('unset')}
              className="ml-0.5 inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] bg-[var(--primary)] px-2.5 py-1.5 text-[13.5px] font-semibold text-[var(--primary-ink)] transition-colors hover:bg-[var(--primary-hover)] active:bg-[var(--primary-pressed)] disabled:opacity-60 sm:ml-1 sm:min-h-[38px] sm:px-3.5 sm:py-2"
            >
              {isImporting ? (
                <SpinnerGap size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Plus size={16} aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isImporting ? 'Adding...' : 'Add PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Quiet In-App Update Bar */}
      {updater.availableVersion && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-[var(--border)] bg-[var(--paper)] px-4 py-2 text-[13px] text-[var(--ink)] md:px-7"
        >
          <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-between gap-2">
            <span>
              {updater.status === 'downloading'
                ? updater.progressPct >= 100 && updater.installKind === 'deb'
                  ? `Installing Bookley v${updater.availableVersion}... confirm system password prompt if shown.`
                  : updater.progressPct >= 100
                    ? `Installing Bookley v${updater.availableVersion}...`
                    : `Downloading Bookley v${updater.availableVersion}... ${updater.progressPct}%`
                : updater.status === 'error'
                  ? updater.error ?? 'Could not install update.'
                  : updater.canSelfInstall
                    ? `Bookley v${updater.availableVersion} is ready to install.`
                    : `Bookley v${updater.availableVersion} is available.`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {updater.canSelfInstall ? (
                <>
                  <button
                    type="button"
                    disabled={updater.status === 'downloading'}
                    onClick={() => void updater.installUpdate()}
                    className="rounded-[6px] bg-[var(--primary)] px-3 py-1 text-[12.5px] font-semibold text-[var(--primary-ink)] transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
                  >
                    {updater.status === 'downloading'
                      ? 'Installing...'
                      : updater.status === 'error'
                        ? 'Retry update'
                        : 'Update & Restart'}
                  </button>
                  {updater.status === 'error' && updater.downloadUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => void updater.openDownload()}
                        className="rounded-[6px] border border-[var(--border)] bg-[var(--desk)] px-3 py-1 text-[12.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--border)]/60"
                      >
                        {updater.installKind === 'deb'
                          ? 'Download .deb'
                          : updater.installKind === 'nsis'
                            ? 'Download installer'
                            : 'Download release'}
                      </button>
                      {updater.debInstallCommand && (
                        <button
                          type="button"
                          onClick={() => {
                            const cmd = updater.debInstallCommand;
                            if (!cmd) return;
                            navigator.clipboard
                              .writeText(cmd)
                              .then(() => {
                                showNotice(
                                  'info',
                                  'Upgrade command copied — paste in Terminal to install.',
                                );
                              })
                              .catch(() => {
                                showNotice('error', 'Could not copy upgrade command.');
                              });
                          }}
                          className="rounded-[6px] border border-[var(--border)] bg-[var(--desk)] px-3 py-1 text-[12.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--border)]/60"
                        >
                          Copy apt command
                        </button>
                      )}
                    </>
                  )}
                </>
              ) : updater.mode === 'android' && updater.downloadUrl ? (
                <a
                  href={updater.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-[6px] bg-[var(--primary)] px-3 py-1 text-[12.5px] font-semibold text-[var(--primary-ink)] transition-colors hover:bg-[var(--primary-hover)]"
                >
                  Download APK
                </a>
              ) : updater.downloadUrl ? (
                <button
                  type="button"
                  onClick={() => void updater.openDownload()}
                  className="rounded-[6px] bg-[var(--primary)] px-3 py-1 text-[12.5px] font-semibold text-[var(--primary-ink)] transition-colors hover:bg-[var(--primary-hover)]"
                >
                  View release
                </button>
              ) : null}
              {updater.status !== 'downloading' && (
                <button
                  type="button"
                  onClick={updater.dismiss}
                  aria-label="Dismiss update notice"
                  className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Compact Search Row */}
      <div className="border-b border-[var(--border)] bg-[var(--canvas)] px-4 py-2.5 md:hidden">
        <label className="flex w-full items-center gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--paper)] px-3 py-1.5 text-[13.5px] text-[var(--ink-muted)]">
          <MagnifyingGlass size={16} aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search shelf..."
            aria-label="Search shelf"
            className="w-full bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
        </label>
      </div>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col px-4 py-7 md:px-8 md:py-8">
        {isLoading ? (
          <div className="flex-1" aria-busy="true" />
        ) : books.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              illustration={emptyLibrarySvg}
              illustrationAlt="Quiet empty bookshelf illustration"
              title="Your shelf is quiet"
              description="Choose a PDF from your device or drop one here to begin reading."
              actionLabel="Add PDF"
              actionIcon={<Plus size={16} aria-hidden="true" />}
              onAction={() => openFilePicker('unset')}
            />
          </div>
        ) : filteredBooks.length === 0 && visibleCategories.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              illustration={emptySearchSvg}
              illustrationAlt="No matching books illustration"
              title="Nothing matches that title"
              description="Try a different word or clear your search to see your full shelf."
              actionLabel="Clear Search"
              actionIcon={<X size={16} aria-hidden="true" />}
              onAction={() => setSearchQuery('')}
            />
          </div>
        ) : (
          <section>
            <div className="mb-5 flex items-baseline justify-between gap-4">
              <h1 className="font-display text-[length:var(--text-xl)] font-semibold tracking-[-0.015em]">
                {headingLabel}
              </h1>
              <span className="text-[13px] text-[var(--ink-muted)]">
                {filteredBooks.length} {filteredBooks.length === 1 ? 'book' : 'books'}
                {viewMode === 'shelf' && (
                  <>
                    <span className="hidden sm:inline"> · click to turn · drag books &amp; props</span>
                    <span className="sm:hidden"> · tap to turn</span>
                  </>
                )}
              </span>
            </div>

            {viewMode === 'shelf' ? (
              <StandingBookshelf
                books={filteredBooks}
                categories={categories.length === 0 ? [] : visibleCategories}
                shelfStyle={shelfStyle}
                isDark={theme === 'dark'}
                showGeneralWhenFiltered={showGeneralShelf}
                onOpenBook={onOpenBook}
                onShowDetails={setDetailsBook}
                onRenameBook={openRename}
                onChangeCover={setCoverEditingBook}
                onSetShelf={handleSetShelf}
                onMoveToCategory={handleMoveToCategory}
                onReorderBook={handleReorderBook}
                onMoveDecor={handleMoveDecor}
                onExportNotes={handleExportBookNotes}
                onDeleteBook={handleDelete}
                onAddPdfToCategory={(categoryId) => openFilePicker(categoryId)}
                onCustomizeCategory={(category) => setCustomizingTarget({ open: true, category })}
                onDeleteCategory={handleDeleteCategory}
              />
            ) : (
              <CoverGrid
                books={filteredBooks}
                categories={categories}
                onOpenBook={onOpenBook}
                onShowDetails={setDetailsBook}
                onRenameBook={openRename}
                onChangeCover={setCoverEditingBook}
                onSetShelf={handleSetShelf}
                onMoveToCategory={handleMoveToCategory}
                onExportNotes={handleExportBookNotes}
                onDeleteBook={handleDelete}
              />
            )}
          </section>
        )}
      </main>

      {/* Quiet Footer: Licenses, Updates & Backup */}
      <footer className="safe-pb mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 pt-2 pb-5 text-[12px] text-[var(--ink-muted)] md:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowLicenses(true)}
            className="transition-colors hover:text-[var(--ink)]"
          >
            Licenses
          </button>
          {updater.isSupported && (
            <>
              <span aria-hidden="true" className="opacity-50">
                ·
              </span>
              <button
                type="button"
                disabled={updater.status === 'checking' || updater.status === 'downloading'}
                onClick={() => {
                  void updater.checkNow().then((res) => {
                    if (res.state === 'up-to-date') {
                      showNotice('info', 'Bookley is up to date.');
                    } else if (res.state === 'error') {
                      showNotice('error', 'Could not check for updates right now.');
                    }
                  });
                }}
                className="transition-colors hover:text-[var(--ink)] disabled:opacity-50"
              >
                {updater.status === 'checking' ? 'Checking…' : 'Check for updates'}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {(books.length > 0 || categories.length > 0) && (
            <>
              <button
                type="button"
                onClick={handleExportBackup}
                className="transition-colors hover:text-[var(--ink)]"
              >
                Export backup
              </button>
              <span aria-hidden="true" className="opacity-50">
                ·
              </span>
            </>
          )}
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="transition-colors hover:text-[var(--ink)]"
          >
            Import backup
          </button>
        </div>
      </footer>

      {showLicenses && <LicensesModal onClose={() => setShowLicenses(false)} />}

      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[var(--canvas)]/90 p-6">
          <div className="rounded-[10px] border-2 border-dashed border-[var(--primary)] bg-[var(--paper)] px-10 py-8 text-center">
            <p className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              Drop PDF to add to your shelf
            </p>
          </div>
        </div>
      )}

      {/* New Shelf Category Modal */}
      {showNewShelf && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowNewShelf(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreateShelf();
            }}
            className="w-full max-w-[380px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              New shelf
            </h2>
            <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
              Group books under a category like Coding, Design, or Fiction.
            </p>
            <input
              type="text"
              autoFocus
              required
              value={newShelfName}
              onChange={(e) => setNewShelfName(e.target.value)}
              placeholder="Shelf name"
              className="mt-4 w-full rounded-[7px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3.5 py-2.5 text-[14.5px] text-[var(--ink)]"
            />
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowNewShelf(false)}
                className="px-3 py-2 text-[14px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[7px] bg-[var(--primary)] px-4 py-2 text-[14px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
              >
                Create Shelf
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customize Shelf Modal */}
      {customizingTarget.open && (
        <ShelfCustomizeModal
          title={
            customizingTarget.category
              ? `Customize “${customizingTarget.category.name}”`
              : 'Customize Shelves'
          }
          categoryName={customizingTarget.category?.name}
          shelfStyle={shelfStyle}
          selectedDecor={activeDecor}
          onRenameCategory={
            customizingTarget.category
              ? (name) => void handleRenameCategory(customizingTarget.category!.id, name)
              : undefined
          }
          onChangeStyle={updateShelfStyle}
          onChangeDecor={handleChangeDecor}
          onClose={() => setCustomizingTarget({ open: false, category: null })}
        />
      )}

      {/* Book Details Modal (shows reading progress & metadata cleanly on demand) */}
      {detailsBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDetailsBook(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Details for ${detailsBook.title}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <div className="flex gap-5">
              <div className="w-[108px] shrink-0">
                <BookCover book={detailsBook} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                <div>
                  <h2 className="font-display line-clamp-3 text-[18px] font-semibold leading-snug text-[var(--ink)]">
                    {detailsBook.title}
                  </h2>
                  {detailsBook.author && (
                    <p className="mt-1 truncate text-[13.5px] text-[var(--ink-muted)]">
                      {detailsBook.author}
                    </p>
                  )}
                  <p className="mt-1.5 text-[12px] text-[var(--ink-muted)]">
                    {detailsBook.categoryId
                      ? categories.find((c) => c.id === detailsBook.categoryId)?.name ?? 'General'
                      : 'General'}
                    {' · '}
                    {detailsBook.fileSize >= 1024 * 1024
                      ? `${(detailsBook.fileSize / (1024 * 1024)).toFixed(1)} MB`
                      : `${Math.max(1, Math.round(detailsBook.fileSize / 1024))} KB`}
                  </p>
                </div>

                <div className="flex items-center gap-3.5 rounded-[8px] border border-[var(--border)] bg-[var(--canvas)] p-3">
                  <CircularProgress
                    percent={getBookProgressPercent(detailsBook)}
                    size={52}
                    strokeWidth={4}
                  />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--ink)]">
                      {detailsBook.shelf === 'finished'
                        ? 'Finished'
                        : detailsBook.shelf === 'reading'
                          ? 'Currently Reading'
                          : 'Unread'}
                    </p>
                    <p className="text-[12.5px] tabular-nums text-[var(--ink-muted)]">
                      Page {detailsBook.currentPage} of {detailsBook.pageCount}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <span className="text-[12px] text-[var(--ink-muted)]">
                {detailsBook.lastReadAt
                  ? `Last read ${new Date(detailsBook.lastReadAt).toLocaleDateString()}`
                  : 'Not opened yet'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailsBook(null)}
                  className="px-3 py-1.5 text-[13.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailsBook;
                    setDetailsBook(null);
                    onOpenBook(target);
                  }}
                  className="rounded-[7px] bg-[var(--primary)] px-4 py-1.5 text-[13.5px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
                >
                  Open Book
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden custom cover image input */}
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadCustomCover}
      />

      {/* Change Cover Modal */}
      {coverEditingBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setCoverEditingBook(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change cover"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              Change cover
            </h2>
            <p className="mt-1 truncate text-[13.5px] text-[var(--ink-muted)]">
              {coverEditingBook.title}
            </p>

            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-[7px] bg-[var(--primary)] px-4 py-2.5 text-[14px] font-semibold text-[var(--primary-ink)] transition-colors hover:bg-[var(--primary-hover)]"
            >
              <UploadSimple size={16} aria-hidden="true" />
              <span>Upload cover image</span>
            </button>

            <div className="mt-5">
              <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Or use a clothbound hardcover
              </p>
              <div className="grid grid-cols-5 gap-2.5">
                {HARDCOVER_PALETTE.map((hex) => {
                  const isCurrent = !coverEditingBook.coverBlob && coverEditingBook.coverColor === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => void handlePickClothColor(hex)}
                      aria-label={`Set hardcover color ${hex}`}
                      className={`h-[44px] w-full rounded-[6px] border-2 transition-transform hover:scale-105 ${
                        isCurrent ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setCoverEditingBook(null)}
                className="px-3 py-1.5 text-[14px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {editingBook && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEditingBook(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveRename();
            }}
            className="w-full max-w-[400px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              Rename book
            </h2>
            <label className="mt-4 block text-[13px] font-medium text-[var(--ink-secondary)]">
              Title
              <input
                type="text"
                autoFocus
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1.5 w-full rounded-[7px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3.5 py-2 text-[14.5px] text-[var(--ink)]"
              />
            </label>
            <label className="mt-3 block text-[13px] font-medium text-[var(--ink-secondary)]">
              Author
              <input
                type="text"
                value={editAuthor}
                onChange={(e) => setEditAuthor(e.target.value)}
                placeholder="Optional"
                className="mt-1.5 w-full rounded-[7px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3.5 py-2 text-[14.5px] text-[var(--ink)]"
              />
            </label>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="px-3 py-2 text-[14px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[7px] bg-[var(--primary)] px-4 py-2 text-[14px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add to Shelf Picker Modal (shown when uploading PDFs with custom shelves present) */}
      {pendingUploadFiles && pendingUploadFiles.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeUploadShelfModal}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Add to shelf"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void handleConfirmUploadShelf();
            }}
            className="w-full max-w-[400px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              Add to shelf
            </h2>
            <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
              {pendingUploadFiles.length === 1
                ? `Choose where to place “${pendingUploadFiles[0].name}”.`
                : `Choose where to place ${pendingUploadFiles.length} PDF files.`}
            </p>

            <div className="mt-4 flex max-h-[42dvh] flex-col gap-1.5 overflow-y-auto pr-0.5">
              {[
                { id: null as string | null, name: 'General' },
                ...categories.map((cat) => ({ id: cat.id, name: cat.name })),
              ].map((option) => {
                const isSelected = !showInlineNewShelf && uploadCategoryId === option.id;
                return (
                  <button
                    key={option.id ?? 'general'}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setShowInlineNewShelf(false);
                      setUploadCategoryId(option.id);
                    }}
                    className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[7px] border px-3.5 py-2 text-left text-[14px] font-medium transition-colors ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--desk)]/60'
                    }`}
                  >
                    <span className="truncate">{option.name}</span>
                    {isSelected && <CheckCircle size={16} weight="fill" className="shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t border-[var(--border)] pt-3">
              {!showInlineNewShelf ? (
                <button
                  type="button"
                  onClick={() => setShowInlineNewShelf(true)}
                  className="inline-flex items-center gap-1.5 rounded-[6px] px-1.5 py-1 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--desk)] hover:text-[var(--ink)]"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Create new shelf</span>
                </button>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                    New shelf name
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={inlineNewShelfName}
                      onChange={(e) => setInlineNewShelfName(e.target.value)}
                      placeholder="e.g. Architecture, Essays"
                      className="h-[38px] min-w-0 flex-1 rounded-[7px] border border-[var(--primary)] bg-[var(--canvas)] px-3 text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setShowInlineNewShelf(false);
                        setInlineNewShelfName('');
                      }}
                      aria-label="Cancel new shelf"
                      className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[7px] text-[var(--ink-muted)] hover:bg-[var(--desk)] hover:text-[var(--ink)]"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={closeUploadShelfModal}
                className="px-3 py-2 text-[14px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={showInlineNewShelf && !inlineNewShelfName.trim()}
                className="rounded-[7px] bg-[var(--primary)] px-4 py-2 text-[14px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)] disabled:opacity-50"
              >
                {pendingUploadFiles.length === 1
                  ? 'Add Book'
                  : `Add ${pendingUploadFiles.length} Books`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Session-Only Password Prompt for Locked PDFs */}
      {pendingPasswordFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            setPendingPasswordFile(null);
            setPasswordInput('');
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void handleIngest(
                [pendingPasswordFile.file],
                passwordInput,
                pendingPasswordFile.categoryId,
              );
            }}
            className="w-full max-w-[380px] rounded-[10px] border border-[var(--border)] bg-[var(--paper)] p-6 shadow-[var(--shadow-soft)]"
          >
            <h2 className="font-display text-[length:var(--text-xl)] font-semibold text-[var(--ink)]">
              This book is locked
            </h2>
            <p className="mt-1.5 text-[14px] text-[var(--ink-muted)]">
              Enter the password for “{pendingPasswordFile.file.name}”. It is kept only for this
              session.
            </p>
            <input
              type="password"
              autoFocus
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="PDF password"
              className="mt-4 w-full rounded-[7px] border border-[var(--border-strong)] bg-[var(--canvas)] px-3.5 py-2.5 text-[14.5px] text-[var(--ink)]"
            />
            {pendingPasswordFile.incorrect && (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[var(--error)]">
                <WarningCircle size={16} aria-hidden="true" />
                <span>Incorrect password. Please try again.</span>
              </p>
            )}
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setPendingPasswordFile(null);
                  setPasswordInput('');
                }}
                className="px-3 py-2 text-[14px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-[7px] bg-[var(--primary)] px-4 py-2 text-[14px] font-semibold text-[var(--primary-ink)] hover:bg-[var(--primary-hover)]"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quiet Status Notice */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[7px] border border-[var(--border)] bg-[var(--paper)] px-4 py-2.5 text-[13.5px] font-medium text-[var(--ink)] shadow-[var(--shadow-soft)]"
        >
          {notice.tone === 'success' && (
            <CheckCircle size={16} className="shrink-0 text-[var(--success)]" aria-hidden="true" />
          )}
          {notice.tone === 'error' && (
            <WarningCircle size={16} className="shrink-0 text-[var(--error)]" aria-hidden="true" />
          )}
          {notice.tone === 'info' && (
            <Info size={16} className="shrink-0 text-[var(--info)]" aria-hidden="true" />
          )}
          <span>{notice.message}</span>
        </div>
      )}
    </div>
  );
}
