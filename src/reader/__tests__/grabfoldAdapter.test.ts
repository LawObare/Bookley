import { firstPosition, lastPosition } from 'grabfold';
import { describe, expect, it } from 'vitest';
import {
  getGrabfoldShape,
  grabfoldPositionToPdfPage,
  pageRefToPdfPage,
  pdfPageToGrabfoldPosition,
} from '../grabfoldAdapter';

describe('grabfoldAdapter', () => {
  it('matches grabfold bounds for spread layout across odd and even PDFs', () => {
    for (const count of [1, 2, 5, 6, 10]) {
      const shape = getGrabfoldShape(count, 'spread');
      const fullShape = { ...shape, covers: 'none' as const };
      const first = firstPosition('spread', fullShape);
      const last = lastPosition('spread', fullShape);

      expect(pdfPageToGrabfoldPosition(1, count, 'spread')).toBe(first);
      expect(pdfPageToGrabfoldPosition(count, count, 'spread')).toBe(last);
      expect(grabfoldPositionToPdfPage(first, count, 'spread')).toBe(1);

      for (let p = 1; p <= count; p += 1) {
        const pos = pdfPageToGrabfoldPosition(p, count, 'spread');
        expect(pos).toBeGreaterThanOrEqual(first);
        expect(pos).toBeLessThanOrEqual(last);
        const back = grabfoldPositionToPdfPage(pos, count, 'spread');
        // In spread mode, odd pages > 1 belong to the same spread as p - 1
        expect(p === 1 || p % 2 === 0 ? back : back + 1).toBe(p);
      }
    }
  });

  it('matches grabfold bounds for single layout (1-to-1 pages)', () => {
    for (const count of [1, 2, 5, 6, 10]) {
      const shape = getGrabfoldShape(count, 'single');
      const fullShape = { ...shape, covers: 'none' as const };
      const first = firstPosition('single', fullShape);
      const last = lastPosition('single', fullShape);

      expect(pdfPageToGrabfoldPosition(1, count, 'single')).toBe(first);
      expect(pdfPageToGrabfoldPosition(count, count, 'single')).toBe(last);

      for (let p = 1; p <= count; p += 1) {
        const pos = pdfPageToGrabfoldPosition(p, count, 'single');
        expect(grabfoldPositionToPdfPage(pos, count, 'single')).toBe(p);
        expect(pageRefToPdfPage({ kind: 'front', sheet: p - 1 }, count, 'single')).toBe(p);
      }
      expect(pageRefToPdfPage({ kind: 'back', sheet: 0 }, count, 'single')).toBeNull();
    }
  });

  it('maps PageRef front/back to correct odd/even PDF pages in spread mode', () => {
    expect(pageRefToPdfPage({ kind: 'front', sheet: 0 }, 5, 'spread')).toBe(1);
    expect(pageRefToPdfPage({ kind: 'back', sheet: 0 }, 5, 'spread')).toBe(2);
    expect(pageRefToPdfPage({ kind: 'front', sheet: 1 }, 5, 'spread')).toBe(3);
    expect(pageRefToPdfPage({ kind: 'back', sheet: 1 }, 5, 'spread')).toBe(4);
    expect(pageRefToPdfPage({ kind: 'front', sheet: 2 }, 5, 'spread')).toBe(5);
    expect(pageRefToPdfPage({ kind: 'back', sheet: 2 }, 5, 'spread')).toBeNull();
  });
});
