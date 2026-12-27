import type { NormalizedRect } from '@/db/schema';
import { normalizeDomRects } from './annotationUtils';

export interface RawSpanBox {
  index: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  text: string;
}

export interface VisualWordBox {
  lineIndex: number;
  wordIndex: number;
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

export interface TouchTextSession {
  spanCount: number;
  resolveWordAtPoint: (
    clientX: number,
    clientY: number,
    tightOnly?: boolean,
  ) => VisualWordBox | null;
  buildSelection: (
    anchor: VisualWordBox,
    current: VisualWordBox,
    liveLayerRect: DOMRect,
  ) => { rects: NormalizedRect[]; text: string } | null;
}

/**
 * Groups measured text spans into visual reading-order lines.
 * Spans belong to the same line only when they share >= 45% vertical overlap
 * AND sit within `maxColumnGapPx` horizontally (keeping multi-column layouts separate).
 */
export function groupSpansIntoVisualLines(
  spans: readonly RawSpanBox[],
  maxColumnGapPx = 48,
): RawSpanBox[][] {
  if (spans.length === 0) return [];

  const sorted = [...spans].sort((a, b) =>
    Math.abs(a.top - b.top) > 1 ? a.top - b.top : a.left - b.left,
  );

  interface LineCluster {
    spans: RawSpanBox[];
    top: number;
    bottom: number;
    left: number;
    right: number;
  }

  const clusters: LineCluster[] = [];

  for (const span of sorted) {
    const spanH = Math.max(1, span.bottom - span.top);
    let bestCluster: LineCluster | null = null;
    let bestGap = Number.POSITIVE_INFINITY;

    for (const cluster of clusters) {
      const clusterH = Math.max(1, cluster.bottom - cluster.top);
      const overlap = Math.min(span.bottom, cluster.bottom) - Math.max(span.top, cluster.top);
      const minH = Math.min(spanH, clusterH);
      if (overlap < minH * 0.45) continue;

      const gap =
        span.left > cluster.right
          ? span.left - cluster.right
          : cluster.left > span.right
            ? cluster.left - span.right
            : 0;
      if (gap > maxColumnGapPx) continue;

      if (gap < bestGap) {
        bestGap = gap;
        bestCluster = cluster;
      }
    }

    if (bestCluster) {
      bestCluster.spans.push(span);
      bestCluster.top = Math.min(bestCluster.top, span.top);
      bestCluster.bottom = Math.max(bestCluster.bottom, span.bottom);
      bestCluster.left = Math.min(bestCluster.left, span.left);
      bestCluster.right = Math.max(bestCluster.right, span.right);
    } else {
      clusters.push({
        spans: [span],
        top: span.top,
        bottom: span.bottom,
        left: span.left,
        right: span.right,
      });
    }
  }

  clusters.sort((a, b) =>
    Math.abs(a.top - b.top) > 2 ? a.top - b.top : a.left - b.left,
  );

  return clusters.map((cluster) => cluster.spans.sort((a, b) => a.left - b.left));
}

/**
 * Merges adjacent non-whitespace word tokens on the same visual line when separated by
 * at most `maxJoinGapPx` so kerning-split PDF spans (e.g. "Java" + "Script") act as one word.
 */
export function mergeSplitLineWords(
  tokens: readonly Omit<VisualWordBox, 'lineIndex' | 'wordIndex'>[],
  lineIndex: number,
  maxJoinGapPx = 2.5,
): VisualWordBox[] {
  if (tokens.length === 0) return [];
  const sorted = [...tokens].sort((a, b) => a.left - b.left);
  const merged: VisualWordBox[] = [];

  for (const tok of sorted) {
    const prev = merged[merged.length - 1];
    if (prev) {
      const gap = tok.left - prev.right;
      const verticalOverlap =
        Math.min(tok.bottom, prev.bottom) - Math.max(tok.top, prev.top);
      const minH = Math.max(1, Math.min(tok.bottom - tok.top, prev.bottom - prev.top));
      if (gap <= maxJoinGapPx && verticalOverlap >= minH * 0.2) {
        prev.left = Math.min(prev.left, tok.left);
        prev.top = Math.min(prev.top, tok.top);
        prev.right = Math.max(prev.right, tok.right);
        prev.bottom = Math.max(prev.bottom, tok.bottom);
        prev.text = `${prev.text}${tok.text}`;
        continue;
      }
    }
    merged.push({
      lineIndex,
      wordIndex: merged.length,
      left: tok.left,
      top: tok.top,
      right: tok.right,
      bottom: tok.bottom,
      text: tok.text,
    });
  }

  return merged;
}

/**
 * Finds the closest visual word to `(x, y)` within tight tolerances.
 * Prefers direct hits (3px cushion) and heavily penalizes vertical jumps.
 */
export function findClosestVisualWord(
  lines: readonly (readonly VisualWordBox[])[],
  x: number,
  y: number,
  maxDistX = 20,
  maxDistY = 14,
): VisualWordBox | null {
  let bestDirect: VisualWordBox | null = null;
  let bestDirectDy = Number.POSITIVE_INFINITY;
  let bestDirectDx = Number.POSITIVE_INFINITY;

  for (const line of lines) {
    for (const word of line) {
      if (
        x >= word.left - 3 &&
        x <= word.right + 3 &&
        y >= word.top - 3 &&
        y <= word.bottom + 3
      ) {
        const cy = (word.top + word.bottom) / 2;
        const cx = (word.left + word.right) / 2;
        const dy = Math.abs(y - cy);
        const dx = Math.abs(x - cx);
        if (dy < bestDirectDy - 0.5 || (Math.abs(dy - bestDirectDy) <= 0.5 && dx < bestDirectDx)) {
          bestDirect = word;
          bestDirectDy = dy;
          bestDirectDx = dx;
        }
      }
    }
  }
  if (bestDirect) return bestDirect;

  let best: VisualWordBox | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const line of lines) {
    for (const word of line) {
      const dx = x < word.left ? word.left - x : x > word.right ? x - word.right : 0;
      const dy = y < word.top ? word.top - y : y > word.bottom ? y - word.bottom : 0;
      if (dx > maxDistX || dy > maxDistY) continue;
      const score = dx + dy * 4;
      if (score < bestScore) {
        bestScore = score;
        best = word;
      }
    }
  }
  return best;
}

/**
 * Returns every word strictly in visual reading order between `anchor` and `current` (inclusive).
 */
export function collectVisualWordRange(
  lines: readonly (readonly VisualWordBox[])[],
  anchor: VisualWordBox,
  current: VisualWordBox,
): VisualWordBox[] {
  const anchorFirst =
    anchor.lineIndex < current.lineIndex ||
    (anchor.lineIndex === current.lineIndex && anchor.wordIndex <= current.wordIndex);
  const first = anchorFirst ? anchor : current;
  const second = anchorFirst ? current : anchor;

  const out: VisualWordBox[] = [];
  for (let li = first.lineIndex; li <= second.lineIndex; li += 1) {
    const line = lines[li];
    if (!line || line.length === 0) continue;
    const startW = li === first.lineIndex ? first.wordIndex : 0;
    const endW = li === second.lineIndex ? second.wordIndex : line.length - 1;
    for (let wi = Math.max(0, startW); wi <= Math.min(line.length - 1, endW); wi += 1) {
      out.push(line[wi]);
    }
  }
  return out;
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

interface InternalLineEntry {
  spans: RawSpanBox[];
  top: number;
  bottom: number;
  words: VisualWordBox[] | null;
}

/**
 * Builds an ephemeral visual-line-ordered text hit-testing session for one touch-sweep gesture.
 * Measures span bounds once at pointerdown and lazily caches per-line word boxes on demand.
 */
export function createTouchTextSession(
  textLayer: Element | null,
  layerRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): TouchTextSession {
  const spanNodes: Text[] = [];
  const rawSpans: RawSpanBox[] = [];

  if (textLayer && layerRect.width > 0 && layerRect.height > 0) {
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
          if (
            rect.width >= 1 &&
            rect.height >= 2 &&
            rect.height <= layerRect.height * 0.25
          ) {
            rawSpans.push({
              index: spanNodes.length,
              left: rect.left,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
              text: value,
            });
            spanNodes.push(textNode);
          }
        } catch {
          // Skip unmeasurable nodes
        }
      }
      node = walker.nextNode();
    }
  }

  const grouped = groupSpansIntoVisualLines(rawSpans);
  const lines: InternalLineEntry[] = grouped.map((spans) => ({
    spans,
    top: spans.reduce((min, s) => Math.min(min, s.top), Number.POSITIVE_INFINITY),
    bottom: spans.reduce((max, s) => Math.max(max, s.bottom), Number.NEGATIVE_INFINITY),
    words: null,
  }));

  const wordRange = typeof document !== 'undefined' ? document.createRange() : null;

  const ensureLineWords = (lineIndex: number): VisualWordBox[] => {
    const entry = lines[lineIndex];
    if (!entry) return [];
    if (entry.words) return entry.words;

    const rawTokens: Array<Omit<VisualWordBox, 'lineIndex' | 'wordIndex'>> = [];
    if (wordRange) {
      for (const span of entry.spans) {
        const textNode = spanNodes[span.index];
        if (!textNode) continue;
        const offsets = extractWordTokenOffsets(span.text);
        for (const offset of offsets) {
          try {
            wordRange.setStart(textNode, offset.start);
            wordRange.setEnd(textNode, offset.end);
            const rect = wordRange.getBoundingClientRect();
            if (rect.width >= 0.5 && rect.height >= 1) {
              rawTokens.push({
                left: rect.left,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
                text: span.text.slice(offset.start, offset.end),
              });
            }
          } catch {
            // Skip invalid range
          }
        }
      }
    }

    entry.words = mergeSplitLineWords(rawTokens, lineIndex);
    return entry.words;
  };

  return {
    spanCount: rawSpans.length,

    resolveWordAtPoint(
      clientX: number,
      clientY: number,
      tightOnly = false,
    ): VisualWordBox | null {
      const candidateLines: VisualWordBox[][] = [];
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (clientY >= line.top - 24 && clientY <= line.bottom + 24) {
          candidateLines.push(ensureLineWords(i));
        }
      }
      if (candidateLines.length === 0) return null;
      return findClosestVisualWord(
        candidateLines,
        clientX,
        clientY,
        tightOnly ? 8 : 20,
        tightOnly ? 6 : 14,
      );
    },

    buildSelection(
      anchor: VisualWordBox,
      current: VisualWordBox,
      liveLayerRect: DOMRect,
    ): { rects: NormalizedRect[]; text: string } | null {
      const minLine = Math.max(0, Math.min(anchor.lineIndex, current.lineIndex));
      const maxLine = Math.min(lines.length - 1, Math.max(anchor.lineIndex, current.lineIndex));
      for (let li = minLine; li <= maxLine; li += 1) {
        ensureLineWords(li);
      }
      const lineArrays = lines.map((entry) => entry.words ?? []);
      const words = collectVisualWordRange(lineArrays, anchor, current);
      if (words.length === 0) return null;

      const domRects = words.map((w) => ({
        left: w.left,
        top: w.top,
        width: w.right - w.left,
        height: w.bottom - w.top,
      }));
      const rects = normalizeDomRects(domRects, liveLayerRect);
      if (rects.length === 0) return null;
      const text = words
        .map((w) => w.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { rects, text };
    },
  };
}
