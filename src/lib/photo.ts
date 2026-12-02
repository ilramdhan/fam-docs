import type { Crop } from "./crop";
import { PHOTO_MAX, PHOTO_RE } from "./person";

const RASTER = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif"];

const OUT = 160;

/** Client only. Decodes with EXIF orientation applied; decoding + canvas re-encode drops EXIF/GPS. SVG is refused. */
export async function loadBitmap(file: File): Promise<ImageBitmap> {
  if (!RASTER.includes(file.type)) throw new Error("NOT_IMAGE");
  return createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("NOT_IMAGE"); });
}

/** Client only. Square crop (image pixels) → 160×160 webp (jpeg fallback) data URL ≤ PHOTO_MAX. Closes the bitmap. */
export function cropToSquare(bmp: ImageBitmap, { x, y, size }: Crop): string {
  const c = document.createElement("canvas");
  c.width = c.height = OUT;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("NOT_IMAGE");
  ctx.fillStyle = "#fff"; // jpeg fallback has no alpha
  ctx.fillRect(0, 0, OUT, OUT);
  ctx.drawImage(bmp, x, y, size, size, 0, 0, OUT, OUT);
  bmp.close();
  for (let q = 0.7; q >= 0.2; q -= 0.1) {
    let url = c.toDataURL("image/webp", q);
    if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", q); // Safari < 14 etc.
    if (url.length <= PHOTO_MAX && PHOTO_RE.test(url)) return url;
  }
  throw new Error("TOO_BIG"); // 160px at q0.2 is ~4 KB; practically unreachable
}
