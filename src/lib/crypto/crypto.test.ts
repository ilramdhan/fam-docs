import { describe, expect, it } from "vitest";
import { concat, fromBase32, fromBase64, fromUtf8, random, toBase32, toBase64, utf8 } from "./codec";
import { decryptFile, decryptJson, encryptFile, encryptJson, importAesKey, newDek, open, seal, unwrapDek } from "./file";
import { deriveKek, KDF_ITERATIONS, newKdfParams } from "./kdf";
import { fingerprint, grantVaultKey, generateUserKeyPair, importPrivateKey, newVaultKey, unwrapVaultKey } from "./keys";
import { formatRecoveryKey, parseRecoveryKey, recoverWithRecoveryKey, setupVault, unlockWithPassphrase } from "./vault";

const IT = 1000; // test-only; production default stays KDF_ITERATIONS
const aes = () => importAesKey(random(32));

describe("codec", () => {
  it("base64 round-trips and is strict", () => {
    for (const n of [0, 1, 2, 3, 32, 255]) expect(fromBase64(toBase64(random(n).fill(n)))).toEqual(new Uint8Array(n).fill(n));
    for (const bad of ["abc", "a===", "ab c=", "ab-_", "QQ=", "QQ==\n"]) expect(() => fromBase64(bad)).toThrow();
  });
  it("base32 matches RFC 4648 vectors (unpadded) and rejects non-canonical input", () => {
    const v: [string, string][] = [["", ""], ["f", "MY"], ["fo", "MZXQ"], ["foo", "MZXW6"], ["foob", "MZXW6YQ"], ["fooba", "MZXW6YTB"], ["foobar", "MZXW6YTBOI"]];
    for (const [p, e] of v) { expect(toBase32(utf8(p))).toBe(e); expect(fromUtf8(fromBase32(e))).toBe(p); }
    expect(() => fromBase32("MZ")).toThrow(); // non-zero trailing bits
    expect(() => fromBase32("M")).toThrow(); // dangling 5 bits
    expect(() => fromBase32("mzxq")).toThrow();
    expect(() => fromBase32("MZX1")).toThrow();
  });
  it("utf8 is strict and concat joins", () => {
    expect(() => fromUtf8(new Uint8Array([0xff]))).toThrow();
    expect(concat(new Uint8Array([1]), new Uint8Array([2, 3]))).toEqual(new Uint8Array([1, 2, 3]));
  });
  it("recovery key format: 13 groups of 4, lenient parse, strict length", () => {
    const raw = random(32);
    const s = formatRecoveryKey(raw);
    expect(s).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
    expect(parseRecoveryKey(` ${s.toLowerCase().replaceAll("-", " ")} `)).toEqual(raw);
    expect(() => parseRecoveryKey(s.slice(0, -5))).toThrow();
  });
});

describe("kdf", () => {
  it("production default is 600k", () => expect(KDF_ITERATIONS).toBe(600_000));
  it("rejects empty passphrase and bad params", async () => {
    await expect(deriveKek("", newKdfParams(IT))).rejects.toThrow();
    await expect(deriveKek("x", { ...newKdfParams(IT), salt: random(8) })).rejects.toThrow();
    await expect(deriveKek("x", newKdfParams(0))).rejects.toThrow();
  });
  it("normalizes passphrase (NFKC)", async () => {
    const p = newKdfParams(IT);
    const box = await seal(await deriveKek("café", p), utf8("x"), "t");
    await expect(open(await deriveKek("café", p), box, "t")).resolves.toEqual(utf8("x"));
  });
});

describe("envelope", () => {
  it("round-trips, uses fresh IVs, binds purpose, detects tampering", async () => {
    const k = await aes();
    const a = await seal(k, utf8("hello"), "p"), b = await seal(k, utf8("hello"), "p");
    expect(a[0]).toBe(1);
    expect(a.subarray(1, 13)).not.toEqual(b.subarray(1, 13));
    expect(fromUtf8(await open(k, a, "p"))).toBe("hello");
    await expect(open(k, a, "q")).rejects.toThrow();
    await expect(open(await aes(), a, "p")).rejects.toThrow();
    for (const i of [0, 5, a.length - 1]) {
      const t = a.slice(); t[i]! ^= 1;
      await expect(open(k, t, "p")).rejects.toThrow();
    }
    await expect(open(k, a.subarray(0, 28), "p")).rejects.toThrow();
    await expect(seal(k, utf8("x"), "")).rejects.toThrow();
  });
  it("IVs are unique over many encryptions", async () => {
    const k = await aes();
    const ivs = new Set<string>();
    for (let i = 0; i < 500; i++) ivs.add(toBase64((await seal(k, new Uint8Array(0), "p")).subarray(1, 13)));
    expect(ivs.size).toBe(500);
  });
  it("DEK wrap + file + json meta", async () => {
    const vk = await aes();
    const { dek, wrapped } = await newDek(vk, "doc1");
    const box = await encryptFile(dek, utf8("PDF"), "doc1", "f1");
    const dek2 = await unwrapDek(vk, wrapped, "doc1");
    expect(fromUtf8(await decryptFile(dek2, box, "doc1", "f1"))).toBe("PDF");
    await expect(decryptFile(dek2, box, "doc1", "f2")).rejects.toThrow(); // swapped file
    await expect(unwrapDek(vk, wrapped, "doc2")).rejects.toThrow(); // swapped DEK
    const meta = await encryptJson(dek, { title: "KTP", n: 1 }, "meta|doc1");
    expect(await decryptJson(dek2, meta, "meta|doc1")).toEqual({ title: "KTP", n: 1 });
    await expect(crypto.subtle.exportKey("raw", dek2)).rejects.toThrow(); // non-extractable
  });
});

describe("vault", () => {
  it("setup -> unlock, wrong passphrase fails, private key non-extractable", async () => {
    const s = await setupVault("correct horse battery staple", IT);
    expect(s.kdf.iterations).toBe(IT);
    await expect(unlockWithPassphrase("correct horse battery staple", s)).rejects.toThrow(/KDF/); // below 600k floor
    const pk = await unlockWithPassphrase("correct horse battery staple", s, IT);
    await expect(crypto.subtle.exportKey("pkcs8", pk)).rejects.toThrow();
    await expect(crypto.subtle.exportKey("pkcs8", s.privateKey)).rejects.toThrow();
    await expect(unlockWithPassphrase("wrong", s, IT)).rejects.toThrow();
  }, 30_000);
  it("rejects a swapped public key (server substitution)", async () => {
    const s = await setupVault("pw-one", IT);
    const other = await generateUserKeyPair();
    await expect(unlockWithPassphrase("pw-one", { ...s, publicKey: other.spki }, IT)).rejects.toThrow();
  }, 30_000);
  it("recovery rewraps under a new passphrase; old passphrase stops working; wrong recovery key fails", async () => {
    const s = await setupVault("old-pass", IT);
    const wrongRk = formatRecoveryKey(random(32));
    await expect(recoverWithRecoveryKey(wrongRk, "new", s, IT)).rejects.toThrow();
    const r = await recoverWithRecoveryKey(s.recoveryKey, "new-pass", s, IT);
    const next = { publicKey: s.publicKey, wrappedPrivateKey: r.wrappedPrivateKey, kdf: r.kdf };
    expect(r.kdf.salt).not.toEqual(s.kdf.salt);
    await unlockWithPassphrase("new-pass", next, IT);
    await expect(unlockWithPassphrase("old-pass", next, IT)).rejects.toThrow();
    // recovery key still valid afterwards (same keypair, same recovery wrapping)
    await recoverWithRecoveryKey(s.recoveryKey, "again", s, IT);
  }, 30_000);
});

describe("keys", () => {
  it("vault key grant round-trip, bound to family + version", async () => {
    const a = await generateUserKeyPair(), b = await generateUserKeyPair();
    const aPriv = await importPrivateKey(a.pkcs8), bPriv = await importPrivateKey(b.pkcs8);
    const { vaultKey, wrapped } = await newVaultKey(a.spki, "fam1");
    const forB = await grantVaultKey(aPriv, wrapped, b.spki, "fam1", 1);
    const vkB = await unwrapVaultKey(bPriv, forB, "fam1", 1);
    expect(fromUtf8(await open(vkB, await seal(vaultKey, utf8("x"), "t"), "t"))).toBe("x");
    await expect(unwrapVaultKey(bPriv, forB, "fam2", 1)).rejects.toThrow();
    await expect(unwrapVaultKey(bPriv, forB, "fam1", 2)).rejects.toThrow();
    await expect(unwrapVaultKey(aPriv, forB, "fam1", 1)).rejects.toThrow();
  }, 30_000);
  it("fingerprint: 8 groups of 4, deterministic", async () => {
    const { spki } = await generateUserKeyPair();
    const f = await fingerprint(spki);
    expect(f).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/);
    expect(await fingerprint(spki)).toBe(f);
  }, 30_000);
});
