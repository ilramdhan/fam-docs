import { describe, expect, it } from "vitest";
import { exportGedcom, GedcomError, GEDCOM_MAX_PEOPLE, importGedcom } from "./gedcom";
import { graph, type Profile } from "./person";

const id = (i: number) => `00000000-0000-4000-8000-00000000000${i}`;
const src = [
  { id: id(1), p: { name: "Budi Santoso", gender: "m", birthDate: "1960-02-29", birthPlace: "Klaten, Jawa Tengah", spouses: [id(2)], notes: "Baris 1\nBaris 2" } },
  { id: id(2), p: { name: "Siti", gender: "f", birthDate: "1962-12-01", deathDate: "2020-01-05" } },
  { id: id(3), p: { name: "Andi", gender: "m", parents: [id(1), id(2)] } },
  { id: id(4), p: { name: "Dewi", parents: [id(1)] } },
] as { id: string; p: Profile }[];

describe("gedcom", () => {
  it("round trips names, dates, notes and links", () => {
    const text = exportGedcom(src);
    expect(text).toContain("0 HEAD");
    const r = importGedcom(text);
    expect(r.skipped).toBe(0);
    const by = (n: string) => r.people.find((x) => x.profile.name === n)!;
    expect(by("Budi Santoso").profile).toMatchObject({ gender: "m", birthDate: "1960-02-29", birthPlace: "Klaten, Jawa Tengah", notes: "Baris 1\nBaris 2" });
    expect(by("Siti").profile.deathDate).toBe("2020-01-05");
    const g = graph(r.people.map((x) => ({ id: x.id, deleted: false, p: x.profile })));
    expect(g.parents.get(by("Andi").id)!.sort()).toEqual([by("Budi Santoso").id, by("Siti").id].sort());
    expect(g.parents.get(by("Dewi").id)).toEqual([by("Budi Santoso").id]);
    expect(g.spouses.get(by("Budi Santoso").id)).toEqual([by("Siti").id]);
  });
  it("ignores unknown tags, skips invalid people, drops their links", () => {
    const r = importGedcom([
      "0 HEAD", "0 @I1@ INDI", "1 NAME Ann /Lee/", "1 OCCU Cook", "1 BIRT", "2 DATE 3 MAR 1990", "2 SOUR x",
      "0 @I2@ INDI", "1 NAME Bad", "1 BIRT", "2 DATE 5 MAY 2000", "1 DEAT", "2 DATE 1 JAN 1999",
      "0 @I3@ INDI", "1 SEX M", "0 @F1@ FAM", "1 HUSB @I1@", "1 WIFE @I2@", "1 CHIL @I3@", "0 TRLR",
    ].join("\n"));
    expect(r.skipped).toBe(2); // I2 death<birth, I3 no name
    expect(r.people).toHaveLength(1);
    expect(r.people[0]!.profile).toEqual({ name: "Ann Lee", birthDate: "1990-03-03" });
  });
  it("enforces caps", () => {
    expect(() => importGedcom("0 HEAD\n")).toThrow(GedcomError);
    const many = Array.from({ length: GEDCOM_MAX_PEOPLE + 1 }, (_, i) => `0 @I${i}@ INDI\n1 NAME P${i}`).join("\n");
    expect(() => importGedcom(many)).toThrow(/TOO_MANY/);
    expect(() => importGedcom("x".repeat(1024 * 1024 + 1))).toThrow(/TOO_BIG/);
  });
});
