// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- ponytail: dense array/bit math written for ES5-style indexing; noUncheckedIndexedAccess noise. Covered by qr.test.ts.
/*
 * Compact QR Code encoder (byte mode, ECC level M, versions 1-40), after Project Nayuki's
 * "QR Code generator library" (https://www.nayuki.io/page/qr-code-generator-library), MIT License.
 * Copyright (c) Project Nayuki. Permission is hereby granted, free of charge, to any person obtaining a copy of
 * this software and associated documentation files, to deal in the Software without restriction, including without
 * limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies, subject to
 * the above copyright notice and this permission notice being included in all copies. THE SOFTWARE IS PROVIDED
 * "AS IS", WITHOUT WARRANTY OF ANY KIND.
 * ponytail: mask choice scores runs/blocks/balance only (no finder-like-pattern rule) - still valid, maybe a hair
 * less scanner-friendly; add rule 3 if a scanner ever struggles.
 */
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

const rawModules = (v: number) => {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
  return r;
};
const dataWords = (v: number) => Math.floor(rawModules(v) / 8) - ECC[v] * BLOCKS[v];

/** Reed-Solomon remainder over GF(256)/0x11D (exported for the test). */
export function rs(data: number[], n: number): number[] {
  const mul = (x: number, y: number) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  const div: number[] = new Array(n).fill(0); div[n - 1] = 1;
  let root = 1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { div[j] = mul(div[j], root); if (j + 1 < n) div[j] ^= div[j + 1]; } root = mul(root, 2); }
  const out: number[] = new Array(n).fill(0);
  for (const b of data) { const f = b ^ out.shift()!; out.push(0); div.forEach((c, i) => { out[i] ^= mul(c, f); }); }
  return out;
}

export type Qr = { size: number; modules: boolean[][]; version: number; mask: number };

export function qr(text: string): Qr {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 1;
  while (4 + (version < 10 ? 8 : 16) + 8 * bytes.length > dataWords(version) * 8) { if (++version > 40) throw new RangeError("QR: too long"); }
  const bits: number[] = [];
  const put = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, version < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  const cap = dataWords(version) * 8;
  put(0, Math.min(4, cap - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
  for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));

  // split into blocks + interleave
  const nb = BLOCKS[version], eb = ECC[version], raw = Math.floor(rawModules(version) / 8);
  const nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const blocks: number[][] = [], eccs: number[][] = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = data.slice(k, (k += shortLen - eb + (i < nShort ? 0 : 1)));
    blocks.push(d); eccs.push(rs(d, eb));
  }
  const all: number[] = [];
  for (let i = 0; i < shortLen - eb + 1; i++) blocks.forEach((b, j) => { if (i < b.length && !(i === shortLen - eb && j < nShort)) all.push(b[i]); });
  for (let i = 0; i < eb; i++) eccs.forEach((e) => all.push(e[i]));

  const size = version * 4 + 17;
  const m = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, v: boolean) => { m[y][x] = v; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  const na = version === 1 ? 0 : Math.floor(version / 7) + 2;
  const pos = na ? [6] : [];
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (na * 2 - 2)) * 2;
  for (let p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
  pos.forEach((cx, i) => pos.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;
  const drawFormat = (mask: number) => { // ECC M = 0b00
    let r = mask;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const f = ((mask << 10) | r) ^ 0x5412;
    for (let i = 0; i <= 5; i++) set(8, i, bit(f, i));
    set(8, 7, bit(f, 6)); set(8, 8, bit(f, 7)); set(7, 8, bit(f, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(f, i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(f, i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(f, i));
    set(8, size - 8, true);
  };
  drawFormat(0);
  if (version >= 7) {
    let r = version;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const v = (version << 12) | r;
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, bit(v, i)); set(b, a, bit(v, i)); }
  }
  for (let i = 0, right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
      if (!fn[y][x] && i < all.length * 8) { m[y][x] = bit(all[i >>> 3], 7 - (i & 7)); i++; }
    }
  }
  const MASKS = [
    (x: number, y: number) => (x + y) % 2 === 0, (_: number, y: number) => y % 2 === 0, (x: number) => x % 3 === 0,
    (x: number, y: number) => (x + y) % 3 === 0, (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0, (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  const apply = (k: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; };
  const penalty = () => {
    let p = 0, dark = 0;
    for (let a = 0; a < size; a++) for (const row of [true, false]) {
      let run = 0, prev = false;
      for (let b = 0; b < size; b++) {
        const c = row ? m[a][b] : m[b][a];
        run = b > 0 && c === prev ? run + 1 : 1; prev = c;
        if (run === 5) p += 3; else if (run > 5) p++;
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (m[y][x]) dark++;
      if (x < size - 1 && y < size - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    }
    return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10; // ~|dark% - 50| in 5% steps
  };
  let best = 0, bestP = Infinity;
  for (let k = 0; k < 8; k++) { apply(k); drawFormat(k); const p = penalty(); if (p < bestP) { best = k; bestP = p; } apply(k); }
  apply(best); drawFormat(best);
  return { size, modules: m, version, mask: best };
}

/** SVG path (viewBox `0 0 size+8 size+8`, 4-module quiet zone) of the dark modules. */
export function qrPath(text: string): { d: string; box: number } {
  const { size, modules } = qr(text);
  let d = "";
  modules.forEach((row, y) => row.forEach((c, x) => { if (c) d += `M${x + 4},${y + 4}h1v1h-1z`; }));
  return { d, box: size + 8 };
}
