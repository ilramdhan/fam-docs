import { z } from "zod";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { decryptJson, encryptJson } from "@/lib/crypto/file";

/** Data URL budget for the thumbnail (no SVG: only raster webp/jpeg can be rendered as <img src> safely and cheaply). */
export const PHOTO_MAX = 24 * 1024;
export const PHOTO_RE = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const GENDERS = ["m", "f", "x"] as const;

const ids = (max: number) => z.array(z.uuid()).max(max).refine((a) => new Set(a).size === a.length, "duplicate id");

/**
 * Decrypted person profile (vault key, purpose `person|<id>`). `v` absent = v1 ({name, birthDate?, relation?}).
 * Unknown keys are stripped. Links are single-writer: `parents` live only on the child; a spouse link lives on whichever
 * profile was edited, and readers take the union (see `graph`).
 */
export const profileSchema = z.object({
  v: z.literal(2).optional(),
  name: z.string().min(1).max(100),
  birthDate: z.iso.date().optional(),
  relation: z.string().max(50).optional(),
  gender: z.enum(GENDERS).optional(),
  deathDate: z.iso.date().optional(),
  birthPlace: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
  parents: ids(2).optional(),
  spouses: ids(4).optional(),
  photo: z.string().max(PHOTO_MAX).regex(PHOTO_RE).optional(),
}).refine((p) => !p.deathDate || !p.birthDate || p.deathDate >= p.birthDate, { path: ["deathDate"], message: "before birth" });

export type Profile = z.infer<typeof profileSchema>;

/** Anything that fails the schema (including future versions) is null, i.e. treated like an undecryptable profile. */
export const parseProfile = (x: unknown): Profile | null => {
  const r = profileSchema.safeParse(x);
  return r.success ? r.data : null;
};

const purpose = (id: string) => `person|${id}`;

/** Validates, stamps v:2 and seals; returns base64 ready for createPerson/updatePerson. Throws on an invalid profile. */
export async function sealProfile(key: CryptoKey, id: string, p: Profile): Promise<string> {
  const clean = profileSchema.parse({ ...p, v: 2 });
  return toBase64(await encryptJson(key, clean, purpose(id)));
}

/** null on wrong key/purpose/tampering or schema failure. */
export const openProfile = (key: CryptoKey, id: string, b64: string): Promise<Profile | null> =>
  decryptJson(key, fromBase64(b64), purpose(id)).then(parseProfile, () => null);

/** Minimal shape `relationError`/`graph` need; a decrypted Person satisfies it. */
export type PersonNode = { id: string; deleted: boolean; p: Pick<Profile, "parents" | "spouses"> | null };
export type RelationError = "SELF" | "MAX_PARENTS" | "MISSING" | "CYCLE" | "PARENT_SPOUSE";

export type Graph = {
  parents: Map<string, string[]>;
  children: Map<string, string[]>;
  /** Symmetric union of both sides' spouse links. */
  spouses: Map<string, string[]>;
  /** Longest path from a root (no known parents) = 0. Rootless spouses ("married in") take their partner's generation. */
  generations: Map<string, number>;
};

/** Links to deleted/unknown ids and to self are ignored; undecryptable people are nodes without outgoing links. */
export function graph(people: PersonNode[]): Graph {
  const live = new Set(people.filter((x) => !x.deleted).map((x) => x.id));
  const ok = (self: string) => (o: string) => o !== self && live.has(o);
  const parents = new Map<string, string[]>(), children = new Map<string, string[]>(), spouses = new Map<string, Set<string>>();
  for (const id of live) { parents.set(id, []); children.set(id, []); spouses.set(id, new Set()); }
  for (const x of people) {
    if (!live.has(x.id) || !x.p) continue;
    const ps = [...new Set(x.p.parents ?? [])].filter(ok(x.id)).slice(0, 2);
    parents.set(x.id, ps);
    for (const pid of ps) children.get(pid)!.push(x.id);
    for (const s of (x.p.spouses ?? []).filter(ok(x.id))) { spouses.get(x.id)!.add(s); spouses.get(s)!.add(x.id); }
  }
  const gens = (base: Map<string, number>) => {
    const memo = new Map<string, number>(), onPath = new Set<string>();
    const g = (id: string): number => {
      const m = memo.get(id);
      if (m !== undefined) return m;
      if (onPath.has(id)) return 0; // cycle in stored data (concurrent edits / hostile member): cut it, never loop
      onPath.add(id);
      const ps = parents.get(id)!;
      const v = ps.length ? Math.max(...ps.map(g)) + 1 : (base.get(id) ?? 0);
      onPath.delete(id);
      memo.set(id, v);
      return v;
    };
    for (const id of live) g(id);
    return memo;
  };
  const first = gens(new Map());
  // ponytail: one lift pass for married-in roots; a chain of rootless spouses only aligns one hop. Iterate if trees need it.
  const base = new Map<string, number>();
  for (const id of live) if (!parents.get(id)!.length) base.set(id, Math.max(0, ...[...spouses.get(id)!].map((s) => first.get(s)!)));
  return {
    parents, children, generations: gens(base),
    spouses: new Map([...spouses].map(([k, v]) => [k, [...v]])),
  };
}

/** ids reachable from `id` via children links (excluding id). */
export function descendants(people: PersonNode[], id: string): Set<string> {
  const { children } = graph(people);
  const out = new Set<string>(), stack = [...(children.get(id) ?? [])];
  while (stack.length) {
    const c = stack.pop()!;
    if (c === id || out.has(c)) continue;
    out.add(c);
    stack.push(...(children.get(c) ?? []));
  }
  return out;
}

/**
 * Validates the links `id` is about to save. `next.spouses` is the full spouse set after save (the form also clears
 * links stored on the other side). Pure: call it in the form before any server call.
 */
export function relationError(people: PersonNode[], id: string, next: { parents?: string[]; spouses?: string[] }): RelationError | null {
  const ps = next.parents ?? [], ss = next.spouses ?? [];
  if (ps.includes(id) || ss.includes(id)) return "SELF";
  if (new Set(ps).size > 2 || ps.length > 2) return "MAX_PARENTS";
  const live = new Set(people.filter((x) => !x.deleted).map((x) => x.id));
  if (![...ps, ...ss].every((x) => live.has(x))) return "MISSING";
  // Our own stored parents don't matter for who descends from us, so the current graph is the right base.
  const desc = descendants(people, id);
  if (ps.some((x) => desc.has(x))) return "CYCLE";
  const kids = graph(people).children.get(id) ?? [];
  if (ps.some((x) => ss.includes(x)) || ss.some((x) => kids.includes(x))) return "PARENT_SPOUSE";
  return null;
}
