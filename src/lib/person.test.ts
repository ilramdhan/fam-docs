import { describe, expect, it } from "vitest";
import { importAesKey } from "./crypto/file";
import { graph, openProfile, parseProfile, PHOTO_MAX, relationError, sealProfile, type PersonNode } from "./person";

const [A, B, C, D, E, X] = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`) as [string, string, string, string, string, string];
const n = (id: string, parents?: string[], spouses?: string[], deleted = false): PersonNode => ({ id, deleted, p: { parents, spouses } });

describe("parseProfile", () => {
  it("accepts v1 and strips unknown keys", () => {
    expect(parseProfile({ name: "Ann", birthDate: "1990-01-02", relation: "Mother", evil: 1 }))
      .toEqual({ name: "Ann", birthDate: "1990-01-02", relation: "Mother" });
  });
  it("rejects bad shapes", () => {
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile({ name: "" })).toBeNull();
    expect(parseProfile({ v: 3, name: "A" })).toBeNull();
    expect(parseProfile({ name: "A", birthDate: "2000-01-02", deathDate: "1999-01-01" })).toBeNull();
    expect(parseProfile({ name: "A", parents: [A, B, C] })).toBeNull();
    expect(parseProfile({ name: "A", parents: [A, A] })).toBeNull();
    expect(parseProfile({ name: "A", spouses: ["nope"] })).toBeNull();
  });
  it("photo: webp/jpeg data url only, size capped", () => {
    expect(parseProfile({ name: "A", photo: "data:image/webp;base64,AAAA" })?.photo).toBeDefined();
    expect(parseProfile({ name: "A", photo: "data:image/svg+xml;base64,PHN2Zz4=" })).toBeNull();
    expect(parseProfile({ name: "A", photo: "data:image/jpeg;base64,AA\"><script>" })).toBeNull();
    expect(parseProfile({ name: "A", photo: `data:image/jpeg;base64,${"A".repeat(PHOTO_MAX)}` })).toBeNull();
  });
  it("seal/open round-trip stamps v:2 and binds the id", async () => {
    const key = await importAesKey(new Uint8Array(32).fill(7));
    const b = await sealProfile(key, A, { name: "Ann", parents: [B] });
    expect(await openProfile(key, A, b)).toEqual({ v: 2, name: "Ann", parents: [B] });
    expect(await openProfile(key, B, b)).toBeNull();
  });
});

describe("relationError", () => {
  const fam = [n(A), n(B, [A]), n(C, [B]), n(D), n(E, [], [], true)];
  it("ok", () => expect(relationError(fam, B, { parents: [A, D], spouses: [] })).toBeNull());
  it("self", () => expect(relationError(fam, A, { parents: [A] })).toBe("SELF"));
  it("third parent", () => expect(relationError(fam, D, { parents: [A, B, C] })).toBe("MAX_PARENTS"));
  it("missing / deleted", () => {
    expect(relationError(fam, D, { parents: [X] })).toBe("MISSING");
    expect(relationError(fam, D, { spouses: [E] })).toBe("MISSING");
  });
  it("cycle A→B→A", () => expect(relationError(fam, A, { parents: [B] })).toBe("CYCLE"));
  it("cycle via grandchild", () => expect(relationError(fam, A, { parents: [C] })).toBe("CYCLE"));
  it("parent and spouse at once", () => {
    expect(relationError(fam, D, { parents: [A], spouses: [A] })).toBe("PARENT_SPOUSE");
    expect(relationError(fam, A, { spouses: [B] })).toBe("PARENT_SPOUSE");
  });
});

describe("graph", () => {
  it("drops deleted/unknown links, symmetric spouses, generations", () => {
    const g = graph([n(A, [], [D]), n(B, [A, D, E]), n(C, [B, X]), n(D), n(E, [], [A], true), { id: X + "f", deleted: false, p: null }]);
    expect(g.parents.get(B)).toEqual([A, D]);
    expect(g.parents.get(C)).toEqual([B]);
    expect(g.children.get(A)).toEqual([B]);
    expect(g.spouses.get(D)).toEqual([A]);
    expect(g.spouses.get(A)).toEqual([D]);
    expect(g.parents.has(E)).toBe(false);
    expect(Object.fromEntries(g.generations)).toEqual({ [A]: 0, [B]: 1, [C]: 2, [D]: 0, [X + "f"]: 0 });
  });
  it("married-in root takes partner's generation", () => {
    const g = graph([n(A), n(B, [A]), n(C, [], [B])]);
    expect(g.generations.get(C)).toBe(1);
  });
  it("survives a stored cycle", () => {
    const g = graph([n(A, [B]), n(B, [A])]);
    expect(g.generations.size).toBe(2);
  });
});
