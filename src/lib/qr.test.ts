import { describe, expect, it } from "vitest";
import { qr, qrPath, rs } from "./qr";

// Format info for ECC M, masks 0..7 (ISO 18004 table).
const FORMAT_M = ["101010000010010", "101000100100101", "101111001111100", "101101101001011", "100010111111001", "100000011001110", "100111110010111", "100101010100000"];

describe("qr", () => {
  it("Reed-Solomon matches the 'HELLO WORLD' 1-M reference vector", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rs(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
  it("picks the version by capacity and writes valid format bits + finders", () => {
    expect(qr("a".repeat(14)).size).toBe(21); // v1-M byte capacity = 14
    const q = qr("a".repeat(15));
    expect(q.size).toBe(25); // v2
    // copy 1 around the top-left finder, bit 14 first
    const xy: [number, number][] = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]];
    const bits = xy.map(([x, y]) => (q.modules[y]![x] ? "1" : "0")).join("");
    expect(bits).toBe(FORMAT_M[q.mask]);
    expect(q.modules[0]!.slice(0, 7).every(Boolean)).toBe(true); // finder top row
    expect(q.modules[q.size - 8]![8]).toBe(true); // fixed dark module
  });
  it("handles a typical otpauth URI and emits a path", () => {
    const uri = "otpauth://totp/FamDocs:someone@example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=FamDocs";
    const q = qr(uri);
    expect(q.version).toBeGreaterThanOrEqual(5);
    expect(qrPath(uri).box).toBe(q.size + 8);
  });
});
