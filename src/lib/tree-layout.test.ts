import { describe, expect, it } from "vitest";
import { layoutTree, NODE_W } from "./tree-layout";

const [A, B, C, D, E, F] = ["a", "b", "c", "d", "e", "f"];
const n = (id: string, parents?: string[], spouses?: string[]) => ({ id, deleted: false, p: { parents, spouses } });
const pos = (r: ReturnType<typeof layoutTree>, id: string) => r.nodes.find((x) => x.id === id)!.position;

describe("layoutTree", () => {
  const ppl = [n(A, [], [B]), n(B), n(C, [A, B]), n(D, [A, B]), n(E, [], [F]), n(F)];
  it("parents rank above children", () => {
    const r = layoutTree(ppl);
    expect(pos(r, A).y).toBeLessThan(pos(r, C).y);
    expect(pos(r, B).y).toBe(pos(r, A).y);
    expect(pos(r, C).y).toBe(pos(r, D).y);
  });
  it("spouses share a rank and sit adjacent (also without children)", () => {
    const r = layoutTree(ppl);
    for (const [x, y] of [[A, B], [E, F]] as const) {
      expect(pos(r, x).y).toBe(pos(r, y).y);
      expect(Math.abs(pos(r, x).x - pos(r, y).x)).toBeLessThan(NODE_W + 64);
    }
  });
  it("positions an isolated person; one union per parent set", () => {
    const r = layoutTree([n("solo")]);
    expect(r.nodes).toHaveLength(1);
    expect(Number.isFinite(pos(r, "solo").x)).toBe(true);
    expect(layoutTree(ppl).nodes.filter((x) => x.type === "union")).toHaveLength(2);
  });
  it("is deterministic regardless of input order", () => {
    expect(layoutTree([...ppl].reverse())).toEqual(layoutTree(ppl));
  });
});

describe("layoutTree couples", () => {
  it("keeps spouses adjacent when a sibling would split them", () => {
    const ppl = [n("g1", [], ["g2"]), n("g2"), n("b", ["g1", "g2"], ["s"]), n("a", ["g1", "g2"], ["h"]), n("s"), n("h"), n("k1", ["b", "s"]), n("k2", ["a", "h"])];
    const r = layoutTree(ppl);
    const x = (id: string) => pos(r, id).x;
    const row = ["b", "a", "s", "h"].sort((p, q) => x(p) - x(q));
    for (const [p, q] of [["b", "s"], ["a", "h"]] as [string, string][]) expect(Math.abs(row.indexOf(p) - row.indexOf(q))).toBe(1);
  });
});
