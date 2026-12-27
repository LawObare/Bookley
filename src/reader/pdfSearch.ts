import type * as pdfjsLib from 'pdfjs-dist';

export interface PdfSearchMatch {
  id: string;
  pageNumber: number;
  matchIndexOnPage: number;
  snippetBefore: string;
  matchText: string;
  snippetAfter: string;
}

const SNIPPET_RADIUS = 36;

/**
 * Pure, case-insensitive search across extracted per-page PDF strings.
 */
export function findTextMatchesInPages(
  pagesText: string[],
  rawQuery: string,
  maxMatches = 200,
): PdfSearchMatch[] {
  const query = rawQuery.trim();
  if (!query) return [];
  const lowerQuery = query.toLowerCase();
  const matches: PdfSearchMatch[] = [];

  for (let i = 0; i < pagesText.length; i += 1) {
    const pageText = pagesText[i] ?? '';
    if (!pageText) continue;
    const lowerPage = pageText.toLowerCase();
    let searchFrom = 0;
    let matchIndexOnPage = 0;

    while (searchFrom <= lowerPage.length - lowerQuery.length) {
      const idx = lowerPage.indexOf(lowerQuery, searchFrom);
      if (idx === -1) break;

      const start = Math.max(0, idx - SNIPPET_RADIUS);
      const end = Math.min(pageText.length, idx + query.length + SNIPPET_RADIUS);
      const snippetBefore = (start > 0 ? '…' : '') + pageText.slice(start, idx).replace(/\s+/g, ' ');
      const matchText = pageText.slice(idx, idx + query.length);
      const snippetAfter =
        pageText.slice(idx + query.length, end).replace(/\s+/g, ' ') +
        (end < pageText.length ? '…' : '');

      matches.push({
        id: `p${i + 1}-m${matchIndexOnPage}`,
        pageNumber: i + 1,
        matchIndexOnPage,
        snippetBefore,
        matchText,
        snippetAfter,
      });

      matchIndexOnPage += 1;
      searchFrom = idx + Math.max(1, lowerQuery.length);
      if (matches.length >= maxMatches) {
        return matches;
      }
    }
  }

  return matches;
}

/**
 * Extracts normalized plain text for every page in a PDF document.
 * Respects `AbortSignal` so switching books cancels indexing promptly.
 */
export async function extractBookPageTexts(
  doc: pdfjsLib.PDFDocumentProxy,
  signal?: AbortSignal,
): Promise<string[]> {
  const results: string[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    if (signal?.aborted) break;
    let page: pdfjsLib.PDFPageProxy | null = null;
    try {
      page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const parts: string[] = [];
      for (const item of content.items) {
        if ('str' in item && typeof item.str === 'string') {
          parts.push(item.str);
        }
      }
      results.push(parts.join(' ').replace(/\s+/g, ' ').trim());
    } catch {
      results.push('');
    } finally {
      try {
        page?.cleanup();
      } catch {
        // Ignore cleanup errors on destroyed documents
      }
    }
  }
  return results;
}
