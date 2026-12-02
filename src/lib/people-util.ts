/** Whole years between ISO dates `from` and `to` (default today, local). Feb 29 birthdays count from Mar 1 in common years. null if `from` is after `to`. */
export function ageYears(from: string, to?: string): number | null {
  const t = to ?? new Date().toLocaleDateString("sv"); // sv = YYYY-MM-DD
  if (from > t) return null;
  let y = +t.slice(0, 4) - +from.slice(0, 4);
  if (t.slice(5) < from.slice(5)) y--;
  return y;
}

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Other live people with the same normalized name and the same birthDate (or both without one). */
export function duplicates<T extends { id: string; deleted: boolean; p: { name: string; birthDate?: string } | null }>(
  people: T[], selfId: string, name: string, birthDate?: string,
): T[] {
  const n = norm(name);
  if (!n) return [];
  return people.filter((x) => !x.deleted && x.p && x.id !== selfId && norm(x.p.name) === n && (x.p.birthDate || undefined) === (birthDate || undefined));
}
