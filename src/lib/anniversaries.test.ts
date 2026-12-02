import { describe, expect, it } from "vitest";
import { anniversaryEmail, dueMonthDays, MONTH_DAY_RE, nextOccurrence, upcoming, wantedMonthDay } from "./anniversaries";

describe("anniversaries", () => {
  it("next occurrence, incl. 29 Feb and year wrap", () => {
    expect(nextOccurrence("12-05", "2026-12-02")).toBe("2026-12-05");
    expect(nextOccurrence("01-03", "2026-12-30")).toBe("2027-01-03");
    expect(nextOccurrence("02-29", "2027-02-01")).toBe("2027-02-28");
    expect(nextOccurrence("02-29", "2028-02-01")).toBe("2028-02-29");
    expect(nextOccurrence("12-02", "2026-12-02")).toBe("2026-12-02");
  });
  it("due month-days cover the window and 29 Feb in common years", () => {
    expect(dueMonthDays("2026-12-30", 3)).toEqual(["12-30", "12-31", "01-01", "01-02"]);
    expect(dueMonthDays("2027-02-27", 1)).toEqual(["02-27", "02-28", "02-29"]);
    expect(dueMonthDays("2028-02-27", 1)).toEqual(["02-27", "02-28"]);
    expect(dueMonthDays("2026-01-01", 7).every((m) => MONTH_DAY_RE.test(m))).toBe(true);
  });
  it("upcoming: living birthdays, death anniversaries, skips deleted/undecryptable", () => {
    const r = upcoming([
      { id: "a", p: { birthDate: "1990-12-10" } },
      { id: "b", p: { birthDate: "1930-12-03", deathDate: "2000-12-25" } },
      { id: "c", p: { birthDate: "1990-06-10" } },
      { id: "d", deleted: true, p: { birthDate: "1990-12-04" } },
      { id: "e", p: null },
    ], "2026-12-02");
    expect(r).toEqual([
      { id: "a", kind: "birthday", on: "2026-12-10", days: 8, years: 36 },
      { id: "b", kind: "death", on: "2026-12-25", days: 23, years: 26 },
    ]);
  });
  it("wanted month-day", () => {
    expect(wantedMonthDay({ birthDate: "1990-02-29" }, "birthday")).toBe("02-29");
    expect(wantedMonthDay({ birthDate: "1990-02-01", deathDate: "2001-03-04" }, "birthday")).toBeNull();
    expect(wantedMonthDay({ deathDate: "2001-03-04" }, "death")).toBe("03-04");
    expect(wantedMonthDay(null, "death")).toBeNull();
  });
  it("email carries no names or years", () => {
    const m = anniversaryEmail("en", [{ kind: "death", on: "2026-12-09", days: 7 }, { kind: "birthday", on: "2026-12-02", days: 0 }], "https://x/en");
    expect(m.subject).toBe("FamDocs: 2 upcoming family dates");
    expect(m.text).toContain("- A family member's birthday: today\n- A family member's death anniversary: in 7 days (9 Dec)");
    expect(m.text).not.toMatch(/19\d\d|20\d\d/);
    expect(anniversaryEmail("id", [{ kind: "birthday", on: "2026-12-09", days: 7 }], "u").text).toContain("Ulang tahun anggota keluarga: dalam 7 hari");
  });
});
