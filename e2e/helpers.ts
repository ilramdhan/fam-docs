import { expect, type Page } from "@playwright/test";
import { pick, t, type Loc } from "./people-ui";

export const PASSWORD = "e2e-famdocs-2026-Pw";
export const PASSPHRASE = "e2e passphrase famdocs 22";
const ready = (page: Page) => page.waitForFunction(() => [...document.querySelectorAll("button[type=submit]")].some((b) => !(b as HTMLButtonElement).disabled), null, { timeout: 30_000 }); // Turnstile token arrived

type NextWindow = { next?: { router?: { push(p: string): void } } };
/** Client-side navigation: a full page load would lock the vault again. */
export async function go(page: Page, path: string, loc: Loc = "id") {
  const hasRouter = await page.evaluate(() => Boolean((window as NextWindow).next?.router)).catch(() => false);
  if (hasRouter) await page.evaluate((p) => (window as NextWindow).next!.router!.push(p), `/${loc}${path}`);
  else await page.goto(`/${loc}${path}`);
  await page.waitForURL((u) => u.pathname === `/${loc}${path}` || u.pathname.endsWith("/unlock"));
  if (new URL(page.url()).pathname.endsWith("/unlock")) {
    await page.fill("#passphrase", PASSPHRASE);
    await page.getByRole("button", { name: t(loc, "Vault.unlock.submit"), exact: true }).click();
    await page.waitForURL((u) => !u.pathname.endsWith("/unlock"), { timeout: 60_000 });
    return go(page, path, loc);
  }
}

export async function signUp(page: Page, email: string, loc: Loc = "id") {
  await page.goto(`/${loc}/sign-up`);
  await page.fill("#name", "E2E Owner");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.check("#consent");
  await ready(page);
  await page.getByRole("button", { name: t(loc, "Auth.signUp.submit"), exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: t(loc, "Auth.signUp.done").slice(0, 20) })).toBeVisible();
}

export async function signIn(page: Page, email: string, loc: Loc = "id") {
  await page.goto(`/${loc}/sign-in`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await ready(page);
  await page.getByRole("button", { name: t(loc, "Auth.signIn.submit"), exact: true }).click();
  await page.waitForURL(/setup-vault|family|dashboard|unlock/, { timeout: 30_000 });
}

export async function setupVault(page: Page, loc: Loc = "id") {
  // sign-in redirects client-side (possibly through /family first); a goto here would race it (net::ERR_ABORTED)
  await page.waitForURL(/setup-vault/, { timeout: 30_000 }).catch(() => page.goto(`/${loc}/setup-vault`, { waitUntil: "commit" }));
  await page.waitForSelector("#passphrase");
  await page.fill("#passphrase", PASSPHRASE);
  await page.fill("#confirm", PASSPHRASE);
  await page.check("#warned");
  await page.getByRole("button", { name: t(loc, "Vault.setup.submit") }).click();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: t(loc, "Vault.kit.download") }).click({ timeout: 60_000 });
  await dl;
  await page.check("#kit-ack");
  await page.getByRole("button", { name: t(loc, "Vault.kit.continue") }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/setup-vault"), { timeout: 30_000 });
}

export async function createFamily(page: Page, name: string, loc: Loc = "id"): Promise<string> {
  await go(page, "/family", loc);
  await page.getByRole("button", { name: t(loc, "Family.create.submit") }).first().click();
  await page.fill("#create-family-name", name);
  const sw = page.locator("#create-family-2fa");
  if ((await sw.getAttribute("aria-checked")) === "true") await sw.click();
  await page.getByRole("dialog").getByRole("button", { name: t(loc, "Family.create.submit") }).click();
  await page.waitForURL(/\/family\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Birthday 3 days from now (UTC, like the upcoming card) in 1980. */
export const SOON_BIRTHDAY = `1980-${iso(new Date(Date.now() + 3 * 86_400_000)).slice(5)}`;
const dialog = (page: Page) => page.locator("[role=dialog]:not([data-slot=popover-content]):not([data-nextjs-dialog])");

/** Add one person through the UI (people page must be open and the vault unlocked). */
export async function addPerson(page: Page, p: { name: string; rel?: string; free?: boolean; birth?: string; death?: string }, loc: Loc = "id") {
  await page.getByRole("button", { name: t(loc, "Docs.people.add") }).first().click();
  const d = dialog(page);
  await d.locator("#person-name").fill(p.name);
  if (p.rel) await pick(page, "person-relation", p.rel, { free: p.free, loc });
  if (p.birth) await d.locator("#person-birth").fill(p.birth);
  if (p.death) await d.locator("#person-death").fill(p.death);
  await d.getByRole("button", { name: t(loc, "Docs.people.add") }).click();
  await d.waitFor({ state: "detached" });
  await expect(page.getByRole("cell").getByText(p.name, { exact: true })).toBeVisible();
}

/** Owner journey shared by the role / a11y / demo specs: account, vault, family, three people (one legacy free-text relation, one birthday in 3 days). */
export async function ownerWithPeople(page: Page, email: string): Promise<string> {
  await signUp(page, email);
  await signIn(page, email);
  await setupVault(page);
  const fam = await createFamily(page, "Keluarga E2E");
  await go(page, `/family/${fam}/people`);
  await addPerson(page, { name: "Budi Santoso", rel: "Ayah", birth: "1960-05-17", death: "2020-01-02" });
  await addPerson(page, { name: "Siti Aminah", birth: SOON_BIRTHDAY });
  await addPerson(page, { name: "Hadi Eyang", rel: "Eyang kakung", free: true });
  return fam;
}
