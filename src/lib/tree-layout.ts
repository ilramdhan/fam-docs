import dagre from "@dagrejs/dagre";
import { graph, type PersonNode } from "./person";

export const NODE_W = 176;
export const NODE_H = 72;
export type TreeNode = { id: string; type: "person" | "union"; position: { x: number; y: number }; width: number; height: number; data: { personId?: string } };
export type TreeEdge = { id: string; source: string; target: string };

/**
 * Pure layout: people → React Flow nodes/edges. Each parent set (and each spouse pair) gets a zero-size "union" node:
 * parent → union → child. Spouses both point at the same union, so dagre ranks them together.
 */
export function layoutTree(people: PersonNode[]): { nodes: TreeNode[]; edges: TreeEdge[] } {
  const g = graph(people);
  const ids = [...g.parents.keys()].sort();
  const unions = new Map<string, string[]>(); // key → sorted parent ids
  const addUnion = (ps: string[]) => { const s = [...ps].sort(); unions.set(s.join("+"), s); };
  for (const id of ids) {
    const ps = g.parents.get(id)!;
    if (ps.length) addUnion(ps);
    for (const s of g.spouses.get(id)!) addUnion([id, s]);
  }
  const d = new dagre.graphlib.Graph();
  d.setGraph({ rankdir: "TB", nodesep: 32, ranksep: 64 });
  d.setDefaultEdgeLabel(() => ({}));
  for (const id of ids) d.setNode(id, { width: NODE_W, height: NODE_H });
  const edges: TreeEdge[] = [];
  const link = (source: string, target: string) => { d.setEdge(source, target); edges.push({ id: `${source}>${target}`, source, target }); };
  for (const [key, ps] of [...unions].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const u = `u:${key}`;
    d.setNode(u, { width: 1, height: 1 });
    for (const p of ps) link(p, u);
  }
  for (const id of ids) {
    const ps = g.parents.get(id)!;
    if (ps.length) link(`u:${[...ps].sort().join("+")}`, id);
  }
  dagre.layout(d);
  // dagre only minimises crossings, so a couple can end up split by a sibling. Per rank, pull each spouse next to its
  // partner (reusing the same x slots), then centre every union under its parents.
  const xs = new Map<string, number>();
  const ranks = new Map<number, string[]>();
  for (const id of ids) ranks.set(d.node(id).y, [...(ranks.get(d.node(id).y) ?? []), id]);
  for (const row of ranks.values()) {
    const slots = row.map((id) => d.node(id).x).sort((a, b) => a - b);
    const order: string[] = [], seen = new Set<string>();
    const place = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id); order.push(id);
      for (const s of g.spouses.get(id)!) if (row.includes(s)) place(s);
    };
    for (const id of [...row].sort((a, b) => d.node(a).x - d.node(b).x)) place(id);
    order.forEach((id, i) => xs.set(id, slots[i]!));
  }
  for (const [key, ps] of unions) d.node(`u:${key}`).x = ps.reduce((a, q) => a + (xs.get(q) ?? d.node(q).x), 0) / ps.length;
  const nodes = [...ids, ...[...unions.keys()].map((k) => `u:${k}`)].map((id): TreeNode => {
    const n = d.node(id);
    const person = !id.startsWith("u:");
    const w = person ? NODE_W : 1, h = person ? NODE_H : 1;
    return { id, type: person ? "person" : "union", position: { x: (xs.get(id) ?? n.x) - w / 2, y: n.y - h / 2 }, width: w, height: h, data: person ? { personId: id } : {} };
  });
  return { nodes, edges };
}

/** "1950 – 2020", "b. 1950" style range from ISO dates; "" when unknown. */
export function years(p: { birthDate?: string; deathDate?: string } | null | undefined): string {
  const b = p?.birthDate?.slice(0, 4), d = p?.deathDate?.slice(0, 4);
  return b && d ? `${b} – ${d}` : b ? `${b} –` : d ? `– ${d}` : "";
}
