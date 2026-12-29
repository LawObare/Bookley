import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnnotationRecord } from '@/db/schema';
import { getHighlightOpacity } from '../annotationUtils';
import { compositeHighlightsOnCanvas, supportsCanvas2dFilter } from '../highlightCanvas';

function makeHighlight(id: string, color = '#FFED29'): AnnotationRecord {
  return {
    id,
    bookId: 'book-1',
    pageNumber: 1,
    kind: 'highlight',
    color,
    payload: {
      kind: 'highlight',
      rects: [{ x: 0.1, y: 0.2, width: 0.5, height: 0.08 }],
      text: 'The Modern Web',
    },
    createdAt: '2026-12-29T00:00:00Z',
    updatedAt: '2026-12-29T00:00:00Z',
  };
}

interface RecordedCall {
  op: string;
  composite?: GlobalCompositeOperation;
  alpha?: number;
  filter?: string;
  fillStyle?: string | CanvasGradient | CanvasPattern;
}

function makeMockCanvas(width = 800, height = 1000, withFilter = true) {
  const calls: RecordedCall[] = [];
  const ctx: Record<string, unknown> = {
    globalCompositeOperation: 'source-over',
    globalAlpha: 1,
    fillStyle: '#000000',
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(() => {
      calls.push({
        op: 'drawImage',
        composite: ctx.globalCompositeOperation as GlobalCompositeOperation,
        alpha: ctx.globalAlpha as number,
        filter: ctx.filter as string | undefined,
      });
    }),
    fill: vi.fn(() => {
      calls.push({
        op: 'fill',
        composite: ctx.globalCompositeOperation as GlobalCompositeOperation,
        alpha: ctx.globalAlpha as number,
        filter: ctx.filter as string | undefined,
        fillStyle: ctx.fillStyle as string,
      });
    }),
  };
  if (withFilter) {
    ctx.filter = 'none';
  }
  const canvas = {
    width,
    height,
    getContext: vi.fn(() => ctx as unknown as CanvasRenderingContext2D),
  } as unknown as HTMLCanvasElement;
  return { canvas, ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe('highlightCanvas', () => {
  const originalPath2D = globalThis.Path2D;

  beforeEach(() => {
    globalThis.Path2D = class MockPath2D {
      constructor(public d?: string) {}
    } as unknown as typeof Path2D;
  });

  afterEach(() => {
    globalThis.Path2D = originalPath2D;
  });

  it('detects Canvas 2D filter support', () => {
    const supported = makeMockCanvas(100, 100, true);
    const unsupported = makeMockCanvas(100, 100, false);
    expect(supportsCanvas2dFilter(supported.ctx)).toBe(true);
    expect(supportsCanvas2dFilter(unsupported.ctx)).toBe(false);
    expect(supportsCanvas2dFilter(null)).toBe(false);
  });

  it('draws baseCanvas with source-over and highlights with multiply in light mode', () => {
    const { canvas, calls } = makeMockCanvas(800, 1000, true);
    const base = makeMockCanvas(800, 1000, true).canvas;
    const ann = makeHighlight('h1', '#FFED29');

    const ok = compositeHighlightsOnCanvas({
      canvas,
      baseCanvas: base,
      annotations: [ann],
      preview: null,
      filter: undefined,
      isInvertedDarkPaper: false,
    });

    expect(ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({ op: 'drawImage', composite: 'source-over', alpha: 1, filter: 'none' });
    expect(calls[1]).toMatchObject({
      op: 'fill',
      composite: 'multiply',
      alpha: getHighlightOpacity('#FFED29', false),
      fillStyle: '#FFED29',
      filter: 'none',
    });
  });

  it('applies and resets ctx.filter and uses screen blending on inverted smart dark paper', () => {
    const { canvas, calls } = makeMockCanvas(800, 1000, true);
    const base = makeMockCanvas(800, 1000, true).canvas;
    const ann = makeHighlight('h1', '#FFED29');
    const smartFilter = 'invert(0.88) hue-rotate(180deg) brightness(0.96) contrast(0.94)';

    const ok = compositeHighlightsOnCanvas({
      canvas,
      baseCanvas: base,
      annotations: [ann],
      preview: null,
      filter: smartFilter,
      isInvertedDarkPaper: true,
    });

    expect(ok).toBe(true);
    expect(calls[0]).toMatchObject({ op: 'drawImage', composite: 'source-over', filter: smartFilter });
    expect(calls[1]).toMatchObject({
      op: 'fill',
      composite: 'screen',
      alpha: getHighlightOpacity('#FFED29', true),
      filter: 'none',
    });
  });

  it('respects eraser overrideAnnotations and live sweep preview rects', () => {
    const { canvas, calls } = makeMockCanvas(800, 1000, true);
    const base = makeMockCanvas(800, 1000, true).canvas;
    const ann = makeHighlight('h1', '#FFED29');

    const ok = compositeHighlightsOnCanvas({
      canvas,
      baseCanvas: base,
      annotations: [ann],
      preview: {
        overrideAnnotations: [],
        liveRects: [{ x: 0.2, y: 0.3, width: 0.4, height: 0.05 }],
        liveColor: '#D8B4FE',
      },
      filter: undefined,
      isInvertedDarkPaper: false,
    });

    expect(ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({
      op: 'fill',
      composite: 'multiply',
      fillStyle: '#D8B4FE',
      alpha: getHighlightOpacity('#D8B4FE', false),
    });
  });

  it('returns false when a filter is requested but ctx.filter is unsupported', () => {
    const { canvas } = makeMockCanvas(800, 1000, false);
    const base = makeMockCanvas(800, 1000, false).canvas;

    const ok = compositeHighlightsOnCanvas({
      canvas,
      baseCanvas: base,
      annotations: [makeHighlight('h1')],
      preview: null,
      filter: 'sepia(0.28) brightness(0.92) contrast(0.96)',
      isInvertedDarkPaper: false,
    });

    expect(ok).toBe(false);
  });
});
