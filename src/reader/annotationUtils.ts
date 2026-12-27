import { getStroke, type Vec2 } from 'perfect-freehand';
import type { AnnotationRecord, NormalizedPoint, NormalizedRect, NoteFontId, NoteSize } from '@/db/schema';

export type ReaderTool = 'read' | 'note' | 'highlight' | 'markup' | 'pen' | 'eraser';
export type MarkupSubtool = 'strike' | 'underline' | 'circle';
export type HighlighterGroup = 'standard' | 'pastel' | 'vibrant';
export type EraserSize = 'S' | 'M' | 'L';

export const ERASER_SIZES: readonly { id: EraserSize; label: string; radius: number }[] = [
  { id: 'S', label: 'Small', radius: 12 },
  { id: 'M', label: 'Medium', radius: 20 },
  { id: 'L', label: 'Large', radius: 32 },
];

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

export const REFERENCE_PAGE_WIDTH = 600;

export const NOTE_SIZES: readonly { id: NoteSize; label: string; basePx: number }[] = [
  { id: '2XS', label: 'Extra extra small (between lines)', basePx: 9 },
  { id: 'XS', label: 'Extra small', basePx: 12 },
  { id: 'S', label: 'Small', basePx: 15 },
  { id: 'M', label: 'Medium', basePx: 19 },
  { id: 'L', label: 'Large', basePx: 24 },
  { id: 'XL', label: 'Extra large', basePx: 30 },
];

export const NOTE_SIZE_BASE_PX: Record<NoteSize, number> = {
  '2XS': 9,
  XS: 12,
  S: 15,
  M: 19,
  L: 24,
  XL: 30,
};

const NOTE_SIZE_STORAGE_KEY = 'bookley.noteSize';

/** Reads the user's last selected note size from localStorage, defaulting to `'M'`. */
export function getPreferredNoteSize(): NoteSize {
  try {
    const saved = window.localStorage.getItem(NOTE_SIZE_STORAGE_KEY);
    if (saved && saved in NOTE_SIZE_BASE_PX) {
      return saved as NoteSize;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'M';
}

/** Saves the user's selected note size as the default for future notes. */
export function setPreferredNoteSize(size: NoteSize): void {
  try {
    window.localStorage.setItem(NOTE_SIZE_STORAGE_KEY, size);
  } catch {
    // Ignore storage access errors
  }
}

export interface NoteFontOption {
  id: NoteFontId;
  label: string;
  description: string;
  fontFamily: string;
  sizeScale: number;
}

export const NOTE_FONTS: readonly NoteFontOption[] = [
  { id: 'brush', label: 'Brush', description: 'Caveat Brush — expressive felt-tip', fontFamily: "'Caveat Brush', cursive", sizeScale: 1 },
  { id: 'ballpoint', label: 'Pen', description: 'Kalam — quick slanted ballpoint', fontFamily: "'Kalam', cursive", sizeScale: 1 },
  { id: 'neat', label: 'Neat', description: 'Patrick Hand — tidy upright print', fontFamily: "'Patrick Hand', cursive", sizeScale: 0.96 },
  { id: 'margin', label: 'Margin', description: 'Mynerve — authentic margin commentary', fontFamily: "'Mynerve', cursive", sizeScale: 1 },
  { id: 'cursive', label: 'Cursive', description: 'Marck Script — flowing everyday cursive', fontFamily: "'Marck Script', cursive", sizeScale: 1.1 },
  { id: 'scrawl', label: 'Scrawl', description: 'Reenie Beanie — hurried notebook scrawl', fontFamily: "'Reenie Beanie', cursive", sizeScale: 1.24 },
];

const NOTE_FONT_STORAGE_KEY = 'bookley.noteFont';

/** Returns the metadata option for a note handwriting style, defaulting to `'brush'`. */
export function getNoteFontOption(font?: NoteFontId): NoteFontOption {
  if (!font) return NOTE_FONTS[0];
  return NOTE_FONTS.find((option) => option.id === font) ?? NOTE_FONTS[0];
}

/** Returns the CSS font-family stack for a note handwriting style. */
export function getNoteFontFamily(font?: NoteFontId): string {
  return getNoteFontOption(font).fontFamily;
}

/** Reads the user's last selected note handwriting style from localStorage, defaulting to `'brush'`. */
export function getPreferredNoteFont(): NoteFontId {
  try {
    const saved = window.localStorage.getItem(NOTE_FONT_STORAGE_KEY);
    if (saved && NOTE_FONTS.some((option) => option.id === saved)) {
      return saved as NoteFontId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'brush';
}

/** Saves the user's selected note handwriting style as the default for future notes. */
export function setPreferredNoteFont(font: NoteFontId): void {
  try {
    window.localStorage.setItem(NOTE_FONT_STORAGE_KEY, font);
  } catch {
    // Ignore storage access errors
  }
}

/** Scales handwritten note font size proportionally to the rendered page width. */
export function computeScaledNoteFontPx(size: NoteSize, pageWidth: number, font?: NoteFontId): number {
  const base = (NOTE_SIZE_BASE_PX[size] ?? NOTE_SIZE_BASE_PX.M) * getNoteFontOption(font).sizeScale;
  if (pageWidth <= 0) return Number(base.toFixed(2));
  return Math.max(5, Number((base * (pageWidth / REFERENCE_PAGE_WIDTH)).toFixed(2)));
}

export const MIN_NOTE_WIDTH = 0.06;
export const MAX_NOTE_WIDTH = 0.94;

/**
 * Computes the next normalized `{ x, width }` box when dragging a note's left or right edge.
 * Keeps the opposite edge pinned and clamps strictly within the page bounds.
 */
export function computeResizedNoteBox(
  edge: 'left' | 'right',
  origX: number,
  origWidth: number,
  deltaNormX: number,
): { x: number; width: number } {
  if (edge === 'right') {
    const maxW = Math.min(MAX_NOTE_WIDTH, Math.max(MIN_NOTE_WIDTH, 0.98 - origX));
    const width = Math.max(MIN_NOTE_WIDTH, Math.min(maxW, origWidth + deltaNormX));
    return {
      x: Number(origX.toFixed(4)),
      width: Number(width.toFixed(4)),
    };
  }

  const rightEdge = Math.min(0.98, origX + origWidth);
  const maxX = Math.max(0.01, rightEdge - MIN_NOTE_WIDTH);
  const x = Math.max(0.01, Math.min(maxX, origX + deltaNormX));
  const width = Math.min(MAX_NOTE_WIDTH, Math.max(MIN_NOTE_WIDTH, rightEdge - x));
  return {
    x: Number(x.toFixed(4)),
    width: Number(width.toFixed(4)),
  };
}

/** Scales freehand pen stroke width proportionally to the rendered page width. */
export function computeScaledInkWidth(baseStrokeWidth: number, pageWidth: number): number {
  if (pageWidth <= 0) return baseStrokeWidth;
  return Math.max(1.2, Number((baseStrokeWidth * (pageWidth / REFERENCE_PAGE_WIDTH)).toFixed(2)));
}

/** Organic hand-painted marker rectangle in isotropic 0..1000 x 0..vbHeight SVG coordinates. */
export function buildHandHighlightPath(
  rect: NormalizedRect,
  seed: string,
  vbHeight = 1000,
): string {
  const x = rect.x * 1000;
  const y = rect.y * vbHeight;
  const w = rect.width * 1000;
  const h = rect.height * vbHeight;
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

/** Hand-drawn wavy strikethrough in isotropic 0..1000 x 0..vbHeight SVG coordinates. */
export function buildHandStrikePath(
  rect: NormalizedRect,
  seed: string,
  vbHeight = 1000,
): string {
  const x1 = rect.x * 1000 - 2;
  const x2 = (rect.x + rect.width) * 1000 + 2;
  const midY = (rect.y + rect.height * 0.52) * vbHeight;
  const w = Math.max(8, x2 - x1);
  const j1 = seededJitter(seed, 11) * 2.4;
  const j2 = seededJitter(seed, 12) * 2.4;
  const j3 = seededJitter(seed, 13) * 1.8;
  return `M ${x1.toFixed(1)} ${(midY + j1).toFixed(1)} C ${(x1 + w * 0.33).toFixed(1)} ${(midY - 2.6 + j2).toFixed(1)}, ${(x1 + w * 0.66).toFixed(1)} ${(midY + 2.6 + j3).toFixed(1)}, ${x2.toFixed(1)} ${(midY - j1 * 0.5).toFixed(1)}`;
}

/** Hand-drawn wavy underline in isotropic 0..1000 x 0..vbHeight SVG coordinates. */
export function buildHandUnderlinePath(
  rect: NormalizedRect,
  seed: string,
  vbHeight = 1000,
): string {
  const x1 = rect.x * 1000 - 1;
  const x2 = (rect.x + rect.width) * 1000 + 1;
  const baseY = (rect.y + rect.height) * vbHeight + 2.2;
  const w = Math.max(8, x2 - x1);
  const j1 = seededJitter(seed, 21) * 1.8;
  const j2 = seededJitter(seed, 22) * 1.8;
  return `M ${x1.toFixed(1)} ${(baseY + j1 * 0.5).toFixed(1)} Q ${(x1 + w * 0.25).toFixed(1)} ${(baseY + 2 + j2).toFixed(1)}, ${(x1 + w * 0.5).toFixed(1)} ${(baseY - j1 * 0.6).toFixed(1)} T ${x2.toFixed(1)} ${(baseY + j2 * 0.4).toFixed(1)}`;
}

/** Hand-drawn open-loop oval around text in isotropic 0..1000 x 0..vbHeight SVG coordinates. */
export function buildHandCirclePath(
  rect: NormalizedRect,
  seed: string,
  vbHeight = 1000,
): string {
  const cx = (rect.x + rect.width / 2) * 1000;
  const cy = (rect.y + rect.height / 2) * vbHeight;
  const rx = rect.width * 500 + 3.5;
  const ry = rect.height * (vbHeight / 2) + 2.2;
  const j1 = seededJitter(seed, 31) * 1.3;
  const j2 = seededJitter(seed, 32) * 1.3;
  return `M ${(cx - rx * 0.72).toFixed(1)} ${(cy - ry * 0.68 + j1).toFixed(1)}
    C ${(cx - rx * 0.1).toFixed(1)} ${(cy - ry * 1.06).toFixed(1)}, ${(cx + rx * 0.95).toFixed(1)} ${(cy - ry * 0.92 + j2).toFixed(1)}, ${(cx + rx * 1.02).toFixed(1)} ${(cy + ry * 0.04).toFixed(1)}
    C ${(cx + rx * 1.04).toFixed(1)} ${(cy + ry * 0.94).toFixed(1)}, ${(cx + rx * 0.15).toFixed(1)} ${(cy + ry * 1.04 - j1).toFixed(1)}, ${(cx - rx * 0.76).toFixed(1)} ${(cy + ry * 0.72).toFixed(1)}
    C ${(cx - rx * 1.06).toFixed(1)} ${(cy + ry * 0.35).toFixed(1)}, ${(cx - rx * 1.01).toFixed(1)} ${(cy - ry * 0.76).toFixed(1)}, ${(cx - rx * 0.56).toFixed(1)} ${(cy - ry * 0.82).toFixed(1)}`;
}

/** Computes the tight union bounding rect covering all provided normalized rects. */
export function getUnionNormalizedRect(rects: NormalizedRect[]): NormalizedRect | null {
  if (rects.length === 0) return null;
  let minX = rects[0].x;
  let minY = rects[0].y;
  let maxX = rects[0].x + rects[0].width;
  let maxY = rects[0].y + rects[0].height;
  for (let i = 1; i < rects.length; i += 1) {
    const r = rects[i];
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }
  return { x: minX, y: minY, width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) };
}

/**
 * Builds a delicate hand-drawn curved ink arrow from an underlined word to its linked note
 * in isotropic 0..1000 x 0..vbHeight SVG coordinates. Returns `null` when overlapping/too close.
 */
export function buildHandArrowPath(
  anchorRect: NormalizedRect,
  noteTarget: { x: number; y: number; width?: number; height?: number },
  seed: string,
  vbHeight = 1000,
): string | null {
  const ax1 = anchorRect.x * 1000;
  const ax2 = (anchorRect.x + anchorRect.width) * 1000;
  const acx = (ax1 + ax2) / 2;
  const ay1 = anchorRect.y * vbHeight;
  const ay2 = (anchorRect.y + anchorRect.height) * vbHeight;
  const acy = (ay1 + ay2) / 2;

  const nx1 = noteTarget.x * 1000;
  const ny1 = noteTarget.y * vbHeight;
  const nw = (noteTarget.width ?? 0.24) * 1000;
  const nh = noteTarget.height !== undefined ? noteTarget.height * vbHeight : 28;
  const nx2 = nx1 + nw;
  const ny2 = ny1 + nh;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

  const WORD_PAD = 4;
  const NOTE_PAD = 7;

  let sx: number;
  let sy: number;
  let ex: number;
  let ey: number;

  if (ny2 + NOTE_PAD + 4 <= ay1) {
    // Note strictly above the underlined word
    sx = acx;
    sy = ay1 - WORD_PAD;
    ex = clamp(acx, nx1 + 10, Math.max(nx1 + 10, nx2 - 10));
    ey = ny2 + NOTE_PAD;
  } else if (ny1 - NOTE_PAD - 4 >= ay2) {
    // Note strictly below the underlined word
    sx = acx;
    sy = ay2 + WORD_PAD + 1;
    ex = clamp(acx, nx1 + 10, Math.max(nx1 + 10, nx2 - 10));
    ey = ny1 - NOTE_PAD;
  } else if (nx1 - NOTE_PAD - 4 >= ax2) {
    // Note strictly to the right of the underlined word
    sx = ax2 + WORD_PAD;
    sy = acy;
    ex = nx1 - NOTE_PAD;
    ey = clamp(acy, ny1 + 8, Math.max(ny1 + 8, ny2 - 8));
  } else if (nx2 + NOTE_PAD + 4 <= ax1) {
    // Note strictly to the left of the underlined word
    sx = ax1 - WORD_PAD;
    sy = acy;
    ex = nx2 + NOTE_PAD;
    ey = clamp(acy, ny1 + 8, Math.max(ny1 + 8, ny2 - 8));
  } else {
    // Overlapping or touching boxes: suppress arrow so it never crosses text
    return null;
  }

  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy);
  if (len < 10) return null;

  const bowMag = Math.min(12, len * 0.16);
  const bowSign = seededJitter(seed, 41) >= 0 ? 1 : -1;
  const perpX = (-dy / len) * bowMag * bowSign;
  const perpY = (dx / len) * bowMag * bowSign;
  const cx = (sx + ex) / 2 + perpX;
  const cy = (sy + ey) / 2 + perpY;

  const angle = Math.atan2(ey - cy, ex - cx);
  const headLen = Math.min(8.5, Math.max(5.5, len * 0.24));
  const spread = 0.48;
  const lx = ex - Math.cos(angle - spread) * headLen;
  const ly = ey - Math.sin(angle - spread) * headLen;
  const rx = ex - Math.cos(angle + spread) * headLen;
  const ry = ey - Math.sin(angle + spread) * headLen;

  return `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)} M ${lx.toFixed(1)} ${ly.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)} L ${rx.toFixed(1)} ${ry.toFixed(1)}`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

const WORD_CHAR_RE = /[\p{L}\p{N}'’-]/u;
const OUTER_APOS_HYPHEN_RE = /['’-]/;

export function isWordChar(ch: string): boolean {
  return ch.length > 0 && WORD_CHAR_RE.test(ch);
}

/**
 * Expands a partial-word text selection `(rawStart, rawEnd)` to full word boundaries
 * without bleeding across whitespace into neighboring words or swallowing outer punctuation.
 */
export function expandWordBoundsInText(
  text: string,
  rawStart: number,
  rawEnd: number,
): { start: number; end: number } {
  let start = Math.max(0, Math.min(text.length, rawStart));
  let end = Math.max(0, Math.min(text.length, rawEnd));
  if (start >= end) return { start, end };

  while (start < end && /\s/.test(text[start])) start += 1;
  while (end > start && /\s/.test(text[end - 1])) end -= 1;
  if (start >= end) return { start: rawStart, end: rawEnd };

  while (start > 0 && isWordChar(text[start]) && isWordChar(text[start - 1])) {
    start -= 1;
  }
  while (end < text.length && isWordChar(text[end - 1]) && isWordChar(text[end])) {
    end += 1;
  }
  while (start < end - 1 && OUTER_APOS_HYPHEN_RE.test(text[start])) {
    start += 1;
  }
  while (end > start + 1 && OUTER_APOS_HYPHEN_RE.test(text[end - 1])) {
    end -= 1;
  }
  return { start, end };
}

function collectTextNodes(root: Node): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cur = walker.nextNode();
  while (cur) {
    nodes.push(cur as Text);
    cur = walker.nextNode();
  }
  return nodes;
}

function hasBreakBetween(a: Node, b: Node): boolean {
  const range = document.createRange();
  try {
    range.setStartAfter(a);
    range.setEndBefore(b);
    return range.cloneContents().querySelector('br') !== null;
  } catch {
    return true;
  }
}

/**
 * Clones `range` and smartly snaps its start/end to full word boundaries,
 * including words split across adjacent PDF.js text spans (never crossing `<br>` or whitespace).
 */
export function expandRangeToWholeWords(range: Range, boundaryRoot?: Element | null): Range {
  const cloned = range.cloneRange();
  if (cloned.collapsed) return cloned;

  const root: Node = boundaryRoot ?? cloned.commonAncestorContainer;
  const textNodes = collectTextNodes(root);
  if (textNodes.length === 0) return cloned;

  const resolveTextNode = (
    container: Node,
    offset: number,
    isStart: boolean,
  ): { node: Text; offset: number } | null => {
    if (container.nodeType === Node.TEXT_NODE) {
      return {
        node: container as Text,
        offset: Math.max(0, Math.min((container as Text).length, offset)),
      };
    }
    const child = container.childNodes[isStart ? offset : Math.max(0, offset - 1)];
    if (child) {
      const inner = collectTextNodes(child);
      if (inner.length > 0) {
        const picked = isStart ? inner[0] : inner[inner.length - 1];
        return { node: picked, offset: isStart ? 0 : picked.length };
      }
    }
    const matching = textNodes.filter((n) => container.contains(n));
    if (matching.length === 0) return null;
    const picked = isStart ? matching[0] : matching[matching.length - 1];
    return { node: picked, offset: isStart ? 0 : picked.length };
  };

  const startPos = resolveTextNode(cloned.startContainer, cloned.startOffset, true);
  const endPos = resolveTextNode(cloned.endContainer, cloned.endOffset, false);
  if (!startPos || !endPos) return cloned;

  let startIdx = textNodes.indexOf(startPos.node);
  let endIdx = textNodes.indexOf(endPos.node);
  if (startIdx < 0 || endIdx < 0 || startIdx > endIdx) return cloned;

  let startOff = startPos.offset;
  let endOff = endPos.offset;

  // Trim leading whitespace without jumping past endPos
  while (startIdx < endIdx || (startIdx === endIdx && startOff < endOff)) {
    const t = textNodes[startIdx].textContent ?? '';
    if (startOff >= t.length) {
      if (startIdx === endIdx) break;
      startIdx += 1;
      startOff = 0;
      continue;
    }
    if (!/\s/.test(t[startOff])) break;
    startOff += 1;
  }

  // Trim trailing whitespace without jumping before startPos
  while (endIdx > startIdx || (endIdx === startIdx && endOff > startOff)) {
    const t = textNodes[endIdx].textContent ?? '';
    if (endOff <= 0) {
      if (endIdx === startIdx) break;
      endIdx -= 1;
      endOff = (textNodes[endIdx].textContent ?? '').length;
      continue;
    }
    if (!/\s/.test(t[endOff - 1])) break;
    endOff -= 1;
  }

  // Expand start backward within startNode and across adjacent split spans
  while (true) {
    const t = textNodes[startIdx].textContent ?? '';
    while (
      startOff > 0 &&
      startOff < t.length &&
      isWordChar(t[startOff]) &&
      isWordChar(t[startOff - 1])
    ) {
      startOff -= 1;
    }
    if (
      startOff === 0 &&
      startIdx > 0 &&
      t.length > 0 &&
      isWordChar(t[0]) &&
      !hasBreakBetween(textNodes[startIdx - 1], textNodes[startIdx])
    ) {
      const prevT = textNodes[startIdx - 1].textContent ?? '';
      if (prevT.length > 0 && isWordChar(prevT[prevT.length - 1])) {
        startIdx -= 1;
        startOff = prevT.length - 1;
        continue;
      }
    }
    break;
  }

  // Expand end forward within endNode and across adjacent split spans
  while (true) {
    const t = textNodes[endIdx].textContent ?? '';
    while (
      endOff > 0 &&
      endOff < t.length &&
      isWordChar(t[endOff - 1]) &&
      isWordChar(t[endOff])
    ) {
      endOff += 1;
    }
    if (
      endOff === t.length &&
      endIdx < textNodes.length - 1 &&
      t.length > 0 &&
      isWordChar(t[t.length - 1]) &&
      !hasBreakBetween(textNodes[endIdx], textNodes[endIdx + 1])
    ) {
      const nextT = textNodes[endIdx + 1].textContent ?? '';
      if (nextT.length > 0 && isWordChar(nextT[0])) {
        endIdx += 1;
        endOff = 1;
        continue;
      }
    }
    break;
  }

  // Strip stray outer hyphens/apostrophes
  {
    const t = textNodes[startIdx].textContent ?? '';
    while (
      startOff < (startIdx === endIdx ? endOff - 1 : t.length) &&
      OUTER_APOS_HYPHEN_RE.test(t[startOff])
    ) {
      startOff += 1;
    }
  }
  {
    const t = textNodes[endIdx].textContent ?? '';
    while (
      endOff > (startIdx === endIdx ? startOff + 1 : 0) &&
      OUTER_APOS_HYPHEN_RE.test(t[endOff - 1])
    ) {
      endOff -= 1;
    }
  }

  try {
    cloned.setStart(textNodes[startIdx], startOff);
    cloned.setEnd(textNodes[endIdx], endOff);
  } catch {
    return range.cloneRange();
  }
  return cloned;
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
    const left = clamp01((r.left - containerRect.left) / containerRect.width);
    const right = clamp01((r.left + r.width - containerRect.left) / containerRect.width);
    const top = clamp01((r.top - containerRect.top) / containerRect.height);
    const bottom = clamp01((r.top + r.height - containerRect.top) / containerRect.height);
    const width = right - left;
    const height = bottom - top;
    if (width <= 0.001 || height <= 0.001) continue;
    // Skip degenerate container-sized bounding rects that some browsers emit on wrapped spans
    if (height > 0.35) continue;
    out.push({ x: left, y: top, width, height });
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

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Shortest Euclidean distance from point (px, py) to line segment (ax, ay) → (bx, by). */
export function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const onSegment = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    Math.min(px, rx) - 1e-6 <= qx &&
    qx <= Math.max(px, rx) + 1e-6 &&
    Math.min(py, ry) - 1e-6 <= qy &&
    qy <= Math.max(py, ry) + 1e-6;

  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);

  if ((o1 > 0 && o2 < 0 || o1 < 0 && o2 > 0) && (o3 > 0 && o4 < 0 || o3 < 0 && o4 > 0)) {
    return true;
  }
  if (Math.abs(o1) <= 1e-6 && onSegment(ax, ay, cx, cy, bx, by)) return true;
  if (Math.abs(o2) <= 1e-6 && onSegment(ax, ay, dx, dy, bx, by)) return true;
  if (Math.abs(o3) <= 1e-6 && onSegment(cx, cy, ax, ay, dx, dy)) return true;
  if (Math.abs(o4) <= 1e-6 && onSegment(cx, cy, bx, by, dx, dy)) return true;
  return false;
}

/**
 * Returns true if the swept eraser capsule from (ax, ay) to (bx, by) with the given radius
 * touches or overlaps the axis-aligned pixel rectangle.
 */
export function segmentIntersectsRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rect: PixelRect,
  radius: number,
): boolean {
  const x0 = rect.x - radius;
  const y0 = rect.y - radius;
  const x1 = rect.x + rect.width + radius;
  const y1 = rect.y + rect.height + radius;

  // Quick bounding-box reject
  if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1) return false;
  if (Math.max(ay, by) < y0 || Math.min(ay, by) > y1) return false;

  // Endpoint inside the expanded rect covers exact interior hits
  const insideExpanded = (px: number, py: number) =>
    px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
  if (insideExpanded(ax, ay) || insideExpanded(bx, by)) return true;

  // Check if segment crosses any edge of the unexpanded rect
  const rx0 = rect.x;
  const ry0 = rect.y;
  const rx1 = rect.x + rect.width;
  const ry1 = rect.y + rect.height;
  if (
    segmentsIntersect(ax, ay, bx, by, rx0, ry0, rx1, ry0) ||
    segmentsIntersect(ax, ay, bx, by, rx1, ry0, rx1, ry1) ||
    segmentsIntersect(ax, ay, bx, by, rx1, ry1, rx0, ry1) ||
    segmentsIntersect(ax, ay, bx, by, rx0, ry1, rx0, ry0)
  ) {
    return true;
  }

  // Check minimum distance from the segment to each of the 4 rect corners and from endpoints to edges
  const corners: Array<[number, number]> = [
    [rx0, ry0],
    [rx1, ry0],
    [rx1, ry1],
    [rx0, ry1],
  ];
  for (const [cx, cy] of corners) {
    if (distancePointToSegment(cx, cy, ax, ay, bx, by) <= radius) {
      return true;
    }
  }
  const edges: Array<[number, number, number, number]> = [
    [rx0, ry0, rx1, ry0],
    [rx1, ry0, rx1, ry1],
    [rx1, ry1, rx0, ry1],
    [rx0, ry1, rx0, ry0],
  ];
  for (const [ex0, ey0, ex1, ey1] of edges) {
    if (
      distancePointToSegment(ax, ay, ex0, ey0, ex1, ey1) <= radius ||
      distancePointToSegment(bx, by, ex0, ey0, ex1, ey1) <= radius
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Erases ink points swept by the eraser ball segment (axPx, ayPx) → (bxPx, byPx),
 * subdividing long ink spans so fast strokes split cleanly right at the ball edge.
 */
export function eraseInkPoints(
  points: NormalizedPoint[],
  axPx: number,
  ayPx: number,
  bxPx: number,
  byPx: number,
  radiusPx: number,
  width: number,
  height: number,
): NormalizedPoint[][] {
  if (points.length === 0 || width <= 0 || height <= 0) return [];

  const maxStep = Math.max(4, radiusPx * 0.45);
  const densified: NormalizedPoint[] = [points[0]];

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const dist = Math.hypot((curr.x - prev.x) * width, (curr.y - prev.y) * height);
    if (dist > maxStep) {
      const steps = Math.ceil(dist / maxStep);
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps;
        densified.push({
          x: prev.x + (curr.x - prev.x) * t,
          y: prev.y + (curr.y - prev.y) * t,
          pressure:
            prev.pressure !== undefined && curr.pressure !== undefined
              ? prev.pressure + (curr.pressure - prev.pressure) * t
              : prev.pressure ?? curr.pressure,
        });
      }
    }
    densified.push(curr);
  }

  let erasedAny = false;
  const fragments: NormalizedPoint[][] = [];
  let current: NormalizedPoint[] = [];

  for (const pt of densified) {
    const hit =
      distancePointToSegment(pt.x * width, pt.y * height, axPx, ayPx, bxPx, byPx) <= radiusPx;
    if (hit) {
      erasedAny = true;
      if (current.length >= 2) {
        fragments.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) {
    fragments.push(current);
  }

  // If nothing was hit, preserve the original un-densified stroke exactly
  if (!erasedAny) {
    return [points];
  }
  return fragments;
}

/**
 * Applies a single swept eraser ball segment across a page's annotations.
 * - Ink strokes are partially erased and split cleanly into surviving fragments.
 * - Highlights, markups, and notes are removed when touched by the ball.
 */
export function applyEraserSegment(
  annotations: AnnotationRecord[],
  axPx: number,
  ayPx: number,
  bxPx: number,
  byPx: number,
  radiusPx: number,
  width: number,
  height: number,
  noteRectsPx?: Map<string, PixelRect>,
): { next: AnnotationRecord[]; changed: boolean } {
  if (annotations.length === 0 || width <= 0 || height <= 0) {
    return { next: annotations, changed: false };
  }

  let changed = false;
  const next: AnnotationRecord[] = [];
  const now = new Date().toISOString();

  for (const ann of annotations) {
    if (ann.payload.kind === 'ink') {
      const fragments = eraseInkPoints(
        ann.payload.points,
        axPx,
        ayPx,
        bxPx,
        byPx,
        radiusPx,
        width,
        height,
      );
      if (fragments.length === 1 && fragments[0] === ann.payload.points) {
        next.push(ann);
        continue;
      }
      changed = true;
      for (let i = 0; i < fragments.length; i += 1) {
        next.push({
          ...ann,
          id: i === 0 ? ann.id : crypto.randomUUID(),
          payload: {
            ...ann.payload,
            points: fragments[i],
          },
          updatedAt: now,
        });
      }
      continue;
    }

    if (ann.payload.kind === 'note') {
      const rect =
        noteRectsPx?.get(ann.id) ??
        ({
          x: ann.payload.x * width,
          y: ann.payload.y * height,
          width: 48,
          height: 22,
        } satisfies PixelRect);
      if (segmentIntersectsRect(axPx, ayPx, bxPx, byPx, rect, radiusPx)) {
        changed = true;
        continue;
      }
      next.push(ann);
      continue;
    }

    const hitMarkup = ann.payload.rects.some((r) =>
      segmentIntersectsRect(
        axPx,
        ayPx,
        bxPx,
        byPx,
        {
          x: r.x * width,
          y: r.y * height,
          width: r.width * width,
          height: r.height * height,
        },
        radiusPx,
      ),
    );
    if (hitMarkup) {
      changed = true;
      continue;
    }
    next.push(ann);
  }

  return { next: changed ? next : annotations, changed };
}
