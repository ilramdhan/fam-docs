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
