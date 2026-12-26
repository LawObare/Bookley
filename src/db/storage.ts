import { db, type StorageKind } from './schema';

export interface BinaryStorageDriver {
  readonly kind: StorageKind;
  savePdf(bookId: string, bytes: ArrayBuffer): Promise<void>;
  readPdf(bookId: string): Promise<ArrayBuffer>;
  deletePdf(bookId: string): Promise<void>;
}

const OPFS_DIR = 'books';

class OpfsStorageDriver implements BinaryStorageDriver {
  readonly kind: StorageKind = 'opfs';

  private async getBooksDir(create: boolean): Promise<FileSystemDirectoryHandle> {
    const root = await navigator.storage.getDirectory();
    return root.getDirectoryHandle(OPFS_DIR, { create });
  }

  async savePdf(bookId: string, bytes: ArrayBuffer): Promise<void> {
    const dir = await this.getBooksDir(true);
    const fileHandle = await dir.getFileHandle(`${bookId}.pdf`, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(bytes);
    await writable.close();
  }

  async readPdf(bookId: string): Promise<ArrayBuffer> {
    const dir = await this.getBooksDir(false);
    const fileHandle = await dir.getFileHandle(`${bookId}.pdf`, { create: false });
    const file = await fileHandle.getFile();
    return file.arrayBuffer();
  }

  async deletePdf(bookId: string): Promise<void> {
    try {
      const dir = await this.getBooksDir(false);
      await dir.removeEntry(`${bookId}.pdf`);
    } catch (error) {
      if ((error as DOMException)?.name !== 'NotFoundError') {
        throw error;
      }
    }
  }
}

class IdbStorageDriver implements BinaryStorageDriver {
  readonly kind: StorageKind = 'idb';

  async savePdf(bookId: string, bytes: ArrayBuffer): Promise<void> {
    await db.bookFiles.put({ bookId, data: bytes });
  }

  async readPdf(bookId: string): Promise<ArrayBuffer> {
    const record = await db.bookFiles.get(bookId);
    if (!record) {
      throw new Error(`Missing PDF binary for book "${bookId}".`);
    }
    return record.data;
  }

  async deletePdf(bookId: string): Promise<void> {
    await db.bookFiles.delete(bookId);
  }
}

let cachedDriver: Promise<BinaryStorageDriver> | null = null;

async function probeOpfs(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    return false;
  }
  try {
    const root = await navigator.storage.getDirectory();
    const probe = await root.getFileHandle('.bookley-probe', { create: true });
    const writable = await probe.createWritable();
    await writable.write(new Uint8Array([1]));
    await writable.close();
    await root.removeEntry('.bookley-probe');
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the best available binary PDF storage driver for the current platform.
 * Uses OPFS on desktop/mobile webviews when writable, falling back to IndexedDB.
 * Tauri FS and Capacitor Filesystem drivers plug in cleanly here in Phase 6.
 */
export function getBinaryStorageDriver(): Promise<BinaryStorageDriver> {
  if (!cachedDriver) {
    cachedDriver = probeOpfs().then((ok) => (ok ? new OpfsStorageDriver() : new IdbStorageDriver()));
  }
  return cachedDriver;
}

export async function readPdfBytes(bookId: string, storageKind: StorageKind): Promise<ArrayBuffer> {
  if (storageKind === 'idb') {
    return new IdbStorageDriver().readPdf(bookId);
  }
  const driver = await getBinaryStorageDriver();
  return driver.readPdf(bookId);
}

export async function deletePdfBytes(bookId: string, storageKind: StorageKind): Promise<void> {
  if (storageKind === 'idb') {
    await new IdbStorageDriver().deletePdf(bookId);
    return;
  }
  const driver = await getBinaryStorageDriver();
  await driver.deletePdf(bookId);
}
