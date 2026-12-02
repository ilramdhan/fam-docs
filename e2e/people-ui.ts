// UI contract shared with scripts/demo-seed/seed.ts (it imports pick/applyCrop from here), so a UI change that breaks the
// seeder fails CI first. Contract: combobox triggers #person-relation / #person-birthplace (cmdk list in a portal, search
// input placeholder = Docs.combobox.search, free text = option "Use “…”"), file input #person-photo then crop button
// Docs.people.crop.apply. Labels come from messages/*.json so translations can't drift from the tests.
import type { Locator, Page } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import id from "../messages/id.json" with { type: "json" };

export type Loc = "id" | "en";
const M = { id, en } as const;

/** t("en", "Docs.people.add") or with ICU-lite params: t("en", "Docs.people.actionsFor", { name }) */
export function t(loc: Loc, path: string, vars: Record<string, string | number> = {}): string {
  const v = path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], M[loc]);
  if (typeof v !== "string") throw new Error(`missing message ${loc}:${path}`);
  return v.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** Drives a cmdk combobox: open the trigger, type, click the exact master option (or the free-text item). */
export async function pick(page: Page, triggerId: string, text: string, opts: { free?: boolean; loc?: Loc } = {}) {
  const loc = opts.loc ?? "id";
  await page.locator(`#${triggerId}`).click();
  const search = page.getByPlaceholder(t(loc, "Docs.combobox.search"));
  await search.fill(text); // popover is portaled out of the dialog
  await page.getByRole("option", opts.free ? { name: t(loc, "Docs.combobox.use", { value: text }) } : { name: text, exact: true }).first().click({ timeout: 10_000 });
  await search.waitFor({ state: "detached" });
}

/** Choose a photo, accept the default centered crop, wait until the form shows it. */
export async function applyCrop(dlg: Locator, file: string, loc: Loc = "id") {
  await dlg.locator("#person-photo").setInputFiles(file);
  await dlg.getByRole("button", { name: t(loc, "Docs.people.crop.apply"), exact: true }).click();
  await dlg.getByRole("button", { name: t(loc, "Docs.people.photoRemove") }).waitFor();
}
