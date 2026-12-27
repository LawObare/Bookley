import { db, type StorageKind } from './schema';

export interface BinaryStorageDriver {
  readonly kind: StorageKind;
  savePdf(bookId: string, bytes: ArrayBuffer): Promise<void>;
  readPdf(bookId: string): Promise<ArrayBuffer>;
  deletePdf(bookId: string): Promise<void>;
  getPdfUrl?(bookId: string): Promise<string | null>;
}

const BOOKS_DIR = 'books';
const BASE64_CHUNK_SIZE = 0x8000; // 32KB — safe against JS call stack limits on large PDFs
export const CAPACITOR_WRITE_CHUNK_BYTES = 1_572_864; // 1.5 MiB (exact multiple of 3 for Base64 chunk writes)

/** Splits an ArrayBuffer into bounded slices so native bridges never encode huge files at once. */
export function splitBufferIntoChunks(
  bytes: ArrayBuffer,
  chunkSize = CAPACITOR_WRITE_CHUNK_BYTES,
): ArrayBuffer[] {
  if (bytes.byteLength === 0) return [bytes];
  const step = Math.max(1, Math.floor(chunkSize));
  const chunks: ArrayBuffer[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += step) {
    chunks.push(bytes.slice(offset, Math.min(offset + step, bytes.byteLength)));
  }
  return chunks;
}

export function arrayBufferToBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  if (view.length === 0) return '';
  const chunks: string[] = [];
  for (let i = 0; i < view.length; i += BASE64_CHUNK_SIZE) {
    const slice = view.subarray(i, i + BASE64_CHUNK_SIZE);
    let binary = '';
    for (let j = 0; j < slice.length; j += 1) {
      binary += String.fromCharCode(slice[j]);
    }
    chunks.push(binary);
  }
  return btoa(chunks.join(''));
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  if (!base64) return new ArrayBuffer(0);
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out.buffer;
}

class TauriFsStorageDriver implements BinaryStorageDriver {
  readonly kind: StorageKind = 'tauri';

  private async getFs() {
    return import('@tauri-apps/plugin-fs');
  }

  async savePdf(bookId: string, bytes: ArrayBuffer): Promise<void> {
    const { mkdir, writeFile, BaseDirectory } = await this.getFs();
    await mkdir(BOOKS_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
    await writeFile(`${BOOKS_DIR}/${bookId}.pdf`, new Uint8Array(bytes), {
      baseDir: BaseDirectory.AppData,
    });
  }

  async readPdf(bookId: string): Promise<ArrayBuffer> {
    const { readFile, BaseDirectory } = await this.getFs();
    const data = await readFile(`${BOOKS_DIR}/${bookId}.pdf`, {
      baseDir: BaseDirectory.AppData,
    });
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }

  async deletePdf(bookId: string): Promise<void> {
    const { remove, BaseDirectory } = await this.getFs();
    try {
      await remove(`${BOOKS_DIR}/${bookId}.pdf`, { baseDir: BaseDirectory.AppData });
    } catch {
      // Ignore missing file on delete
    }
  }
}

class CapacitorFsStorageDriver implements BinaryStorageDriver {
  readonly kind: StorageKind = 'capacitor';

  private async getFs() {
    return import('@capacitor/filesystem');
  }

  async savePdf(bookId: string, bytes: ArrayBuffer): Promise<void> {
    const { Filesystem, Directory } = await this.getFs();
    const path = `${BOOKS_DIR}/${bookId}.pdf`;
    const chunks = splitBufferIntoChunks(bytes, CAPACITOR_WRITE_CHUNK_BYTES);
    await Filesystem.writeFile({
      path,
      data: arrayBufferToBase64(chunks[0]),
      directory: Directory.Data,
      recursive: true,
    });
    for (let i = 1; i < chunks.length; i += 1) {
      await Filesystem.appendFile({
        path,
        data: arrayBufferToBase64(chunks[i]),
        directory: Directory.Data,
      });
    }
  }

  async getPdfUrl(bookId: string): Promise<string | null> {
    try {
      const [{ Filesystem, Directory }, { Capacitor }] = await Promise.all([
        this.getFs(),
        import('@capacitor/core'),
      ]);
      const { uri } = await Filesystem.getUri({
        path: `${BOOKS_DIR}/${bookId}.pdf`,
        directory: Directory.Data,
      });
      return Capacitor.convertFileSrc(uri);
    } catch {
      return null;
    }
  }

  async readPdf(bookId: string): Promise<ArrayBuffer> {
    const url = await this.getPdfUrl(bookId);
    if (url) {
      try {
        const res = await fetch(url);
        if (res.ok) return await res.arrayBuffer();
      } catch {
        // Fall through to bridge read if WebView fetch fails
      }
    }
    const { Filesystem, Directory } = await this.getFs();
    const result = await Filesystem.readFile({
      path: `${BOOKS_DIR}/${bookId}.pdf`,
      directory: Directory.Data,
    });
    if (typeof result.data === 'string') {
      return base64ToArrayBuffer(result.data);
    }
    return result.data.arrayBuffer();
  }

  async deletePdf(bookId: string): Promise<void> {
    const { Filesystem, Directory } = await this.getFs();
    try {
      await Filesystem.deleteFile({
        path: `${BOOKS_DIR}/${bookId}.pdf`,
        directory: Directory.Data,
      });
    } catch {
      // Ignore missing file on delete
    }
  }
}

class OpfsStorageDriver implements BinaryStorageDriver {
  readonly kind: StorageKind = 'opfs';

  private async getBooksDir(create: boolean): Promise<FileSystemDirectoryHandle> {
    const root = await navigator.storage.getDirectory();
    return root.getDirectoryHandle(BOOKS_DIR, { create });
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

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function isCapacitorNativeRuntime(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const { Capacitor } = await import('@capacitor/core');
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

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

let cachedDriver: Promise<BinaryStorageDriver> | null = null;

/**
 * Selects the best binary PDF storage driver for the current platform:
 * Tauri FS (desktop) -> Capacitor Filesystem (mobile) -> OPFS (browser) -> IndexedDB fallback.
 */
export function getBinaryStorageDriver(): Promise<BinaryStorageDriver> {
  if (!cachedDriver) {
    cachedDriver = (async () => {
      if (isTauriRuntime()) return new TauriFsStorageDriver();
      if (await isCapacitorNativeRuntime()) return new CapacitorFsStorageDriver();
      if (await probeOpfs()) return new OpfsStorageDriver();
      return new IdbStorageDriver();
    })();
  }
  return cachedDriver;
}

function driverForKind(storageKind: StorageKind): BinaryStorageDriver | null {
  switch (storageKind) {
    case 'tauri':
      return new TauriFsStorageDriver();
    case 'capacitor':
      return new CapacitorFsStorageDriver();
    case 'opfs':
      return new OpfsStorageDriver();
    case 'idb':
      return new IdbStorageDriver();
    default:
      return null;
  }
}

export async function getPdfUrl(
  bookId: string,
  storageKind: StorageKind,
): Promise<string | null> {
  const driver = driverForKind(storageKind) ?? (await getBinaryStorageDriver());
  if (!driver.getPdfUrl) return null;
  return driver.getPdfUrl(bookId);
}

export async function readPdfBytes(bookId: string, storageKind: StorageKind): Promise<ArrayBuffer> {
  const driver = driverForKind(storageKind) ?? (await getBinaryStorageDriver());
  return driver.readPdf(bookId);
}

export async function deletePdfBytes(bookId: string, storageKind: StorageKind): Promise<void> {
  const driver = driverForKind(storageKind) ?? (await getBinaryStorageDriver());
  await driver.deletePdf(bookId);
}
