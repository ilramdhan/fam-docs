import { expect, type Page } from "@playwright/test";
import { t, type Loc } from "./people-ui";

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
