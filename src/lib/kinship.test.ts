import { describe, expect, it } from "vitest";
import { kinship } from "./kinship";
import { graph, type PersonNode } from "./person";
import { relationLabel, isSelfRelation } from "./masters";

const id = (c: string) => `00000000-0000-4000-8000-00000000000${c}`;
const [ME, DAD, MOM, GPA, BRO, UNC, COU, SON, WIFE, FIL, NEPH, SIL, DIL, X] = "0123456789abcd".split("").map(id) as string[] as [string, string, string, string, string, string, string, string, string, string, string, string, string, string];
const n = (i: string, parents?: string[], spouses?: string[]): PersonNode => ({ id: i, deleted: false, p: { parents, spouses } });
const g = graph([
  n(ME, [DAD, MOM], [WIFE]), n(DAD, [GPA]), n(MOM), n(GPA), n(BRO, [DAD, MOM]), n(UNC, [GPA]), n(COU, [UNC]), n(SON, [ME, WIFE]),
  n(WIFE), n(FIL), n(NEPH, [BRO]), n(SIL, [FIL]), n(DIL), n(X),
].map((x) => (x.id === WIFE ? { ...x, p: { parents: [FIL] } } : x)));
const gSon = graph([n(ME, [DAD, MOM], [WIFE]), n(DAD), n(MOM), n(WIFE, [FIL]), n(FIL), n(SON, [ME, WIFE]), n(DIL, undefined, [SON]), n(SIL, [FIL])]);

describe("kinship", () => {
  it("direct links, gender-aware", () => {
    expect(kinship(g, ME, ME)).toBe("self");
    expect(kinship(g, ME, DAD, "m")).toBe("father");
    expect(kinship(g, ME, MOM, "f")).toBe("mother");
    expect(kinship(g, ME, MOM)).toBe("parent");
    expect(kinship(g, ME, SON, "m")).toBe("son");
    expect(kinship(g, ME, SON)).toBe("child");
    expect(kinship(g, ME, WIFE, "f")).toBe("wife");
    expect(kinship(g, ME, WIFE)).toBe("spouse");
    expect(kinship(g, ME, BRO)).toBe("sibling");
  });
  it("extended", () => {
    expect(kinship(g, ME, GPA, "m")).toBe("grandfather");
    expect(kinship(g, GPA, ME)).toBe("grandchild");
    expect(kinship(g, ME, UNC, "m")).toBe("uncle");
    expect(kinship(g, ME, UNC, "f")).toBe("aunt");
    expect(kinship(g, ME, NEPH)).toBe("nephewNiece");
    expect(kinship(g, ME, COU)).toBe("cousin");
  });
  it("in-laws", () => {
    expect(kinship(g, ME, FIL, "m")).toBe("parentInLaw");
    expect(kinship(gSon, ME, DIL)).toBe("childInLaw");
    expect(kinship(g, ME, SIL)).toBe("siblingInLaw");
    expect(kinship(g, WIFE, ME)).toBe("spouse");
  });
  it("unrelated or unknown", () => {
    expect(kinship(g, ME, X)).toBeNull();
    expect(kinship(g, ME, "missing")).toBeNull();
  });
});

describe("labels", () => {
  it("maps to master terms in both locales", () => {
    expect(relationLabel("father", "id")).toBe("Ayah");
    expect(relationLabel("mother", "en")).toBe("Mother");
    expect(relationLabel("uncle", "id")).toBe("Paman");
    expect(relationLabel("sibling", "id", true)).toBe("Kakak");
    expect(relationLabel("sibling", "en", false)).toBe("Younger sibling");
    expect(relationLabel("parent", "en")).toBe("Father/Mother");
  });
  it("self term in either locale", () => {
    expect(isSelfRelation(" diri sendiri ")).toBe(true);
    expect(isSelfRelation("Myself")).toBe(true);
    expect(isSelfRelation("Ayah")).toBe(false);
    expect(isSelfRelation(undefined)).toBe(false);
  });
});
