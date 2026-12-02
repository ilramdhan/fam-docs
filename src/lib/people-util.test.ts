import { describe, expect, it } from "vitest";
import { ageYears, duplicates } from "./people-util";

describe("ageYears", () => {
  it("counts whole years", () => {
    expect(ageYears("1990-05-10", "2020-05-09")).toBe(29);
    expect(ageYears("1990-05-10", "2020-05-10")).toBe(30);
  });
  it("leap day birthday", () => {
    expect(ageYears("2000-02-29", "2023-02-28")).toBe(22);
    expect(ageYears("2000-02-29", "2023-03-01")).toBe(23);
    expect(ageYears("2000-02-29", "2024-02-29")).toBe(24);
  });
  it("future birth is null", () => expect(ageYears("2030-01-01", "2020-01-01")).toBeNull());
});

describe("duplicates", () => {
  const ppl = [
    { id: "a", deleted: false, p: { name: "Budi  Santoso", birthDate: "1990-01-01" } },
    { id: "b", deleted: false, p: { name: "Ani" } },
    { id: "c", deleted: true, p: { name: "Ani" } },
    { id: "d", deleted: false, p: null },
  ];
  it("matches name case/space-insensitively with the same birth date", () => {
    expect(duplicates(ppl, "new", " budi santoso ", "1990-01-01").map((x) => x.id)).toEqual(["a"]);
    expect(duplicates(ppl, "new", "Budi Santoso", "1991-01-01")).toEqual([]);
    expect(duplicates(ppl, "new", "Budi Santoso")).toEqual([]);
  });
  it("name-only match when neither has a date; ignores self and deleted", () => {
    expect(duplicates(ppl, "new", "ANI").map((x) => x.id)).toEqual(["b"]);
    expect(duplicates(ppl, "b", "ani")).toEqual([]);
  });
});
