export const MIN_READER_ZOOM = 1;
export const MAX_READER_ZOOM = 3;

/**
 * Clamps a reader zoom factor to `[MIN_READER_ZOOM, MAX_READER_ZOOM]`,
 * snapping near-100% values cleanly to `1` and rounding to 2 decimals.
 */
export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom < 1.04) return MIN_READER_ZOOM;
  const clamped = Math.min(MAX_READER_ZOOM, Math.max(MIN_READER_ZOOM, zoom));
  return Math.round(clamped * 100) / 100;
}

/**
 * Applies gentle elastic resistance when pinching slightly beyond min/max zoom bounds
 * so the gesture feels physical without snapping hard mid-pinch.
 */
export function applyPinchRubberBand(rawRatio: number, startZoom: number): number {
  if (!Number.isFinite(rawRatio) || rawRatio <= 0 || !Number.isFinite(startZoom) || startZoom <= 0) {
    return 1;
  }
  const low = MIN_READER_ZOOM / startZoom;
  const high = MAX_READER_ZOOM / startZoom;
  if (rawRatio < low) {
    const minRatio = low * 0.92;
    return Math.max(minRatio, low - (low - rawRatio) * 0.25);
  }
  if (rawRatio > high) {
    const maxRatio = high * 1.08;
    return Math.min(maxRatio, high + (rawRatio - high) * 0.25);
  }
  return rawRatio;
}

export interface ZoomAnchorScrollParams {
  u: number;
  v: number;
  newOriginX: number;
  newOriginY: number;
  newWidth: number;
  newHeight: number;
  targetScreenX: number;
  targetScreenY: number;
}

/**
 * Computes the scroll offsets required to keep normalized page point `(u, v)`
 * visually pinned at `(targetScreenX, targetScreenY)` after a zoom commit.
 */
export function computeZoomAnchorScroll({
  u,
  v,
  newOriginX,
  newOriginY,
  newWidth,
  newHeight,
  targetScreenX,
  targetScreenY,
}: ZoomAnchorScrollParams): { scrollLeft: number; scrollTop: number } {
  return {
    scrollLeft: Math.max(0, Math.round(newOriginX + u * newWidth - targetScreenX)),
    scrollTop: Math.max(0, Math.round(newOriginY + v * newHeight - targetScreenY)),
  };
}

/**
 * Decides whether a horizontal mobile swipe should turn forward (`1`),
 * backward (`-1`), or snap back (`0`).
 */
export function shouldCommitPageSwipe(
  dx: number,
  elapsedMs: number,
  containerWidth: number,
): -1 | 0 | 1 {
  const absDx = Math.abs(dx);
  const velocity = absDx / Math.max(1, elapsedMs);
  const distanceThreshold = Math.min(72, Math.max(40, containerWidth * 0.2));
  if (absDx >= distanceThreshold || (absDx >= 28 && velocity >= 0.35)) {
    return dx < 0 ? 1 : -1;
  }
  return 0;
}

/**
 * Applies soft rubber-band resistance when swiping past the first or last page.
 */
export function applySwipeEdgeResistance(
  dx: number,
  canGoPrev: boolean,
  canGoNext: boolean,
): number {
  if ((dx > 0 && !canGoPrev) || (dx < 0 && !canGoNext)) {
    return Math.sign(dx) * Math.min(42, Math.abs(dx) * 0.24);
  }
  return dx;
}
