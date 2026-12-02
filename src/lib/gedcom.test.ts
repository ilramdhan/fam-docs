import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeGedcom, exportGedcom, GedcomError, GEDCOM_MAX_PEOPLE, importGedcom } from "./gedcom";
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
  it("refuses non-UTF-8 bytes instead of mojibake", () => {
    expect(() => decodeGedcom(fixture("ansel.ged"))).toThrow(/ENCODING/);
    expect(() => decodeGedcom(new Uint8Array([0x30, 0x20, 0x48, 0x45, 0x41, 0x44, 0x0a, 0xe9]))).toThrow(/ENCODING/); // latin-1 é
    const ascii = new TextEncoder().encode("0 HEAD\n1 CHAR ANSEL\n0 @I1@ INDI\n1 NAME Al /B/\n");
    expect(importGedcom(ascii).people[0]!.profile.name).toBe("Al B"); // ANSEL declared but pure ASCII = identical bytes
  });
});

const fixture = (f: string) => new Uint8Array(readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url)));
const byName = (r: ReturnType<typeof importGedcom>) => (n: string) => r.people.find((x) => x.profile.name === n)!;

describe("gedcom fixtures", () => {
  it("Gramps 5: NOTE pointer + CONC/CONT, approximate dates kept in notes, GIVN/SURN-only name, multiple FAMS, one-parent FAM", () => {
    const r = importGedcom(fixture("gramps5.ged"));
    expect(r.skipped).toBe(0);
    expect(r.people).toHaveLength(6);
    const by = byName(r);
    expect(by("Hendrik Wijaya").profile).toEqual({
      name: "Hendrik Wijaya", gender: "m", birthDate: "1931-08-14", birthPlace: "Semarang, Jawa Tengah",
      notes: "Served as a teacher in Semarang for thirty years.\nRetired to Salatiga.\n\nWafat: ABT 2001",
      spouses: [by("Sri Lestari").id, by("Maria Gonçalves").id],
    });
    expect(by("Sri Lestari").profile).toMatchObject({ gender: "f", notes: "Lahir: MAR 1935" });
    expect(by("Sri Lestari").profile.birthDate).toBeUndefined();
    expect(by("Maria Gonçalves").profile.notes).toBe("Lahir: BET 1940 AND 1945");
    expect(by("Budi Wijaya").profile).toMatchObject({ birthDate: "1960-02-01", parents: [by("Hendrik Wijaya").id, by("Sri Lestari").id] });
    expect(by("Ana Wijaya").profile).toMatchObject({ notes: "Lahir: 1965", parents: [by("Hendrik Wijaya").id, by("Maria Gonçalves").id] });
    expect(by("Ketut Arsa").profile).toEqual({ name: "Ketut Arsa", parents: [by("Ana Wijaya").id] }); // SEX U dropped, WIFE-only FAM
  });

  it("Ancestry: BOM + CRLF, mixed-case months, _UID/OBJE/SOUR ignored, BEF/AFT kept, invalid day kept as note", () => {
    const bytes = fixture("ancestry.ged");
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const r = importGedcom(bytes, { birth: "Born", death: "Died" });
    expect(r.skipped).toBe(0);
    const by = byName(r);
    expect(by("John Doe").profile).toEqual({
      name: "John Doe", gender: "m", birthDate: "1950-03-03", birthPlace: "Boston, Suffolk, Massachusetts, USA",
      notes: "John was the eldest of four children and moved west after the war, where he worked as a carpenter.\nHe loved fishing.\n\nDied: BEF 2020",
      spouses: [by("Jane Smith").id],
    });
    expect(by("Jane Smith").profile.notes).toBe("Born: AFT 1952");
    expect(by("Mary Ann Doe").profile).toMatchObject({ birthDate: "1980-02-29", deathDate: "2020-01-01", parents: [by("John Doe").id, by("Jane Smith").id] });
    expect(by("Unknown Doe").profile).toMatchObject({ notes: "Born: 31 Feb 1981" });
    expect(by("Unknown Doe").profile.birthDate).toBeUndefined();
  });

  it("drops the date note when it would push notes past 1000 chars", () => {
    const long = "x".repeat(995);
    const r = importGedcom(`0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 DATE ABT 1950\n1 NOTE ${long}\n`);
    expect(r.people[0]!.profile.notes).toBe(long);
  });
});
