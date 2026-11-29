import { describe, expect, it } from "vitest";
import { metaText, nextDay, parseFilter } from "./audit";

describe("audit filter", () => {
  it("keeps valid fields, drops invalid ones", () => {
    const f = parseFilter({ action: "doc.", actor: "nope", from: "2026-01-02", to: "2026-13-45", before: ["12", "x"] });
    expect(f).toEqual({ action: "doc.", from: "2026-01-02", before: "12" });
  });
  it("rejects injection-looking values", () => {
    expect(parseFilter({ action: "a' OR 1=1", before: "1;drop" })).toEqual({});
  });
  it("nextDay", () => expect(nextDay("2026-12-31")).toBe("2027-01-01"));
  it("metaText only small scalar objects", () => {
    expect(metaText({ role: "admin", n: 1 })).toBe("role=admin, n=1");
    expect(metaText({ a: { b: 1 } })).toBeNull();
    expect(metaText([1])).toBeNull();
    expect(metaText(null)).toBeNull();
  });
});
