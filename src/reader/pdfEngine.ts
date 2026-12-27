import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { InvalidPdfError, PdfPasswordRequiredError } from '@/db/importPdf';
import type { BookRecord } from '@/db/schema';
import { getPdfUrl, readPdfBytes } from '@/db/storage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfDocumentHandle = {
  doc: pdfjsLib.PDFDocumentProxy;
  destroy: () => Promise<void>;
};

export interface PdfOutlineItem {
  title: string;
  pageNumber: number | null;
  items: PdfOutlineItem[];
}

export async function openPdfDocument(
  book: BookRecord,
  password?: string,
): Promise<PdfDocumentHandle> {
  const url = await getPdfUrl(book.id, book.storageKind);
  const loadingTask = url
    ? pdfjsLib.getDocument({ url, password })
    : pdfjsLib.getDocument({
        data: new Uint8Array(await readPdfBytes(book.id, book.storageKind)),
        password,
      });

  try {
    const doc = await loadingTask.promise;
    return {
      doc,
      destroy: async () => {
        try {
          await loadingTask.destroy();
        } catch {
          // Ignore teardown errors during rapid view switching
        }
      },
    };
  } catch (error) {
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup errors on failed open
    }
    const err = error as { name?: string; code?: number; message?: string };
    if (err?.name === 'PasswordException') {
      throw new PdfPasswordRequiredError(err.code === 2);
    }
    throw new InvalidPdfError(err?.message || 'Could not open this PDF document.');
  }
}

async function resolveDestPage(
  doc: pdfjsLib.PDFDocumentProxy,
  dest: string | Array<unknown> | null,
): Promise<number | null> {
  if (!dest) return null;
  try {
    const resolved = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(resolved) || !resolved[0]) return null;
    const index = await doc.getPageIndex(resolved[0] as Parameters<typeof doc.getPageIndex>[0]);
    return index + 1;
  } catch {
    return null;
  }
}

export async function extractOutline(doc: pdfjsLib.PDFDocumentProxy): Promise<PdfOutlineItem[]> {
  try {
    const raw = await doc.getOutline();
    if (!raw || raw.length === 0) return [];

    const mapItems = async (items: typeof raw): Promise<PdfOutlineItem[]> => {
      const results: PdfOutlineItem[] = [];
      for (const item of items) {
        const pageNumber = await resolveDestPage(doc, item.dest);
        const children = item.items?.length ? await mapItems(item.items) : [];
        results.push({
          title: item.title?.trim() || 'Untitled section',
          pageNumber,
          items: children,
        });
      }
      return results;
    };

    return await mapItems(raw);
  } catch {
    return [];
  }
}
