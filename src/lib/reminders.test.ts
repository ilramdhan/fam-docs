import { describe, expect, it } from "vitest";
import { addDays, daysLeft, DEFAULT_REMINDER_DAYS, digestEmail, threshold } from "./reminders";

describe("daysLeft", () => {
  it("counts whole UTC days", () => {
    expect(daysLeft("2026-12-01", "2026-11-29")).toBe(2);
    expect(daysLeft("2026-11-29", "2026-11-29")).toBe(0);
    expect(daysLeft("2026-11-28", "2026-11-29")).toBe(-1);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("threshold", () => {
  const d = DEFAULT_REMINDER_DAYS;
  it("exact step", () => {
    expect(threshold(30, d)).toBe(30);
    expect(threshold(0, d)).toBe(0);
  });
  it("catch-up: in-between days map to the step the user is in", () => {
    expect(threshold(5, d)).toBe(7);
    expect(threshold(60, d)).toBe(90);
    expect(threshold(2, d)).toBe(7);
  });
  it("nothing due when expired, too far out, or no steps", () => {
    expect(threshold(-1, d)).toBeNull();
    expect(threshold(91, d)).toBeNull();
    expect(threshold(3, [])).toBeNull();
  });
  it("order of configured days does not matter", () => expect(threshold(10, [1, 90, 14, 30])).toBe(14));
});

describe("digestEmail", () => {
  const items = [
    { category: "sim" as const, expiresAt: "2026-12-12" },
    { category: "sim" as const, expiresAt: "2026-12-12" },
    { category: "passport" as const, expiresAt: "2026-12-01" },
  ];
  it("groups by category + date, sorted by date, localized", () => {
    const e = digestEmail("en", items, "https://x.test");
    expect(e.subject).toBe("FamDocs: 3 documents expiring soon");
    expect(e.text).toContain("- 1 Passport document, expires 1 Dec 2026\n- 2 Driving licence (SIM) documents, expires 12 Dec 2026");
    expect(e.text).toContain("https://x.test");
    const i = digestEmail("id", items, "https://x.test");
    expect(i.text).toContain("2 dokumen");
    expect(i.text).toContain("Des 2026");
  });
  it("unknown locale falls back to id", () => expect(digestEmail("fr", items, "u").subject).toContain("dokumen"));
});
