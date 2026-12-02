import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { DATABASE_URL } from "../playwright.config";
import { go, ownerWithPeople, setupVault, signIn, signUp } from "./helpers";
import { t } from "./people-ui";

// Owner invites an editor and a viewer; each accepts through the link and gets the vault key from the owner.
// The UI only mirrors rbac.ts (server enforcement is covered by the integration tests), so this checks what is shown.
test.describe.configure({ mode: "serial" });
test.skip(({ browserName }) => browserName !== "chromium", "WebKit: the second member's vault unlock after the grant hangs (not diagnosed); CI runs chromium only");

const stamp = Date.now();
const emails = { owner: `own-${stamp}@example.com`, editor: `edit-${stamp}@example.com`, viewer: `view-${stamp}@example.com` };
let owner: Page, editor: Page, viewer: Page;
let fam = "";
const sql = postgres(DATABASE_URL, { max: 1 });

test.afterAll(async () => { await sql.end(); await Promise.all([owner, editor, viewer].map((p) => p?.context().close())); });

async function member(browser: Browser, email: string, link: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, email);
  await signIn(page, email);
  await setupVault(page);
  await sql`update users set email_verified = true where email = ${email}`;
  await page.goto(link);
  await page.getByRole("button", { name: t("id", "Family.accept.submit") }).click();
  await page.waitForURL(new RegExp(`/family/${fam}$`));
  return page;
}

async function invite(role: "editor" | "viewer", email: string): Promise<string> {
  await go(owner, `/family/${fam}`);
  await owner.getByRole("button", { name: t("id", "Family.invites.new") }).first().click();
  const dlg = owner.getByRole("dialog");
  await dlg.locator("#invite-email").fill(email);
  await dlg.locator("#invite-role").click();
  await owner.getByRole("option", { name: t("id", `Family.roles.${role}`), exact: true }).click();
  await dlg.getByRole("button", { name: t("id", "Family.invites.submit"), exact: true }).click();
  const link = await dlg.locator("#invite-link").inputValue();
  await owner.keyboard.press("Escape");
  return link;
}

async function grant(email: string) {
  await go(owner, `/family/${fam}`);
  await owner.getByRole("row", { name: new RegExp(email) }).getByRole("button").click();
  await owner.getByRole("menuitem", { name: t("id", "Family.grant.submit") }).click();
  const dlg = owner.getByRole("dialog");
  await dlg.getByRole("checkbox").check();
  await dlg.getByRole("button", { name: t("id", "Family.grant.submit") }).click();
  await expect(dlg).toHaveCount(0);
}

test("setup: owner, editor and viewer join one family", async ({ browser }) => {
  test.setTimeout(480_000);
  owner = await (await browser.newContext()).newPage();
  fam = await (async () => { const f = await ownerWithPeople(owner, emails.owner); return f; })();
  const [el, vl] = [await invite("editor", emails.editor), await invite("viewer", emails.viewer)];
  editor = await member(browser, emails.editor, el);
  viewer = await member(browser, emails.viewer, vl);
  await grant(emails.editor);
  await grant(emails.viewer);
});

const add = (p: Page) => p.getByRole("button", { name: t("id", "Docs.people.add") });
const gedExport = (p: Page) => p.getByRole("button", { name: t("id", "Docs.people.gedcom.export") });
const gedImport = (p: Page) => p.getByRole("button", { name: t("id", "Docs.people.gedcom.import") });
const tidy = (p: Page) => p.getByRole("button", { name: t("id", "Docs.people.tidy.button") });
const card = (p: Page) => p.getByText(t("id", "Reminders.anniversary.title")).locator("xpath=ancestor::*[@data-slot='card'][1]");

/** First visit after being granted: confirm the granter fingerprint gate. */
async function confirmGrant(p: Page) {
  await go(p, `/family/${fam}/people`);
  const ok = p.locator("#grant-ok");
  if (await ok.waitFor({ timeout: 8_000 }).then(() => true, () => false)) {
    await ok.click();
    await p.getByRole("button", { name: t("id", "Family.grantCheck.submit") }).click();
  }
}

test("viewer: read-only people page, can search, filter and export", async () => {
  await confirmGrant(viewer);
  await go(viewer, `/family/${fam}/people`);
  await expect(viewer.getByRole("cell").getByText("Budi Santoso", { exact: true })).toBeVisible();
  await expect(add(viewer)).toHaveCount(0);
  await expect(tidy(viewer)).toHaveCount(0);
  await expect(gedImport(viewer)).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: /Aksi untuk|Actions for/ })).toHaveCount(0);
  await expect(gedExport(viewer)).toBeVisible();
  await viewer.locator("#people-q").fill("siti");
  await expect(viewer.getByRole("cell").getByText("Budi Santoso", { exact: true })).toHaveCount(0);
  await viewer.locator("#people-q").fill("");
  await viewer.locator("#people-status").selectOption("deceased");
  await expect(viewer.getByRole("cell").getByText("Siti Aminah", { exact: true })).toHaveCount(0);
  await viewer.locator("#people-status").selectOption("all");
  await expect(card(viewer).getByRole("listitem").filter({ hasText: "Siti Aminah" }).first()).toBeVisible();
  await expect(card(viewer).locator("summary")).toHaveCount(0); // no email switches
  await expect(card(viewer).getByRole("switch")).toHaveCount(0);
  const dl = viewer.waitForEvent("download");
  await gedExport(viewer).click();
  expect((await dl).suggestedFilename()).toMatch(/\.ged$/);
});

test("editor: manages people but is not an owner-only surface", async () => {
  await confirmGrant(editor);
  await go(editor, `/family/${fam}/people`);
  await expect(add(editor).first()).toBeVisible();
  await expect(tidy(editor)).toBeVisible(); // Hadi's "Eyang kakung" is still legacy text
  await expect(gedImport(editor)).toBeVisible();
  await expect(gedExport(editor)).toBeVisible();
  await card(editor).locator("summary").click();
  await expect(card(editor).getByRole("switch").first()).toHaveAttribute("aria-checked", "false");
  await editor.getByRole("button", { name: t("id", "Family.people.actionsFor", { name: "Hadi Eyang" }) }).click();
  await expect(editor.getByRole("menuitem", { name: t("id", "Docs.people.edit") })).toBeVisible();
  await expect(editor.getByRole("menuitem", { name: t("id", "Docs.people.delete") })).toBeVisible();
  await editor.keyboard.press("Escape");
  await go(editor, `/family/${fam}`); // member management is admin+ (member.invite)
  await expect(editor.getByRole("button", { name: t("id", "Family.invites.new") })).toHaveCount(0);
});

test("editor toggling a reminder is visible to the owner and viewer still sees no switches", async () => {
  await go(editor, `/family/${fam}/people`);
  await card(editor).locator("summary").click();
  const sw = card(editor).getByRole("switch", { name: t("id", "Reminders.anniversary.emailFor", { kind: t("id", "Reminders.anniversary.birthday"), name: "Siti Aminah" }) });
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await go(viewer, `/family/${fam}/people`);
  await expect(card(viewer).getByRole("switch")).toHaveCount(0);
});

