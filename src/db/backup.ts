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

export type BackupFileKind = 'book-notes' | 'full-backup' | 'invalid';

/** Detects whether JSON text is a single-book notes export or a full library backup. */
export function detectBackupKind(jsonText: string): BackupFileKind {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
      return 'invalid';
    }
    if (
      parsed.book &&
      typeof parsed.book === 'object' &&
      !Array.isArray(parsed.books)
    ) {
      return 'book-notes';
    }
    if (
      Array.isArray(parsed.books) &&
      Array.isArray(parsed.annotations) &&
      Array.isArray(parsed.bookmarks)
    ) {
      return 'full-backup';
    }
    return 'invalid';
  } catch {
    return 'invalid';
  }
}

/**
 * Remaps annotation and bookmark `bookId`s from a backup onto local books matched by PDF
 * `fingerprint`, so restoring a backup on a second device attaches notes to the right books.
 */
export function remapBackupRecordsByFingerprint(
  backupBooks: Array<Pick<BookRecord, 'id' | 'fingerprint'>>,
  localBooks: Array<Pick<BookRecord, 'id' | 'fingerprint'>>,
  incomingAnnotations: AnnotationRecord[],
  incomingBookmarks: BookmarkRecord[],
): { annotations: AnnotationRecord[]; bookmarks: BookmarkRecord[] } {
  const localIdByFingerprint = new Map<string, string>();
  for (const book of localBooks) {
    localIdByFingerprint.set(book.fingerprint, book.id);
  }
  const bookIdMap = new Map<string, string>();
  for (const bBook of backupBooks) {
    const localId = localIdByFingerprint.get(bBook.fingerprint);
    if (localId) {
      bookIdMap.set(bBook.id, localId);
    }
  }
  return {
    annotations: incomingAnnotations.map((ann) => {
      const mapped = bookIdMap.get(ann.bookId);
      return mapped ? { ...ann, bookId: mapped } : ann;
    }),
    bookmarks: incomingBookmarks.map((bm) => {
      const mapped = bookIdMap.get(bm.bookId);
      return mapped ? { ...bm, bookId: mapped } : bm;
    }),
  };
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

  const localBooks = await db.books.toArray();
  const remapped = remapBackupRecordsByFingerprint(
    Array.isArray(parsed.books) ? parsed.books : [],
    localBooks,
    parsed.annotations,
    parsed.bookmarks,
  );

  const localAnnotations = await db.annotations.toArray();
  const mergedAnnotations = mergeAnnotations(localAnnotations, remapped.annotations);
  await db.annotations.bulkPut(mergedAnnotations);

  if (remapped.bookmarks.length > 0) {
    await db.bookmarks.bulkPut(remapped.bookmarks);
  }

  return {
    mergedAnnotations: remapped.annotations.length,
    mergedBookmarks: remapped.bookmarks.length,
  };
}

export async function triggerJsonDownload(
  filename: string,
  contents: string,
): Promise<'shared' | 'saved' | 'downloaded'> {
  const browserDownload = () => {
    const blob = new Blob([contents], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Defer revocation so WebKitGTK / mobile WebViews never abort the download
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      try {
        await Filesystem.writeFile({
          path: `Bookley/${filename}`,
          data: contents,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        const { uri } = await Filesystem.getUri({
          path: `Bookley/${filename}`,
          directory: Directory.Cache,
        });
        const { Share } = await import('@capacitor/share');
        const { value: canShare } = await Share.canShare();
        if (canShare) {
          await Share.share({
            title: filename,
            url: uri,
            dialogTitle: 'Export Bookley backup',
          });
          return 'shared';
        }
      } catch {
        // Fall through to Documents save if Share is cancelled or unavailable
      }
      await Filesystem.writeFile({
        path: `Bookley/${filename}`,
        data: contents,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      return 'saved';
    }
  } catch {
    // Fall back to standard browser download
  }

  browserDownload();
  return 'downloaded';
}
