import type { Graph } from "@/lib/person";

export type Kin =
  | "self" | "father" | "mother" | "parent" | "son" | "daughter" | "child" | "husband" | "wife" | "spouse" | "sibling"
  | "grandfather" | "grandmother" | "grandparent" | "grandchild" | "uncle" | "aunt" | "uncleAunt" | "nephewNiece" | "cousin"
  | "parentInLaw" | "childInLaw" | "siblingInLaw";

type G = Pick<Graph, "parents" | "children" | "spouses">;

/**
 * What `toId` is to `fromId` (the reference person), from blood/marriage links only. `gender` = gender of `toId`.
 * First match wins in the order below; null when unrelated or too distant (great-grandparents, second cousins...).
 */
export function kinship(g: G, fromId: string, toId: string, gender?: "m" | "f" | "x"): Kin | null {
  const L = (m: Map<string, string[]>, id: string) => m.get(id) ?? [];
  const sibs = (id: string) => [...new Set(L(g.parents, id).flatMap((p) => L(g.children, p)))].filter((x) => x !== id);
  const by = (m?: Kin, f?: Kin, n?: Kin): Kin => (gender === "m" && m) || (gender === "f" && f) || (n as Kin);
  if (fromId === toId) return "self";
  const parents = L(g.parents, fromId), kids = L(g.children, fromId), spouse = L(g.spouses, fromId);
  if (parents.includes(toId)) return by("father", "mother", "parent");
  if (kids.includes(toId)) return by("son", "daughter", "child");
  if (spouse.includes(toId)) return by("husband", "wife", "spouse");
  if (sibs(fromId).includes(toId)) return "sibling";
  if (parents.some((p) => L(g.parents, p).includes(toId))) return by("grandfather", "grandmother", "grandparent");
  if (kids.some((c) => L(g.children, c).includes(toId))) return "grandchild";
  const auntsUncles = parents.flatMap(sibs);
  if (auntsUncles.some((u) => u === toId || L(g.spouses, u).includes(toId))) return by("uncle", "aunt", "uncleAunt");
  if (sibs(fromId).some((s) => L(g.children, s).includes(toId))) return "nephewNiece";
  if (auntsUncles.some((u) => L(g.children, u).includes(toId))) return "cousin";
  if (spouse.some((s) => L(g.parents, s).includes(toId))) return "parentInLaw";
  if (kids.some((c) => L(g.spouses, c).includes(toId))) return "childInLaw";
  if (spouse.some((s) => sibs(s).includes(toId)) || sibs(fromId).some((s) => L(g.spouses, s).includes(toId))) return "siblingInLaw";
  return null;
}
