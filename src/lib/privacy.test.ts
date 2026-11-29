import { describe, expect, it } from "vitest";
import { deletionPlan, exportFilename } from "./privacy";

const me = "u1";
const fam = (familyId: string, ...rows: [string, "owner" | "admin" | "editor" | "viewer", ("active" | "pending_key")?][]) =>
  ({ familyId, rows: rows.map(([userId, role, status = "active"]) => ({ userId, role, status })) });

describe("deletionPlan", () => {
  it("sole member → purge (any role/status)", () => {
    expect(deletionPlan(me, [fam("a", [me, "owner"]), fam("b", [me, "viewer", "pending_key"])])).toEqual({ purge: ["a", "b"], leave: [], blocked: [] });
  });
  it("last active owner with others → blocked", () => {
    expect(deletionPlan(me, [fam("a", [me, "owner"], ["u2", "admin"])]).blocked).toEqual(["a"]);
    expect(deletionPlan(me, [fam("a", [me, "owner"], ["u2", "owner", "pending_key"])]).blocked).toEqual(["a"]);
  });
  it("second active owner, non-owner, or pending owner → leave", () => {
    expect(deletionPlan(me, [
      fam("a", [me, "owner"], ["u2", "owner"]), fam("b", [me, "viewer"], ["u2", "owner"]), fam("c", [me, "owner", "pending_key"], ["u2", "owner"]),
    ])).toEqual({ purge: [], leave: ["a", "b", "c"], blocked: [] });
  });
  it("ignores families without the user", () => {
    expect(deletionPlan(me, [fam("a", ["u2", "owner"])])).toEqual({ purge: [], leave: [], blocked: [] });
  });
});

it("exportFilename uses the UTC date", () => {
  expect(exportFilename(new Date("2026-11-29T23:59:59Z"))).toBe("famdocs-export-2026-11-29.json");
});
