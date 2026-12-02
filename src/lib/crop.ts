export type Crop = { x: number; y: number; size: number };

/** Square crop in image pixels. zoom ≥ 1 (1 = whole short side). (cx, cy) = desired center; clamped so the square never leaves the image. */
export function cropRect(w: number, h: number, zoom: number, cx = w / 2, cy = h / 2): Crop {
  const z = Math.min(Math.max(zoom, 1), MAX_ZOOM);
  const size = Math.min(w, h) / z;
  return { size, x: Math.min(Math.max(cx - size / 2, 0), w - size), y: Math.min(Math.max(cy - size / 2, 0), h - size) };
}

export const MAX_ZOOM = 4;
