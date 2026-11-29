/** Byte/string codecs. Pure, no WebCrypto. `Bytes` is ArrayBuffer-backed so it is a valid BufferSource. */
export type Bytes = Uint8Array<ArrayBuffer>;

export const utf8 = (s: string): Bytes => new TextEncoder().encode(s);
export const fromUtf8 = (b: Bytes) => new TextDecoder("utf-8", { fatal: true }).decode(b);

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// ponytail: string-building base64, fine for keys/ciphertexts of a few KB; files go to R2 as raw bytes.
export function toBase64(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

const B64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
/** Strict (padded, no whitespace) — atob alone is forgiving. Throws on invalid input. */
export function fromBase64(s: string): Bytes {
  if (!B64.test(s)) throw new Error("Invalid base64");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

const A32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; // RFC 4648, no padding

export function toBase32(b: Uint8Array): string {
  let out = "", v = 0, bits = 0;
  for (const x of b) {
    v = (v << 8) | x; bits += 8;
    while (bits >= 5) { out += A32[(v >>> (bits - 5)) & 31]; bits -= 5; }
    v &= (1 << bits) - 1;
  }
  if (bits > 0) out += A32[(v << (5 - bits)) & 31];
  return out;
}

/** Canonical decode only: unknown chars or non-zero trailing bits throw. */
export function fromBase32(s: string): Bytes {
  const out: number[] = [];
  let v = 0, bits = 0;
  for (const c of s) {
    const i = A32.indexOf(c);
    if (i < 0) throw new Error("Invalid base32");
    v = (v << 5) | i; bits += 5;
    if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; }
    v &= (1 << bits) - 1;
  }
  if (bits >= 5 || v !== 0) throw new Error("Invalid base32");
  return Uint8Array.from(out);
}

export const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
