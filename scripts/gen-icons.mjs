// One-off: node scripts/gen-icons.mjs → public/icon-*.png (blue #0066cc, white document glyph inside maskable safe zone).
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(s) {
  const raw = Buffer.alloc((s * 3 + 1) * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const u = x / s, v = y / s;
    const doc = u > 0.32 && u < 0.68 && v > 0.25 && v < 0.75;
    const line = doc && u > 0.38 && u < 0.62 && [0.36, 0.46, 0.56].some((l) => Math.abs(v - l) < 0.015 * 1.5);
    const o = y * (s * 3 + 1) + 1 + x * 3;
    const rgb = doc && !line ? [255, 255, 255] : [0, 102, 204];
    raw.set(rgb, o);
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(s, 0); ih.writeUInt32BE(s, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
for (const [n, s] of [["icon-192", 192], ["icon-512", 512], ["apple-touch-icon", 180]]) writeFileSync(`public/${n}.png`, png(s));
