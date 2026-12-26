import {
  db,
  type AnnotationRecord,
  type BookleyFullBackup,
  type BookleyNotesExport,
  type BookRecord,
  type BookmarkRecord,
} from './schema';

export function buildBookNotesExport(
  book: BookRecord,
  bookmarks: BookmarkRecord[],
  annotations: AnnotationRecord[],
): BookleyNotesExport {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    book: {
      fingerprint: book.fingerprint,
      title: book.title,
      author: book.author,
      pageCount: book.pageCount,
      currentPage: book.currentPage,
    },
    bookmarks: bookmarks.map(({ bookId: _bookId, ...rest }) => rest),
    annotations: annotations.map(({ bookId: _bookId, ...rest }) => rest),
  };
}

/**
 * Merges incoming annotations with local annotations by `id`.
 * Keeps whichever record has the newer `updatedAt` timestamp without wiping local additions.
 */
export function mergeAnnotations(
  local: AnnotationRecord[],
  incoming: AnnotationRecord[],
): AnnotationRecord[] {
  const byId = new Map<string, AnnotationRecord>();
  for (const item of local) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
    } else if (Date.parse(item.updatedAt) > Date.parse(existing.updatedAt)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

export async function exportBookNotes(bookId: string): Promise<string> {
  const book = await db.books.get(bookId);
  if (!book) {
    throw new Error('Book not found.');
  }
  const [bookmarks, annotations] = await Promise.all([
    db.bookmarks.where('bookId').equals(bookId).toArray(),
    db.annotations.where('bookId').equals(bookId).toArray(),
  ]);
  const payload = buildBookNotesExport(book, bookmarks, annotations);
  return JSON.stringify(payload, null, 2);
}

export async function importBookNotes(
  jsonText: string,
): Promise<{ bookTitle: string; importedAnnotations: number; importedBookmarks: number }> {
  const parsed = JSON.parse(jsonText) as Partial<BookleyNotesExport>;
  if (parsed?.schemaVersion !== 1 || !parsed.book?.fingerprint) {
    throw new Error('Invalid .bookley.json notes file.');
  }

  const book = await db.books.where('fingerprint').equals(parsed.book.fingerprint).first();
  if (!book) {
    throw new Error(`Add "${parsed.book.title ?? 'this book'}" to your library first before importing its notes.`);
  }

  const localAnnotations = await db.annotations.where('bookId').equals(book.id).toArray();
  const incomingAnnotations: AnnotationRecord[] = (parsed.annotations ?? []).map((item) => ({
    ...item,
    bookId: book.id,
  }));
  const merged = mergeAnnotations(localAnnotations, incomingAnnotations);
  await db.annotations.bulkPut(merged);

  const incomingBookmarks: BookmarkRecord[] = (parsed.bookmarks ?? []).map((bm) => ({
    ...bm,
    bookId: book.id,
  }));
  if (incomingBookmarks.length > 0) {
    await db.bookmarks.bulkPut(incomingBookmarks);
  }

  return {
    bookTitle: book.title,
    importedAnnotations: incomingAnnotations.length,
    importedBookmarks: incomingBookmarks.length,
  };
}

export async function exportFullLibraryBackup(): Promise<string> {
  const [preferences, categories, books, bookmarks, annotations] = await Promise.all([
    db.preferences.get('default'),
    db.categories.orderBy('order').toArray(),
    db.books.toArray(),
    db.bookmarks.toArray(),
    db.annotations.toArray(),
  ]);
  const backup: BookleyFullBackup = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    preferences,
    categories,
    books: books.map(({ coverBlob: _cover, ...rest }) => rest),
    bookmarks,
    annotations,
  };
  return JSON.stringify(backup, null, 2);
}

export async function importFullLibraryBackup(jsonText: string): Promise<{ mergedAnnotations: number; mergedBookmarks: number }> {
  const parsed = JSON.parse(jsonText) as Partial<BookleyFullBackup>;
  if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.annotations) || !Array.isArray(parsed.bookmarks)) {
    throw new Error('Invalid Bookley backup file.');
  }

  if (parsed.preferences) {
    await db.preferences.put(parsed.preferences);
  }

  if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
    await db.categories.bulkPut(parsed.categories);
  }

  const localAnnotations = await db.annotations.toArray();
  const mergedAnnotations = mergeAnnotations(localAnnotations, parsed.annotations);
  await db.annotations.bulkPut(mergedAnnotations);

  if (parsed.bookmarks.length > 0) {
    await db.bookmarks.bulkPut(parsed.bookmarks);
  }

  return {
    mergedAnnotations: parsed.annotations.length,
    mergedBookmarks: parsed.bookmarks.length,
  };
}

export function triggerJsonDownload(filename: string, contents: string) {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
