import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { MAX_DECOR_PER_SHELF } from '@/components/library/ShelfDecor';
import {
  db,
  type BookRecord,
  type BookShelf,
  type ShelfCategoryRecord,
  type ShelfDecorId,
  type ShelfDecorPlacement,
} from '@/db/schema';
import { ingestPdfFile, type IngestPdfResult } from '@/db/importPdf';
import { deletePdfBytes } from '@/db/storage';

export function useLibrary() {
  const rawBooks = useLiveQuery(
    () => db.books.orderBy('addedAt').reverse().toArray(),
    [],
  );

  const rawCategories = useLiveQuery(
    () => db.categories.orderBy('order').toArray(),
    [],
  );

  const isLoading = rawBooks === undefined || rawCategories === undefined;
  const books = rawBooks ?? [];
  const categories = rawCategories ?? [];

  const importFiles = useCallback(
    async (files: FileList | File[], password?: string, categoryId?: string | null) => {
      const list = Array.from(files);
      const results: IngestPdfResult[] = [];
      for (const file of list) {
        results.push(await ingestPdfFile(file, password, categoryId));
      }
      return results;
    },
    [],
  );

  const renameBook = useCallback(async (id: string, title: string, author: string) => {
    await db.books.update(id, { title: title.trim(), author: author.trim() });
  }, []);

  const updateBookCover = useCallback(
    async (id: string, coverBlob: Blob | undefined, coverColor?: string) => {
      const patch: Partial<BookRecord> = { coverBlob };
      if (coverColor) patch.coverColor = coverColor;
      await db.books.update(id, patch);
    },
    [],
  );

  const setBookShelf = useCallback(async (id: string, shelf: BookShelf) => {
    await db.books.update(id, { shelf });
  }, []);

  const setBookCategory = useCallback(async (id: string, categoryId: string | null) => {
    await db.books.update(id, { categoryId });
  }, []);

  const createCategory = useCallback(async (name: string): Promise<ShelfCategoryRecord> => {
    const existing = await db.categories.count();
    const record: ShelfCategoryRecord = {
      id: crypto.randomUUID(),
      name: name.trim(),
      order: existing,
      decor: ['snake-plant'],
      createdAt: new Date().toISOString(),
    };
    await db.categories.put(record);
    return record;
  }, []);

  const renameCategory = useCallback(async (id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await db.categories.update(id, { name: trimmed });
  }, []);

  const updateCategoryDecor = useCallback(
    async (
      id: string,
      decor: ShelfDecorId[],
      decorPlacements?: ShelfDecorPlacement[],
    ) => {
      const nextDecor = decor.slice(0, MAX_DECOR_PER_SHELF);
      const nextPlacements = decorPlacements
        ? decorPlacements.slice(0, MAX_DECOR_PER_SHELF)
        : nextDecor.map((decorId) => ({ id: decorId, slot: 999 }));
      await db.categories.update(id, { decor: nextDecor, decorPlacements: nextPlacements });
    },
    [],
  );

  const reorderBookOnShelf = useCallback(
    async (bookId: string, targetCategoryId: string | null, insertIndex: number) => {
      await db.transaction('rw', db.books, async () => {
        const allBooks = await db.books.toArray();
        const moving = allBooks.find((b) => b.id === bookId);
        if (!moving) return;

        const targetBooks = allBooks
          .filter((b) => {
            if (b.id === bookId) return false;
            return targetCategoryId === null ? !b.categoryId : b.categoryId === targetCategoryId;
          })
          .sort((a, b) => {
            const ao = a.shelfOrder ?? Number.MAX_SAFE_INTEGER;
            const bo = b.shelfOrder ?? Number.MAX_SAFE_INTEGER;
            if (ao !== bo) return ao - bo;
            return b.addedAt.localeCompare(a.addedAt);
          });

        const clamped = Math.max(0, Math.min(insertIndex, targetBooks.length));
        targetBooks.splice(clamped, 0, moving);

        for (let idx = 0; idx < targetBooks.length; idx += 1) {
          await db.books.update(targetBooks[idx].id, {
            categoryId: targetCategoryId,
            shelfOrder: idx,
          });
        }
      });
    },
    [],
  );

  const deleteCategory = useCallback(async (id: string) => {
    await db.transaction('rw', db.categories, db.books, async () => {
      const affected = await db.books.where('categoryId').equals(id).toArray();
      for (const book of affected) {
        await db.books.update(book.id, { categoryId: null });
      }
      await db.categories.delete(id);
    });
  }, []);

  const deleteBook = useCallback(async (book: BookRecord) => {
    await deletePdfBytes(book.id, book.storageKind);
    await db.transaction('rw', db.books, db.annotations, db.bookmarks, async () => {
      await db.annotations.where('bookId').equals(book.id).delete();
      await db.bookmarks.where('bookId').equals(book.id).delete();
      await db.books.delete(book.id);
    });
  }, []);

  return {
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
  };
}
