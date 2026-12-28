import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { db, type BookRecord } from './schema';
import { getBinaryStorageDriver } from './storage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const DEFAULT_SPINE_COLOR = '#881337';

/** Rich literary clothbound hardcover palette for coverless / text-only-page-1 PDFs. */
export const HARDCOVER_PALETTE = [
  '#881337',
  '#4A2B2E',
  '#231D30',
  '#264238',
  '#7C3A2D',
  '#2B2729',
  '#6E4B2A',
  '#6D283E',
  '#22324A',
  '#5A4942',
] as const;

export function pickHardcoverColor(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return HARDCOVER_PALETTE[(hash >>> 0) % HARDCOVER_PALETTE.length];
}

/**
 * Detects plain white text/praise/title PDF pages so Bookley swaps them for a clean
 * clothbound hardcover instead of showing a wall of tiny white text on the shelf.
 */
export function isLikelyTextOnlyPage(sourceCanvas: HTMLCanvasElement): boolean {
  const sampleSize = 48;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleSize;
  sampleCanvas.height = sampleSize;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  ctx.drawImage(sourceCanvas, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
  let whiteCount = 0;
  let colorfulCount = 0;
  const total = sampleSize * sampleSize;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (min > 232) whiteCount += 1;
    if (max - min > 24 && (max + min) / 2 < 238) colorfulCount += 1;
  }

  return whiteCount / total > 0.8 && colorfulCount / total < 0.04;
}

/** Resizes a user-uploaded cover image to a crisp WebP thumbnail and extracts its spine color. */
export async function resizeImageToCoverBlob(
  file: File,
): Promise<{ blob: Blob; color: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file.'));
      el.src = url;
    });
    const maxW = 420;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const color = extractDominantColor(canvas);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode cover image.'))),
        'image/webp',
        0.86,
      );
    });
    return { blob, color };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class PdfPasswordRequiredError extends Error {
  readonly incorrectPassword: boolean;
  constructor(incorrectPassword = false) {
    super(incorrectPassword ? 'Incorrect PDF password.' : 'This PDF requires a password.');
    this.name = 'PdfPasswordRequiredError';
    this.incorrectPassword = incorrectPassword;
  }
}

export class InvalidPdfError extends Error {
  constructor(message = 'This file could not be opened as a valid PDF.') {
    super(message);
    this.name = 'InvalidPdfError';
  }
}

export type IngestPdfResult =
  | { status: 'added'; book: BookRecord }
  | { status: 'duplicate'; book: BookRecord };

const JUNK_TITLE_PATTERNS = [
  /^microsoft\s+word/i,
  /^untitled/i,
  /^document\s*\d*$/i,
  /^presentation\s*\d*$/i,
  /^powerpoint/i,
  /^slide\s*\d*$/i,
  /\.(docx?|pdf|pptx?|odt|rtf|txt)$/i,
];

const MINOR_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to']);

/**
 * Uses PDF metadata title if meaningful; otherwise prettifies the filename.
 */
export function cleanPdfTitle(metadataTitle: string | undefined | null, filename: string): string {
  const trimmedMeta = (metadataTitle ?? '').trim().replace(/\s+/g, ' ');
  const isJunkMeta =
    trimmedMeta.length < 2 || JUNK_TITLE_PATTERNS.some((pattern) => pattern.test(trimmedMeta));

  if (!isJunkMeta) {
    return trimmedMeta;
  }

  let base = filename.replace(/\.pdf$/i, '').trim();
  // Strip leading ISBN or long numeric archive prefixes like "9780134685991_"
  base = base.replace(/^\d{10,13}[_\-\s]+/, '');
  // Replace separators with spaces and collapse
  base = base.replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

  if (!base) return 'Untitled Book';

  return base
    .split(' ')
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && MINOR_WORDS.has(lower)) {
        return lower;
      }
      if (/^[A-Z0-9]{2,4}$/.test(word)) {
        return word;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/** Per ISO 32000-1, `%PDF-` may appear anywhere within the first 1,024 bytes. */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024) - 5;
  for (let i = 0; i <= limit; i += 1) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

export async function computeSha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(digest));
  const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `sha256:${hex}`;
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Samples a downscaled copy of Page 1 to pick a rich dominant color for auto-styled
 * standing spines, ignoring near-white paper margins and near-black text ink.
 */
export function extractDominantColor(sourceCanvas: HTMLCanvasElement): string {
  const sampleSize = 48;
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleSize;
  sampleCanvas.height = sampleSize;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return DEFAULT_SPINE_COLOR;

  ctx.drawImage(sourceCanvas, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 200) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lightness = (max + min) / 2;
    const saturation = max - min;

    // Skip plain paper background and dark body ink
    if (lightness > 230 || lightness < 24) continue;
    if (saturation < 14) continue;

    const qr = r >> 5;
    const qg = g >> 5;
    const qb = b >> 5;
    const key = `${qr}-${qg}-${qb}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.r += r;
      existing.g += g;
      existing.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) {
      best = bucket;
    }
  }

  if (!best || best.count < 8) {
    return DEFAULT_SPINE_COLOR;
  }

  return `#${toHex(best.r / best.count)}${toHex(best.g / best.count)}${toHex(best.b / best.count)}`;
}

async function renderCoverThumbnail(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  fingerprint: string,
): Promise<{
  coverBlob?: Blob;
  coverColor: string;
}> {
  try {
    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 360;
    const scale = Math.min(2, targetWidth / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext('2d');
    if (!context) return { coverColor: pickHardcoverColor(fingerprint) };

    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, canvasContext: context, viewport }).promise;

    if (isLikelyTextOnlyPage(canvas)) {
      page.cleanup();
      return { coverBlob: undefined, coverColor: pickHardcoverColor(fingerprint) };
    }

    const coverColor = extractDominantColor(canvas);

    const coverBlob = await new Promise<Blob | undefined>((resolve) => {
      canvas.toBlob((blob) => resolve(blob ?? undefined), 'image/webp', 0.82);
    });

    page.cleanup();
    return { coverBlob, coverColor };
  } catch {
    return { coverColor: pickHardcoverColor(fingerprint) };
  }
}

/**
 * Validates a chosen upload shelf ID against existing categories, falling back to `null` (General)
 * if unset or if the referenced shelf no longer exists.
 */
export function resolveUploadCategoryId(
  selectedId: string | null | undefined,
  categories: Array<{ id: string }>,
): string | null {
  if (!selectedId) return null;
  return categories.some((c) => c.id === selectedId) ? selectedId : null;
}

export async function ingestPdfFile(
  file: File,
  password?: string,
  categoryId?: string | null,
): Promise<IngestPdfResult> {
  const bytes = await file.arrayBuffer();
  if (!hasPdfHeader(new Uint8Array(bytes))) {
    throw new InvalidPdfError('This file is not a valid PDF document.');
  }

  const fingerprint = await computeSha256(bytes);
  const existing = await db.books.where('fingerprint').equals(fingerprint).first();
  if (existing) {
    return { status: 'duplicate', book: existing };
  }

  // Clone bytes because PDF.js may transfer the buffer to its worker
  const pdfCopy = bytes.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: pdfCopy, password });
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    const err = error as { name?: string; code?: number };
    if (err?.name === 'PasswordException') {
      // code 1 = NEED_PASSWORD, code 2 = INCORRECT_PASSWORD
      throw new PdfPasswordRequiredError(err.code === 2);
    }
    throw new InvalidPdfError();
  }

  try {
    const meta = await pdfDoc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as { Title?: string; Author?: string };

    const title = cleanPdfTitle(info.Title, file.name);
    const rawAuthor = (info.Author ?? '').trim();
    const author = /^unknown/i.test(rawAuthor) ? '' : rawAuthor;
    const { coverBlob, coverColor } = await renderCoverThumbnail(pdfDoc, fingerprint);

    const bookId = crypto.randomUUID();
    const driver = await getBinaryStorageDriver();
    await driver.savePdf(bookId, bytes);

    const book: BookRecord = {
      id: bookId,
      fingerprint,
      title,
      author,
      pageCount: pdfDoc.numPages,
      coverBlob,
      coverColor,
      currentPage: 1,
      shelf: 'unread',
      categoryId: categoryId ?? null,
      storageKind: driver.kind,
      fileSize: file.size,
      addedAt: new Date().toISOString(),
      lastReadAt: null,
    };

    await db.books.put(book);
    return { status: 'added', book };
  } finally {
    await loadingTask.destroy();
  }
}
