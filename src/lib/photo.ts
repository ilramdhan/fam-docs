import { PHOTO_MAX, PHOTO_RE } from "./person";

const SIDE = 128;
const RASTER = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif"];

/**
 * Client only. Image file → square-ish thumbnail (longest side ≤128px) as a webp (jpeg fallback) data URL ≤ PHOTO_MAX.
 * Decoding via createImageBitmap + re-encoding on a canvas drops EXIF/GPS and any non-pixel payload. SVG is refused.
 */
export async function thumbnail(file: File): Promise<string> {
  if (!RASTER.includes(file.type)) throw new Error("NOT_IMAGE");
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("NOT_IMAGE"); });
  const s = Math.min(1, SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * s));
  c.height = Math.max(1, Math.round(bmp.height * s));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("NOT_IMAGE");
  ctx.fillStyle = "#fff"; // jpeg fallback has no alpha
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  for (let q = 0.7; q >= 0.2; q -= 0.1) {
    let url = c.toDataURL("image/webp", q);
    if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", q); // Safari < 14 etc.
    if (url.length <= PHOTO_MAX && PHOTO_RE.test(url)) return url;
  }
  throw new Error("TOO_BIG"); // 128px at q0.2 is ~3 KB; practically unreachable
}
