import { getStroke, type Vec2 } from 'perfect-freehand';
import type { NormalizedPoint, NormalizedRect } from '@/db/schema';

export type ReaderTool = 'read' | 'note' | 'highlight' | 'markup' | 'pen' | 'eraser';
export type MarkupSubtool = 'strike' | 'underline' | 'circle';
export type HighlighterGroup = 'standard' | 'pastel' | 'vibrant';

export interface HighlighterSwatch {
  id: string;
  label: string;
  color: string;
  group: HighlighterGroup;
}

export const FOUNTAIN_INKS = [
  { id: 'classic-blue', label: 'Classic Ballpoint Blue', color: '#284283' },
  { id: 'bic-blue', label: 'BIC Pen Blue', color: '#5980D4' },
  { id: 'bic-violet-blue', label: 'BIC Violet-Blue', color: '#5703EF' },
  { id: 'bic-red', label: 'BIC Red', color: '#C8102E' },
  { id: 'bic-green', label: 'BIC Green', color: '#007A33' },
  { id: 'charcoal-black', label: 'Charcoal Black', color: '#1D1D1B' },
  { id: 'deep-black', label: 'Deep Ink Black', color: '#0A0A0A' },
] as const;

export const HIGHLIGHTER_TINTS: readonly HighlighterSwatch[] = [
  // Standard
  { id: 'bright-yellow', label: 'Bright Yellow', color: '#FFED29', group: 'standard' },
  { id: 'orange', label: 'Orange', color: '#FFAD2A', group: 'standard' },
  { id: 'green', label: 'Green', color: '#1BFC06', group: 'standard' },
  { id: 'blue', label: 'Blue', color: '#3CBEFC', group: 'standard' },
  { id: 'pink', label: 'Pink', color: '#FB83B3', group: 'standard' },
  // Pastel
  { id: 'pastel-lavender', label: 'Pastel Lavender', color: '#D8B4FE', group: 'pastel' },
  { id: 'pastel-mint', label: 'Pastel Mint', color: '#A7F3D0', group: 'pastel' },
  { id: 'pastel-peach', label: 'Pastel Peach', color: '#FED7AA', group: 'pastel' },
  { id: 'pastel-lemon', label: 'Pastel Lemon', color: '#FEF08A', group: 'pastel' },
  { id: 'pastel-sky', label: 'Pastel Sky', color: '#BAE6FD', group: 'pastel' },
  { id: 'pastel-rose', label: 'Pastel Rose', color: '#FBCFE8', group: 'pastel' },
  // Vibrant
  { id: 'electric-purple', label: 'Electric Purple', color: '#C084FC', group: 'vibrant' },
  { id: 'bright-cyan', label: 'Bright Cyan / Aqua', color: '#22D3EE', group: 'vibrant' },
  { id: 'coral-salmon', label: 'Coral / Salmon', color: '#FF7F7F', group: 'vibrant' },
  { id: 'warm-gold', label: 'Warm Gold / Amber', color: '#FBBF24', group: 'vibrant' },
  { id: 'cool-gray', label: 'Cool Gray', color: '#E5E7EB', group: 'vibrant' },
];

/**
 * Returns optimal SVG fill opacity for realistic marker blending:
 * - Under `mix-blend-mode: multiply` (light / sepia / original paper), dark text stays razor-sharp
 *   and pure black while the marker color glows cleanly behind it.
 * - Under `mix-blend-mode: screen` (inverted smart dark paper), a softer opacity keeps light ink legible.
 */
export function getHighlightOpacity(color: string, isInvertedDarkPaper: boolean): number {
  if (isInvertedDarkPaper) return 0.42;
  const match = HIGHLIGHTER_TINTS.find((s) => s.color.toLowerCase() === color.toLowerCase());
  if (match?.group === 'pastel') return 0.92;
  if (match?.group === 'vibrant') return 0.82;
  return 0.80;
}

/** Deterministic pseudo-random float in [-1, 1] from a string seed. */
function seededJitter(seed: string, offset = 0): number {
  let hash = 2166136261 ^ offset;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) / 4294967295) * 2 - 1;
}

/** Deterministic subtle tilt for Caveat Brush handwritten notes (-1.2deg to +1.2deg). */
export function deterministicNoteTilt(id: string): number {
  return Number((seededJitter(id, 7) * 1.2).toFixed(2));
}

/** Converts a `perfect-freehand` polygon outline into a smooth SVG path. */
export function getSvgPathFromStroke(stroke: Vec2[]): string {
  if (stroke.length === 0) return '';
  if (stroke.length === 1) {
    const [x, y] = stroke[0];
    return `M ${x.toFixed(1)} ${y.toFixed(1)} Z`;
  }
  const d: string[] = [];
  for (let i = 0; i < stroke.length; i += 1) {
    const [x0, y0] = stroke[i];
    const [x1, y1] = stroke[(i + 1) % stroke.length];
    if (i === 0) {
      d.push(`M ${x0.toFixed(1)} ${y0.toFixed(1)} Q`);
    }
    d.push(`${x0.toFixed(1)} ${y0.toFixed(1)} ${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`);
  }
  d.push('Z');
  return d.join(' ');
}

export function buildInkSvgPath(
  points: NormalizedPoint[],
  strokeWidth: number,
  width: number,
  height: number,
): string {
  if (points.length === 0 || width <= 0 || height <= 0) return '';
  const scaled = points.map((pt) => [pt.x * width, pt.y * height, pt.pressure ?? 0.5]);
  const outline = getStroke(scaled, {
    size: strokeWidth,
    thinning: 0.45,
    smoothing: 0.65,
    streamline: 0.5,
    simulatePressure: points.every((pt) => pt.pressure === undefined),
  });
  return getSvgPathFromStroke(outline);
}

/** Organic hand-painted marker rectangle in 0..1000 SVG viewBox coordinates. */
export function buildHandHighlightPath(rect: NormalizedRect, seed: string): string {
  const x = rect.x * 1000;
  const y = rect.y * 1000;
  const w = rect.width * 1000;
  const h = rect.height * 1000;
  const padX = 2.5;
  const padY = 1;
  const j1 = seededJitter(seed, 1) * 1.8;
  const j2 = seededJitter(seed, 2) * 1.8;
  const j3 = seededJitter(seed, 3) * 1.8;
  const j4 = seededJitter(seed, 4) * 1.8;

  return `M ${(x - padX + j1).toFixed(1)} ${(y - padY + j2).toFixed(1)}
    Q ${(x + w * 0.5).toFixed(1)} ${(y - padY - j3).toFixed(1)}, ${(x + w + padX + j2).toFixed(1)} ${(y - padY + j4).toFixed(1)}
    L ${(x + w + padX - j1).toFixed(1)} ${(y + h + padY + j3).toFixed(1)}
    Q ${(x + w * 0.5).toFixed(1)} ${(y + h + padY + j2).toFixed(1)}, ${(x - padX - j4).toFixed(1)} ${(y + h + padY - j1).toFixed(1)} Z`;
}

/** Hand-drawn wavy strikethrough in 0..1000 SVG viewBox coordinates. */
export function buildHandStrikePath(rect: NormalizedRect, seed: string): string {
  const x1 = rect.x * 1000 - 2;
  const x2 = (rect.x + rect.width) * 1000 + 2;
  const midY = (rect.y + rect.height * 0.52) * 1000;
  const w = Math.max(8, x2 - x1);
  const j1 = seededJitter(seed, 11) * 2.4;
  const j2 = seededJitter(seed, 12) * 2.4;
  const j3 = seededJitter(seed, 13) * 1.8;
  return `M ${x1.toFixed(1)} ${(midY + j1).toFixed(1)} C ${(x1 + w * 0.33).toFixed(1)} ${(midY - 2.6 + j2).toFixed(1)}, ${(x1 + w * 0.66).toFixed(1)} ${(midY + 2.6 + j3).toFixed(1)}, ${x2.toFixed(1)} ${(midY - j1 * 0.5).toFixed(1)}`;
}

/** Hand-drawn wavy underline in 0..1000 SVG viewBox coordinates. */
export function buildHandUnderlinePath(rect: NormalizedRect, seed: string): string {
  const x1 = rect.x * 1000 - 1;
  const x2 = (rect.x + rect.width) * 1000 + 1;
  const baseY = (rect.y + rect.height) * 1000 + 2.2;
  const w = Math.max(8, x2 - x1);
  const j1 = seededJitter(seed, 21) * 1.8;
  const j2 = seededJitter(seed, 22) * 1.8;
  return `M ${x1.toFixed(1)} ${(baseY + j1 * 0.5).toFixed(1)} Q ${(x1 + w * 0.25).toFixed(1)} ${(baseY + 2 + j2).toFixed(1)}, ${(x1 + w * 0.5).toFixed(1)} ${(baseY - j1 * 0.6).toFixed(1)} T ${x2.toFixed(1)} ${(baseY + j2 * 0.4).toFixed(1)}`;
}

/** Hand-drawn open-loop oval around text in 0..1000 SVG viewBox coordinates. */
export function buildHandCirclePath(rect: NormalizedRect, seed: string): string {
  const cx = (rect.x + rect.width / 2) * 1000;
  const cy = (rect.y + rect.height / 2) * 1000;
  const rx = rect.width * 500 + 3.5;
  const ry = rect.height * 500 + 1.8;
  const j1 = seededJitter(seed, 31) * 1.3;
  const j2 = seededJitter(seed, 32) * 1.3;
  return `M ${(cx - rx * 0.72).toFixed(1)} ${(cy - ry * 0.68 + j1).toFixed(1)}
    C ${(cx - rx * 0.1).toFixed(1)} ${(cy - ry * 1.06).toFixed(1)}, ${(cx + rx * 0.95).toFixed(1)} ${(cy - ry * 0.92 + j2).toFixed(1)}, ${(cx + rx * 1.02).toFixed(1)} ${(cy + ry * 0.04).toFixed(1)}
    C ${(cx + rx * 1.04).toFixed(1)} ${(cy + ry * 0.94).toFixed(1)}, ${(cx + rx * 0.15).toFixed(1)} ${(cy + ry * 1.04 - j1).toFixed(1)}, ${(cx - rx * 0.76).toFixed(1)} ${(cy + ry * 0.72).toFixed(1)}
    C ${(cx - rx * 1.06).toFixed(1)} ${(cy + ry * 0.35).toFixed(1)}, ${(cx - rx * 1.01).toFixed(1)} ${(cy - ry * 0.76).toFixed(1)}, ${(cx - rx * 0.56).toFixed(1)} ${(cy - ry * 0.82).toFixed(1)}`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function normalizeDomRects(
  clientRects: ArrayLike<Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>>,
  containerRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): NormalizedRect[] {
  if (containerRect.width <= 0 || containerRect.height <= 0) return [];
  const out: NormalizedRect[] = [];
  for (let i = 0; i < clientRects.length; i += 1) {
    const r = clientRects[i];
    if (r.width < 1 || r.height < 1) continue;
    out.push({
      x: clamp01((r.left - containerRect.left) / containerRect.width),
      y: clamp01((r.top - containerRect.top) / containerRect.height),
      width: clamp01(r.width / containerRect.width),
      height: clamp01(r.height / containerRect.height),
    });
  }
  return mergeNearbyLineRects(out);
}

/** Merges fragmented span rects on the same text line into clean continuous boxes. */
export function mergeNearbyLineRects(rects: NormalizedRect[]): NormalizedRect[] {
  if (rects.length <= 1) return rects;
  const sorted = [...rects].sort((a, b) => (Math.abs(a.y - b.y) < 0.012 ? a.x - b.x : a.y - b.y));
  const merged: NormalizedRect[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i += 1) {
    const curr = sorted[i];
    const prev = merged[merged.length - 1];
    const sameLine = Math.abs(curr.y - prev.y) < Math.max(prev.height, curr.height) * 0.55;
    const closeX = curr.x <= prev.x + prev.width + 0.025;
    if (sameLine && closeX) {
      const minX = Math.min(prev.x, curr.x);
      const minY = Math.min(prev.y, curr.y);
      const maxX = Math.max(prev.x + prev.width, curr.x + curr.width);
      const maxY = Math.max(prev.y + prev.height, curr.y + curr.height);
      prev.x = minX;
      prev.y = minY;
      prev.width = maxX - minX;
      prev.height = maxY - minY;
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}
