import { describe, expect, it } from "vitest";
import { concat, fromBase32, fromBase64, fromUtf8, random, toBase32, toBase64, utf8 } from "./codec";
import { decryptFile, decryptJson, encryptFile, encryptJson, importAesKey, newDek, open, seal, unwrapDek } from "./file";
import { deriveKek, KDF_ITERATIONS, newKdfParams } from "./kdf";
import {
  endorseGrant, fingerprint, generateSigningKeyPair, generateUserKeyPair, GrantError, grantMessage, grantVaultKey,
  importPrivateKey, importSigningKey, LEGACY_UNSIGNED_UNTIL, newVaultKey, openGrant, type GrantB64, type Me,
} from "./keys";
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
    const u = await unlockWithPassphrase("correct horse battery staple", s, IT);
    await expect(crypto.subtle.exportKey("pkcs8", u.privateKey)).rejects.toThrow();
    await expect(crypto.subtle.exportKey("pkcs8", u.signingKey)).rejects.toThrow();
    expect(u.signingPublicKey).toEqual(s.signingPublicKey);
    expect(u.created).toBeUndefined();
    expect(u.legacyGrants).toBe(false); // setup-created signing key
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
    const next = { ...s, wrappedPrivateKey: r.wrappedPrivateKey, kdf: r.kdf };
    expect(r.signingPublicKey).toEqual(s.signingPublicKey); // signing key survives recovery
    expect(r.kdf.salt).not.toEqual(s.kdf.salt);
    await unlockWithPassphrase("new-pass", next, IT);
    await expect(unlockWithPassphrase("old-pass", next, IT)).rejects.toThrow();
    // recovery key still valid afterwards (same keypair, same recovery wrapping)
    await recoverWithRecoveryKey(s.recoveryKey, "again", s, IT);
  }, 30_000);
});

describe("signing key migration", () => {
  it("legacy user without a signing key gets one on unlock; stored pair opens next time; tampering fails", async () => {
    const s = await setupVault("pw", IT);
    const legacy = { ...s, signingPublicKey: null, wrappedSigningKey: null };
    const u = await unlockWithPassphrase("pw", legacy, IT);
    expect(u.created).toBeDefined();
    expect(u.legacyGrants).toBe(true);
    const stored = { ...s, ...u.created! };
    const again = await unlockWithPassphrase("pw", stored, IT);
    expect(again.created).toBeUndefined();
    expect(again.legacyGrants).toBe(true); // origin survives (bound in AAD, server can't relabel)
    expect(again.signingPublicKey).toEqual(u.signingPublicKey);
    // recovery path also opens the same stored signing key
    const r = await recoverWithRecoveryKey(s.recoveryKey, "pw2", stored, IT);
    expect(r.signingPublicKey).toEqual(u.signingPublicKey);
    // server swaps signing_public_key, or serves half a pair → unlock fails loudly
    const other = await generateSigningKeyPair();
    await expect(unlockWithPassphrase("pw", { ...stored, signingPublicKey: other.spki }, IT)).rejects.toThrow();
    await expect(unlockWithPassphrase("pw", { ...stored, wrappedSigningKey: null }, IT)).rejects.toThrow();
    // another user's (valid) wrapped signing key doesn't open under my private key
    const t = await setupVault("x", IT);
    await expect(unlockWithPassphrase("pw", { ...stored, wrappedSigningKey: t.wrappedSigningKey, signingPublicKey: t.signingPublicKey }, IT)).rejects.toThrow();
  }, 60_000);
});

async function user(userId: string, legacyGrants = false): Promise<Me> {
  const e = await generateUserKeyPair(), sg = await generateSigningKeyPair();
  return { userId, privateKey: await importPrivateKey(e.pkcs8), publicKey: e.spki, signingKey: await importSigningKey(sg.pkcs8), signingPublicKey: sg.spki, legacyGrants };
}
const pub = (m: Me, name = m.userId) => ({ userId: m.userId, name, publicKey: toBase64(m.publicKey), signingPublicKey: toBase64(m.signingPublicKey) });
const FAM = "11111111-1111-4111-8111-111111111111", FAM2 = "22222222-2222-4222-8222-222222222222";

describe("grants (signed, risk ii)", () => {
  it("creator grant is self-signed and opens directly; vault key round-trips", async () => {
    const a = await user("a");
    const { vaultKey, wrapped, signature } = await newVaultKey(a, FAM);
    const g: GrantB64 = { wrapped: toBase64(wrapped), keyVersion: 1, signature: toBase64(signature), granter: pub(a) };
    const r = await openGrant(a, FAM, g);
    if (!("key" in r)) throw new Error("expected key");
    expect(fromUtf8(await open(r.key, await seal(vaultKey, utf8("x"), "t"), "t"))).toBe("x");
    await expect(crypto.subtle.exportKey("raw", r.key)).rejects.toThrow();
  }, 30_000);

  it("granter-signed → confirm → endorse → self-signed; every tampered field / wrong signer / replay is refused", async () => {
    const a = await user("a"), b = await user("b"), evil = await user("a"); // evil claims a's userId
    const own = await newVaultKey(a, FAM);
    const aGrant: GrantB64 = { wrapped: toBase64(own.wrapped), keyVersion: 1, signature: toBase64(own.signature), granter: pub(a) };
    const forB = await grantVaultKey(a, FAM, aGrant, b.publicKey);
    const g: GrantB64 = { wrapped: toBase64(forB.wrapped), keyVersion: 1, signature: toBase64(forB.signature), granter: pub(a) };

    const r = await openGrant(b, FAM, g);
    expect("confirm" in r && r.confirm?.userId).toBe("a"); // never a key before the user confirms
    const mine = await endorseGrant(b, FAM, g);
    const endorsed = { ...g, signature: toBase64(mine) };
    const ok = await openGrant(b, FAM, endorsed);
    expect("key" in ok).toBe(true);
    expect(ok.pin).toBe(r.pin);

    const bad = async (x: GrantB64, fam = FAM, who = b) => {
      await expect(openGrant(who, fam, x)).rejects.toBeInstanceOf(GrantError);
    };
    // server plants its own key for b, "signed" by a fake key under a's name (swapped signer)
    const planted = await newVaultKey({ ...evil, publicKey: b.publicKey, userId: "a" }, FAM).catch(() => null);
    expect(planted).not.toBeNull();
    const plantedG: GrantB64 = { wrapped: toBase64(planted!.wrapped), keyVersion: 1, signature: toBase64(planted!.signature), granter: pub(a) };
    await bad(plantedG); // a's real signing key doesn't verify
    // …and with the fake key shown as a's: verifies, but only as a confirm whose fingerprint differs from a's real one
    const fake = await openGrant(b, FAM, { ...plantedG, granter: { ...pub(evil), userId: "a" } });
    expect("confirm" in fake).toBe(true);
    expect(await fingerprint(evil.publicKey, evil.signingPublicKey)).not.toBe(await fingerprint(a.publicKey, a.signingPublicKey));
    // swapped wrapped key under a valid signature
    await bad({ ...g, wrapped: plantedG.wrapped });
    await bad({ ...endorsed, wrapped: plantedG.wrapped });
    // tampered signature bytes / truncated
    const sig = fromBase64(g.signature!); sig[10]! ^= 1;
    await bad({ ...g, signature: toBase64(sig) });
    await bad({ ...g, signature: toBase64(sig.subarray(0, 63)) });
    // granter id changed (signature covers signerId)
    await bad({ ...g, granter: { ...pub(a), userId: "c" } });
    await bad({ ...g, granter: null });
    // replay to another family / key version (OAEP label and signature both bind them)
    await bad(g, FAM2);
    await bad({ ...g, keyVersion: 2 });
    await bad({ ...endorsed, keyVersion: 2 });
    // b's endorsed grant served to a (different recipient)
    await bad(endorsed, FAM, a);
    // a self-signed-by-someone-else row can't masquerade as self-signed: granter == me is refused
    await bad({ ...g, granter: pub(b) });
  }, 60_000);

  it("grantMessage encodes every field (no field can change without changing the signed bytes)", async () => {
    const base = { familyId: FAM, keyVersion: 1, recipientSpki: utf8("spki"), wrapped: utf8("w"), signerId: "a" };
    const m = toBase64(await grantMessage(base));
    for (const v of [
      { familyId: FAM2 }, { keyVersion: 2 }, { recipientSpki: utf8("spkj") }, { wrapped: utf8("x") }, { signerId: "b" },
      { familyId: FAM + "a", signerId: "" }, // length prefixes: shifting bytes between fields changes the encoding
    ]) expect(toBase64(await grantMessage({ ...base, ...v }))).not.toBe(m);
    await expect(grantMessage({ ...base, keyVersion: 0 })).rejects.toThrow();
    await expect(grantMessage({ ...base, keyVersion: 1.5 })).rejects.toThrow();
  });

  it("cannot re-grant from an unendorsed grant (no laundering a planted key with my signature)", async () => {
    const a = await user("a"), b = await user("b"), c = await user("c");
    const own = await newVaultKey(a, FAM);
    const forB = await grantVaultKey(a, FAM, { wrapped: toBase64(own.wrapped), keyVersion: 1, signature: toBase64(own.signature), granter: pub(a) }, b.publicKey);
    const g: GrantB64 = { wrapped: toBase64(forB.wrapped), keyVersion: 1, signature: toBase64(forB.signature), granter: pub(a) };
    await expect(grantVaultKey(b, FAM, g, c.publicKey)).rejects.toBeInstanceOf(GrantError);
    await expect(grantVaultKey(b, FAM, { ...g, signature: null }, c.publicKey)).rejects.toBeInstanceOf(GrantError);
  }, 60_000);

  it("legacy unsigned: confirm before cutoff, refused after; device pin refuses a swapped key even if self-signed", async () => {
    const a = await user("a", true), b = await user("b");
    const own = await newVaultKey(a, FAM);
    const legacy: GrantB64 = { wrapped: toBase64(own.wrapped), keyVersion: 1, signature: null, granter: pub(a) };
    const before = LEGACY_UNSIGNED_UNTIL - 1, after = LEGACY_UNSIGNED_UNTIL;
    const r = await openGrant(a, FAM, legacy, null, before);
    expect("confirm" in r && r.confirm).toBeNull();
    await expect(openGrant(a, FAM, legacy, null, after)).rejects.toMatchObject({ code: "UNSIGNED" });
    await expect(endorseGrant(a, FAM, legacy, null, after)).rejects.toMatchObject({ code: "UNSIGNED" });
    const sig = await endorseGrant(a, FAM, legacy, null, before);
    const ok = await openGrant(a, FAM, { ...legacy, signature: toBase64(sig) }, r.pin, after);
    expect("key" in ok).toBe(true);
    // server strips the signature again on a pinned device → downgrade refused, no legacy prompt
    await expect(openGrant(a, FAM, legacy, r.pin, before)).rejects.toMatchObject({ code: "UNSIGNED" });
    // a different (server-planted) key, even one I was tricked into self-signing elsewhere, fails this device's pin
    const other = await newVaultKey(a, FAM);
    const otherG = { wrapped: toBase64(other.wrapped), keyVersion: 1, signature: toBase64(other.signature), granter: pub(a) };
    await expect(openGrant(a, FAM, otherG, r.pin)).rejects.toMatchObject({ code: "BAD" });
    await expect(openGrant(a, FAM, otherG, null)).resolves.toHaveProperty("key"); // no pin → own signature decides
    // a Phase-14 user (signing key from setup) never gets the legacy prompt: unsigned = attack (ii), refused
    const forB = await grantVaultKey(a, FAM, { ...otherG }, b.publicKey);
    await expect(openGrant(b, FAM, { wrapped: toBase64(forB.wrapped), keyVersion: 1, signature: null, granter: pub(a) }, null, before))
      .rejects.toMatchObject({ code: "UNSIGNED" });
  }, 60_000);

  it("fingerprint v2: 8 groups of 4, deterministic, covers both keys", async () => {
    const a = await user("a"), b = await user("b");
    const f = await fingerprint(a.publicKey, a.signingPublicKey);
    expect(f).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/);
    expect(await fingerprint(a.publicKey, a.signingPublicKey)).toBe(f);
    expect(await fingerprint(a.publicKey, b.signingPublicKey)).not.toBe(f);
    expect(await fingerprint(b.publicKey, a.signingPublicKey)).not.toBe(f);
  }, 30_000);
});
