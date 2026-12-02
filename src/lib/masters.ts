/** Static master data. Values stored in the (encrypted) profile stay free strings: we store the label in the user's locale. */
export const RELATIONS = [
  ["Diri sendiri", "Myself"], ["Ayah", "Father"], ["Ibu", "Mother"], ["Anak", "Child"], ["Suami", "Husband"], ["Istri", "Wife"],
  ["Kakak", "Older sibling"], ["Adik", "Younger sibling"], ["Kakek", "Grandfather"], ["Nenek", "Grandmother"], ["Cucu", "Grandchild"],
  ["Paman", "Uncle"], ["Bibi", "Aunt"], ["Keponakan", "Nephew/Niece"], ["Sepupu", "Cousin"], ["Menantu", "Child-in-law"],
  ["Mertua", "Parent-in-law"], ["Ipar", "Sibling-in-law"], ["Ayah tiri", "Stepfather"], ["Ibu tiri", "Stepmother"], ["Anak angkat", "Adopted child"],
] as const;

export const relationLabels = (locale: string): string[] => RELATIONS.map((r) => (locale === "id" ? r[0] : r[1]));

/** Lazy: ~16 KB of province + regency names, only fetched when the dialog opens. */
export const loadPlaces = () => import("./places-id").then((m) => m.PLACES_ID);

import type { Kin } from "@/lib/kinship";

const R = (en: string) => RELATIONS.find((r) => r[1] === en)!;
const term = (en: string, locale: string) => R(en)[locale === "id" ? 0 : 1];
const both = (a: string, b: string, locale: string) => `${term(a, locale)}/${term(b, locale)}`;

const norm = (s: string) => s.trim().toLowerCase();
/** True when `rel` is the "self" master term in either locale. */
export const isSelfRelation = (rel?: string) => !!rel && RELATIONS[0].some((t) => norm(t) === norm(rel));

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
