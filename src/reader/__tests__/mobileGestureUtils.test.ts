import { describe, expect, it } from 'vitest';
import {
  applyPinchRubberBand,
  applySwipeEdgeResistance,
  clampZoom,
  computeZoomAnchorScroll,
  MAX_READER_ZOOM,
  MIN_READER_ZOOM,
  shouldCommitPageSwipe,
} from '../mobileGestureUtils';

describe('mobileGestureUtils', () => {
  it('clamps zoom cleanly and snaps near-100% values to 1', () => {
    expect(MIN_READER_ZOOM).toBe(1);
    expect(MAX_READER_ZOOM).toBe(3);
    expect(clampZoom(0.6)).toBe(1);
    expect(clampZoom(1.03)).toBe(1);
    expect(clampZoom(1.04)).toBe(1.04);
    expect(clampZoom(1.756)).toBe(1.76);
    expect(clampZoom(4.5)).toBe(3);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('applies soft rubber-band damping outside zoom bounds', () => {
    expect(applyPinchRubberBand(1.5, 1)).toBe(1.5);
    expect(applyPinchRubberBand(1.0, 2)).toBe(1.0);

    // Below min zoom (startZoom = 1, low = 1.0)
    const under = applyPinchRubberBand(0.8, 1);
    expect(under).toBeLessThan(1);
    expect(under).toBeCloseTo(0.95, 5);
    expect(applyPinchRubberBand(0.2, 1)).toBeCloseTo(0.92, 5);

    // Above max zoom (startZoom = 2, high = 1.5)
    const over = applyPinchRubberBand(1.7, 2);
    expect(over).toBeGreaterThan(1.5);
    expect(over).toBeCloseTo(1.55, 5);
    expect(applyPinchRubberBand(5, 2)).toBeCloseTo(1.62, 5);

    // Guard invalid input
    expect(applyPinchRubberBand(0, 1)).toBe(1);
    expect(applyPinchRubberBand(1.5, 0)).toBe(1);
  });

  it('computes non-negative focal zoom scroll offsets', () => {
    expect(
      computeZoomAnchorScroll({
        u: 0.5,
        v: 0.25,
        newOriginX: 20,
        newOriginY: 60,
        newWidth: 800,
        newHeight: 1200,
        targetScreenX: 180,
        targetScreenY: 200,
      }),
    ).toEqual({
      scrollLeft: 240,
      scrollTop: 160,
    });

    // Clamps to 0 when the focal anchor sits closer to the origin than the screen point
    expect(
      computeZoomAnchorScroll({
        u: 0.05,
        v: 0.05,
        newOriginX: 10,
        newOriginY: 10,
        newWidth: 400,
        newHeight: 600,
        targetScreenX: 200,
        targetScreenY: 300,
      }),
    ).toEqual({
      scrollLeft: 0,
      scrollTop: 0,
    });
  });

  it('decides horizontal swipe commit from distance and flick velocity', () => {
    // 20% of 360px = 72px threshold
    expect(shouldCommitPageSwipe(-75, 400, 360)).toBe(1);
    expect(shouldCommitPageSwipe(75, 400, 360)).toBe(-1);
    expect(shouldCommitPageSwipe(-50, 400, 360)).toBe(0);

    // Narrower viewport lowers distance threshold to max(40, width * 0.2)
    expect(shouldCommitPageSwipe(-44, 400, 200)).toBe(1);
    expect(shouldCommitPageSwipe(-35, 400, 200)).toBe(0);

    // Fast short flick commits above 28px and 0.35 px/ms
    expect(shouldCommitPageSwipe(-32, 70, 360)).toBe(1);
    expect(shouldCommitPageSwipe(32, 70, 360)).toBe(-1);
    expect(shouldCommitPageSwipe(-24, 30, 360)).toBe(0);
    expect(shouldCommitPageSwipe(-32, 200, 360)).toBe(0);
  });

  it('applies resistance only at unavailable book edges', () => {
    expect(applySwipeEdgeResistance(60, true, true)).toBe(60);
    expect(applySwipeEdgeResistance(-60, true, true)).toBe(-60);
    expect(applySwipeEdgeResistance(50, false, true)).toBeCloseTo(12, 5);
    expect(applySwipeEdgeResistance(-50, true, false)).toBeCloseTo(-12, 5);
    expect(applySwipeEdgeResistance(500, false, true)).toBe(42);
    expect(applySwipeEdgeResistance(-500, true, false)).toBe(-42);
    expect(applySwipeEdgeResistance(-50, false, true)).toBe(-50);
    expect(applySwipeEdgeResistance(50, true, false)).toBe(50);
  });
});
