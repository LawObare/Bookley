import type { NormalizedRect } from '@/db/schema';
import { expandRangeToWholeWords, normalizeDomRects } from './annotationUtils';

export interface IndexedSpanRect {
  index: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  text: string;
}

export interface WordTokenRange {
  start: number;
  end: number;
}

export interface WordPixelBox extends WordTokenRange {
  left: number;
  right: number;
}

export interface TouchWordHit {
  spanIndex: number;
  textNode: Text;
  start: number;
  end: number;
}

export interface TouchTextSession {
  spanCount: number;
  resolveWordAtPoint: (clientX: number, clientY: number) => TouchWordHit | null;
  buildSelection: (
    anchor: TouchWordHit,
    current: TouchWordHit,
    layerRect: DOMRect,
  ) => { rects: NormalizedRect[]; text: string } | null;
}

/**
 * Finds the closest indexed text span to `(x, y)`.
 * Prefers direct hits (with a 3px cushion) and strongly favors horizontal proximity
 * over vertical jumps so finger wobble stays cleanly on the current text line.
 */
export function findClosestIndexedSpan(
  spans: readonly IndexedSpanRect[],
  x: number,
  y: number,
  maxDistX = 72,
  maxDistY = 38,
): IndexedSpanRect | null {
  if (spans.length === 0) return null;

  // First pass: direct hit inside span rect expanded by 3px
  let bestDirect: IndexedSpanRect | null = null;
  let bestDirectDy = Number.POSITIVE_INFINITY;
  let bestDirectDx = Number.POSITIVE_INFINITY;
  for (const span of spans) {
    if (
      x >= span.left - 3 &&
      x <= span.right + 3 &&
      y >= span.top - 3 &&
      y <= span.bottom + 3
    ) {
      const cy = (span.top + span.bottom) / 2;
      const cx = (span.left + span.right) / 2;
      const dy = Math.abs(y - cy);
      const dx = Math.abs(x - cx);
      if (dy < bestDirectDy - 0.5 || (Math.abs(dy - bestDirectDy) <= 0.5 && dx < bestDirectDx)) {
        bestDirect = span;
        bestDirectDy = dy;
        bestDirectDx = dx;
      }
    }
  }
  if (bestDirect) return bestDirect;

  // Second pass: nearest span within bounds, weighting vertical distance heavily
  let best: IndexedSpanRect | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const span of spans) {
    const dx = x < span.left ? span.left - x : x > span.right ? x - span.right : 0;
    const dy = y < span.top ? span.top - y : y > span.bottom ? y - span.bottom : 0;
    if (dx > maxDistX || dy > maxDistY) continue;
    const score = dx + dy * 3.5;
    if (score < bestScore) {
      bestScore = score;
      best = span;
    }
  }
  return best;
}

/** Extracts non-whitespace token character ranges inside a text string. */
export function extractWordTokenOffsets(text: string): WordTokenRange[] {
  const ranges: WordTokenRange[] = [];
  const re = /\S+/g;
  let match: RegExpExecArray | null = re.exec(text);
  while (match !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
    match = re.exec(text);
  }
  return ranges;
}

/** Picks the word box containing `clientX` (with 2px pad), else nearest horizontal center. */
export function pickNearestWordBox(
  boxes: readonly WordPixelBox[],
  clientX: number,
): WordPixelBox | null {
  if (boxes.length === 0) return null;
  let bestContain: WordPixelBox | null = null;
  let bestContainDist = Number.POSITIVE_INFINITY;
  let bestNearest: WordPixelBox | null = null;
  let bestNearestDist = Number.POSITIVE_INFINITY;

  for (const box of boxes) {
    const center = (box.left + box.right) / 2;
    const dist = Math.abs(clientX - center);
    if (clientX >= box.left - 2 && clientX <= box.right + 2 && dist < bestContainDist) {
      bestContain = box;
      bestContainDist = dist;
    }
    if (dist < bestNearestDist) {
      bestNearest = box;
      bestNearestDist = dist;
    }
  }
  return bestContain ?? bestNearest;
}

/**
 * Fallback normalized sweep bar for scanned/image-only PDFs without a text layer.
 * Requires at least 10px of horizontal drag before emitting a rect.
 */
export function buildFreeformSweepRect(
  startX: number,
  startY: number,
  currX: number,
  _currY: number,
  containerRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): NormalizedRect | null {
  if (containerRect.width <= 0 || containerRect.height <= 0) return null;
  if (Math.abs(currX - startX) < 10) return null;

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const rawLeft = (Math.min(startX, currX) - containerRect.left) / containerRect.width;
  const rawRight = (Math.max(startX, currX) - containerRect.left) / containerRect.width;
  const x = clamp01(rawLeft);
  const right = clamp01(rawRight);
  const width = right - x;
  if (width <= 0.001) return null;

  const barPxHeight = Math.max(14, containerRect.height * 0.024);
  const normHeight = Math.min(1, barPxHeight / containerRect.height);
  const centerY = (startY - containerRect.top) / containerRect.height;
  const y = clamp01(centerY - normHeight / 2);
  const height = Math.min(normHeight, 1 - y);
  if (height <= 0.001) return null;

  return { x, y, width, height };
}

interface InternalSpanEntry extends IndexedSpanRect {
  textNode: Text;
  wordBoxes: WordPixelBox[] | null;
}

/**
 * Builds an ephemeral, cached text-layer hit-testing session for one touch-sweep gesture.
 */
export function createTouchTextSession(textLayer: Element | null): TouchTextSession {
  const entries: InternalSpanEntry[] = [];

  if (textLayer) {
    const walker = document.createTreeWalker(textLayer, NodeFilter.SHOW_TEXT);
    const measureRange = document.createRange();
    let node = walker.nextNode();
    while (node) {
      const textNode = node as Text;
      const value = textNode.textContent ?? '';
      const parent = textNode.parentElement;
      if (
        value.trim().length > 0 &&
        parent &&
        !parent.closest('.endOfContent') &&
        !parent.closest('span[role="img"]')
      ) {
        try {
          measureRange.selectNodeContents(textNode);
          const rect = measureRange.getBoundingClientRect();
          if (rect.width > 0.5 && rect.height > 0.5) {
            entries.push({
              index: entries.length,
              left: rect.left,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
              text: value,
              textNode,
              wordBoxes: null,
            });
          }
        } catch {
          // Skip unmeasurable nodes
        }
      }
      node = walker.nextNode();
    }
  }

  const ensureWordBoxes = (entry: InternalSpanEntry): WordPixelBox[] => {
    if (entry.wordBoxes) return entry.wordBoxes;
    const tokens = extractWordTokenOffsets(entry.text);
    const boxes: WordPixelBox[] = [];
    const wordRange = document.createRange();
    for (const token of tokens) {
      try {
        wordRange.setStart(entry.textNode, token.start);
        wordRange.setEnd(entry.textNode, token.end);
        const rect = wordRange.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          boxes.push({
            start: token.start,
            end: token.end,
            left: rect.left,
            right: rect.right,
          });
        }
      } catch {
        // Skip invalid token range
      }
    }
    entry.wordBoxes = boxes;
    return boxes;
  };

  return {
    spanCount: entries.length,

    resolveWordAtPoint(clientX: number, clientY: number): TouchWordHit | null {
      const hitSpan = findClosestIndexedSpan(entries, clientX, clientY);
      if (!hitSpan) return null;
      const entry = entries[hitSpan.index];
      if (!entry) return null;
      const boxes = ensureWordBoxes(entry);
      const picked = pickNearestWordBox(boxes, clientX);
      if (picked) {
        return {
          spanIndex: entry.index,
          textNode: entry.textNode,
          start: picked.start,
          end: picked.end,
        };
      }
      return {
        spanIndex: entry.index,
        textNode: entry.textNode,
        start: 0,
        end: entry.text.length,
      };
    },

    buildSelection(
      anchor: TouchWordHit,
      current: TouchWordHit,
      layerRect: DOMRect,
    ): { rects: NormalizedRect[]; text: string } | null {
      const anchorFirst =
        anchor.spanIndex < current.spanIndex ||
        (anchor.spanIndex === current.spanIndex && anchor.start <= current.start);
      const first = anchorFirst ? anchor : current;
      const second = anchorFirst ? current : anchor;

      try {
        const range = document.createRange();
        range.setStart(first.textNode, first.start);
        range.setEnd(second.textNode, second.end);
        const snapped = expandRangeToWholeWords(range, textLayer);
        const text = snapped.toString().replace(/\s+/g, ' ').trim();
        const rects = normalizeDomRects(snapped.getClientRects(), layerRect);
        if (rects.length === 0) return null;
        return { rects, text };
      } catch {
        return null;
      }
    },
  };
}
