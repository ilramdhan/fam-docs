import { GENDERS, graph, profileSchema, type Profile } from "@/lib/person";

/** GEDCOM 5.5.1 subset: INDI (NAME, SEX, BIRT DATE/PLAC, DEAT DATE, NOTE) and FAM (HUSB, WIFE, CHIL). No photos, no relation text. */
export const GEDCOM_MAX_BYTES = 1024 * 1024;
export const GEDCOM_MAX_PEOPLE = 500;

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const toGed = (iso: string) => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const fromGed = (s: string): string | undefined => {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/.exec(s.trim());
  const mi = m ? MON.indexOf(m[2]!.toUpperCase()) : -1;
  if (!m || mi < 0) return undefined;
  const iso = `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso ? undefined : iso;
};

/** One value possibly multi-line / long → `level TAG first` + CONT (newline) / CONC (>200 chars) continuation lines. */
function emit(out: string[], level: number, tag: string, value: string) {
  value.split(/\r?\n/).forEach((line, i) => {
    const chunks = line.match(/[\s\S]{1,200}/g) ?? [""];
    chunks.forEach((c, j) => out.push(i === 0 && j === 0 ? `${level} ${tag} ${c}`.trimEnd() : `${level + 1} ${i > 0 && j === 0 ? "CONT" : "CONC"} ${c}`.trimEnd()));
  });
}

export function exportGedcom(people: { id: string; p: Profile | null }[]): string {
  const live = people.filter((x): x is { id: string; p: Profile } => !!x.p);
  const ref = new Map(live.map((x, i) => [x.id, `@I${i + 1}@`]));
  const g = graph(live.map((x) => ({ id: x.id, deleted: false, p: x.p })));
  const sex = new Map(live.map((x) => [x.id, x.p.gender]));
  // One FAM per distinct parent set / couple.
  const fams = new Map<string, { members: string[]; kids: string[] }>();
  const fam = (members: string[]) => {
    const m = [...members].sort((a, b) => +(sex.get(a) === "f") - +(sex.get(b) === "f")); // males first → HUSB
    const k = [...members].sort().join("|");
    return fams.get(k) ?? (fams.set(k, { members: m, kids: [] }), fams.get(k)!);
  };
  for (const x of live) {
    const ps = g.parents.get(x.id) ?? [];
    if (ps.length) fam(ps).kids.push(x.id);
    for (const s of g.spouses.get(x.id) ?? []) if (x.id < s) fam([x.id, s]);
  }
  const out = ["0 HEAD", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", "1 SOUR FamDocs"];
  for (const x of live) {
    const p = x.p, r = ref.get(x.id)!;
    out.push(`0 ${r} INDI`);
    emit(out, 1, "NAME", p.name.replace(/\//g, " "));
    if (p.gender) out.push(`1 SEX ${p.gender.toUpperCase()}`);
    if (p.birthDate || p.birthPlace) { out.push("1 BIRT"); if (p.birthDate) out.push(`2 DATE ${toGed(p.birthDate)}`); if (p.birthPlace) emit(out, 2, "PLAC", p.birthPlace); }
    if (p.deathDate) out.push("1 DEAT", `2 DATE ${toGed(p.deathDate)}`);
    if (p.notes) emit(out, 1, "NOTE", p.notes);
  }
  [...fams.values()].forEach((f, i) => {
    out.push(`0 @F${i + 1}@ FAM`);
    const [a, b] = f.members;
    const aTag = a && sex.get(a) === "f" ? "WIFE" : "HUSB";
    if (a) out.push(`1 ${aTag} ${ref.get(a)}`);
    if (b) out.push(`1 ${aTag === "HUSB" ? "WIFE" : "HUSB"} ${ref.get(b)}`);
    for (const c of f.kids) out.push(`1 CHIL ${ref.get(c)}`);
  });
  out.push("0 TRLR");
  return out.join("\r\n") + "\r\n";
}

type Node = { tag: string; value: string; xref?: string; kids: Node[] };
export type GedcomImport = { people: { id: string; profile: Profile }[]; skipped: number };
export class GedcomError extends Error { constructor(public code: "TOO_BIG" | "TOO_MANY" | "EMPTY") { super(code); } }

function parseTree(text: string): Node[] {
  const roots: Node[] = [], stack: Node[] = [];
  for (const raw of text.replace(/^﻿/, "").split(/\r\n|\r|\n/)) {
    const m = /^\s*(\d+)\s+(?:(@[^@\s]+@)\s+)?([A-Za-z_0-9]+)(?:\s(.*))?$/.exec(raw);
    if (!m) continue;
    const lvl = +m[1]!, n: Node = { tag: m[3]!.toUpperCase(), value: m[4] ?? "", xref: m[2], kids: [] };
    if (lvl > stack.length) continue; // malformed jump: ignore
    stack.length = lvl;
    (lvl === 0 ? roots : stack[lvl - 1]!.kids).push(n);
    stack.push(n);
  }
  return roots;
}

/** Value of a node joined with its CONT/CONC children. */
const full = (n: Node) => n.kids.reduce((s, k) => (k.tag === "CONT" ? `${s}\n${k.value}` : k.tag === "CONC" ? s + k.value : s), n.value);
const sub = (n: Node, tag: string) => n.kids.find((k) => k.tag === tag);

/** Never throws on content; throws GedcomError on size/people caps. Unknown tags ignored; invalid profiles skipped and counted. */
export function importGedcom(text: string): GedcomImport {
  if (new TextEncoder().encode(text).length > GEDCOM_MAX_BYTES) throw new GedcomError("TOO_BIG");
  const roots = parseTree(text);
  const indis = roots.filter((n) => n.tag === "INDI" && n.xref);
  if (!indis.length) throw new GedcomError("EMPTY");
  if (indis.length > GEDCOM_MAX_PEOPLE) throw new GedcomError("TOO_MANY");
  const idOf = new Map(indis.map((n) => [n.xref!, crypto.randomUUID()]));
  const links = new Map<string, { parents: string[]; spouses: string[] }>([...idOf.values()].map((v) => [v, { parents: [], spouses: [] }]));
  for (const f of roots.filter((n) => n.tag === "FAM")) {
    const get = (t: string) => f.kids.filter((k) => k.tag === t).map((k) => idOf.get(k.value.trim())).filter((x): x is string => !!x);
    const [h] = get("HUSB"), [w] = get("WIFE");
    if (h && w && h !== w) links.get(h)!.spouses.push(w);
    for (const c of get("CHIL")) for (const p of [h, w]) if (p && p !== c) links.get(c)!.parents.push(p);
  }
  const people: GedcomImport["people"] = [];
  let skipped = 0;
  for (const n of indis) {
    const id = idOf.get(n.xref!)!, l = links.get(id)!;
    const name = full(sub(n, "NAME") ?? n).replace(/\//g, " ").replace(/\s+/g, " ").trim();
    const sx = sub(n, "SEX")?.value.trim().toLowerCase();
    const birt = sub(n, "BIRT"), deat = sub(n, "DEAT"), note = sub(n, "NOTE");
    const r = profileSchema.safeParse({
      name: sub(n, "NAME") ? name : "",
      gender: (GENDERS as readonly string[]).includes(sx ?? "") ? sx : undefined,
      birthDate: birt && sub(birt, "DATE") ? fromGed(sub(birt, "DATE")!.value) : undefined,
      birthPlace: birt && sub(birt, "PLAC") ? full(sub(birt, "PLAC")!).trim().slice(0, 100) || undefined : undefined,
      deathDate: deat && sub(deat, "DATE") ? fromGed(sub(deat, "DATE")!.value) : undefined,
      notes: note ? full(note).trim().slice(0, 1000) || undefined : undefined,
      parents: [...new Set(l.parents)].slice(0, 2), spouses: [...new Set(l.spouses)].slice(0, 4),
    });
    if (r.success) people.push({ id, profile: r.data }); else skipped++;
  }
  // Drop links to skipped people, then re-validate (empty arrays are fine).
  const kept = new Set(people.map((x) => x.id));
  for (const x of people) {
    const p = x.profile;
    p.parents = p.parents?.filter((i) => kept.has(i)); p.spouses = p.spouses?.filter((i) => kept.has(i));
    if (!p.parents?.length) delete p.parents;
    if (!p.spouses?.length) delete p.spouses;
  }
  return { people, skipped };
}
