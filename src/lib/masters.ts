/** Static master data. A relation is stored in the (encrypted) profile as a free string: either a master code ("@father", the "@" prefix can't collide with user text) or the user's own text. */
export const RELATIONS = [
  ["self", "Diri sendiri", "Myself"], ["father", "Ayah", "Father"], ["mother", "Ibu", "Mother"], ["child", "Anak", "Child"],
  ["husband", "Suami", "Husband"], ["wife", "Istri", "Wife"], ["older_sibling", "Kakak", "Older sibling"], ["younger_sibling", "Adik", "Younger sibling"],
  ["grandfather", "Kakek", "Grandfather"], ["grandmother", "Nenek", "Grandmother"], ["grandchild", "Cucu", "Grandchild"],
  ["uncle", "Paman", "Uncle"], ["aunt", "Bibi", "Aunt"], ["nephew_niece", "Keponakan", "Nephew/Niece"], ["cousin", "Sepupu", "Cousin"],
  ["child_in_law", "Menantu", "Child-in-law"], ["parent_in_law", "Mertua", "Parent-in-law"], ["sibling_in_law", "Ipar", "Sibling-in-law"],
  ["stepfather", "Ayah tiri", "Stepfather"], ["stepmother", "Ibu tiri", "Stepmother"], ["adopted_child", "Anak angkat", "Adopted child"],
] as const;
export type RelationCode = (typeof RELATIONS)[number][0];

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const label = (r: (typeof RELATIONS)[number], locale: string) => (locale === "id" ? r[1] : r[2]);
const byCode = new Map<string, (typeof RELATIONS)[number]>(RELATIONS.map((r) => [`@${r[0]}`, r]));
/** Legacy stored label (either locale) -> code. */
const byLabel = new Map<string, string>(RELATIONS.flatMap((r) => [[norm(r[1]), `@${r[0]}`], [norm(r[2]), `@${r[0]}`]] as const));
const SELF_WORDS = new Set(["saya", "aku", "me", "self", "myself", "diri sendiri"]);
/** Common Indonesian terms (Javanese, informal) that tidy maps onto a master code. Exact match, case/space-insensitive. */
const ALIASES: Record<string, RelationCode> = {
  "eyang kakung": "grandfather", "mbah kakung": "grandfather", "opa": "grandfather", "kakek": "grandfather", "eyang putri": "grandmother", "mbah putri": "grandmother", "oma": "grandmother",
  "om": "uncle", "pakdhe": "uncle", "pakde": "uncle", "paklik": "uncle", "pakcik": "uncle", "tante": "aunt", "bulik": "aunt", "budhe": "aunt", "bude": "aunt",
  "bapak": "father", "papa": "father", "papi": "father", "ayah": "father", "mama": "mother", "mami": "mother", "bunda": "mother", "ibu": "mother", "emak": "mother",
  "saya": "self", "aku": "self", "adik ipar": "sibling_in_law", "kakak ipar": "sibling_in_law", "abang": "older_sibling", "kakak laki-laki": "older_sibling", "kakak perempuan": "older_sibling",
};

export const relationLabels = (locale: string): string[] => RELATIONS.map((r) => label(r, locale));
export const relationCodes = (): string[] => RELATIONS.map((r) => `@${r[0]}`);

/** True when `rel` is the self master code or a self synonym (Saya, Aku, Me, Self, Myself, Diri sendiri). */
export const isSelfRelation = (rel?: string) => !!rel && (rel === "@self" || SELF_WORDS.has(norm(rel)));

/** One display path for a stored relation: code -> label, legacy label (any locale) -> label, anything else as typed. */
export function displayRelation(value: string | undefined, locale: string): string {
  if (!value) return "";
  const r = byCode.get(value) ?? byCode.get(byLabel.get(norm(value)) ?? "");
  return r ? label(r, locale) : value;
}

/** Master code for legacy free text (master label in either locale, or a known alias). null = leave as is (already a code, empty, unknown). */
export function tidyRelation(text: string | undefined): string | null {
  if (!text || text.startsWith("@")) return null;
  const n = norm(text);
  const alias = ALIASES[n];
  return byLabel.get(n) ?? (alias ? `@${alias}` : null);
}

/** Lazy: ~16 KB of province + regency names, only fetched when the dialog opens. */
export const loadPlaces = () => import("./places-id").then((m) => m.PLACES_ID);

import type { Kin } from "@/lib/kinship";

const R = (en: string) => RELATIONS.find((r) => r[2] === en)!;
const term = (en: string, locale: string) => label(R(en), locale);
const both = (a: string, b: string, locale: string) => `${term(a, locale)}/${term(b, locale)}`;


/** Master term for a computed kinship key. Gender-unknown cases join both terms ("Ayah/Ibu"); `older` picks Kakak/Adik. */
export function relationLabel(k: Kin, locale: string, older?: boolean): string {
  const t = (en: string) => term(en, locale);
  switch (k) {
    case "self": return t("Myself");
    case "father": return t("Father");
    case "mother": return t("Mother");
    case "parent": return both("Father", "Mother", locale);
    case "son": case "daughter": case "child": return t("Child");
    case "husband": return t("Husband");
    case "wife": return t("Wife");
    case "spouse": return both("Husband", "Wife", locale);
    case "sibling": return older === undefined ? both("Older sibling", "Younger sibling", locale) : t(older ? "Older sibling" : "Younger sibling");
    case "grandfather": return t("Grandfather");
    case "grandmother": return t("Grandmother");
    case "grandparent": return both("Grandfather", "Grandmother", locale);
    case "grandchild": return t("Grandchild");
    case "uncle": return t("Uncle");
    case "aunt": return t("Aunt");
    case "uncleAunt": return both("Uncle", "Aunt", locale);
    case "nephewNiece": return t("Nephew/Niece");
    case "cousin": return t("Cousin");
    case "parentInLaw": return t("Parent-in-law");
    case "childInLaw": return t("Child-in-law");
    case "siblingInLaw": return t("Sibling-in-law");
  }
}

/** Single master code for a kinship key, or null when the key is ambiguous (parent, spouse, ...). */
export function relationCode(k: Kin, older?: boolean): string | null {
  const m: Partial<Record<Kin, string>> = {
    self: "self", father: "father", mother: "mother", son: "child", daughter: "child", child: "child", husband: "husband", wife: "wife",
    grandfather: "grandfather", grandmother: "grandmother", grandchild: "grandchild", uncle: "uncle", aunt: "aunt", nephewNiece: "nephew_niece",
    cousin: "cousin", parentInLaw: "parent_in_law", childInLaw: "child_in_law", siblingInLaw: "sibling_in_law",
  };
  if (k === "sibling") return older === undefined ? null : older ? "@older_sibling" : "@younger_sibling";
  return m[k] ? `@${m[k]}` : null;
}
