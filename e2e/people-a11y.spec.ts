import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { go, ownerWithPeople } from "./helpers";
import { t } from "./people-ui";

// English UI pass (no raw message keys) + axe / touch-target / overflow checks on every people surface,
// desktop 1280 and mobile 390, light and dark. One owner journey on one context (the vault key lives in memory).
test.describe.configure({ mode: "serial" });

const L = "en" as const;
let page: Page;
let fam = "";
const dlg = () => page.locator("[role=dialog]:not([data-slot=popover-content]):not([data-nextjs-dialog])");

test.beforeAll(async ({ browser }) => { page = await (await browser.newContext()).newPage(); });
test.afterAll(async () => { await page.context().close(); });

/** Wait for animations to settle, then assert axe = 0, no overflow at the current width, and every control >= 44px tall (touch). */
async function audit(label: string) {
  await page.waitForTimeout(600); // let dialog / popover enter animations settle
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `axe ${label}`).toEqual([]);
  const small = await page.evaluate(() => {
    const scope = document.querySelector("[role=dialog]:not([data-slot=popover-content]):not([data-nextjs-dialog])") ?? document.querySelector("main") ?? document.body;
    return [...scope.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]):not(.sr-only), select, [role=switch], [role=checkbox], summary")]
      .filter((e) => {
        if (e.closest("details:not([open])") && e.tagName !== "SUMMARY") return false; // not rendered
        const cs = getComputedStyle(e);
        if (cs.visibility === "hidden" || e.closest("[aria-hidden=true]")) return false;
        // a control's click target also includes its <label for>, so a 32x18 switch inside a 44px label row is fine
        const wrap = e.closest("label");
        const boxes = [e, ...(wrap ? [wrap] : []), ...(e.id ? [...document.querySelectorAll<HTMLElement>(`label[for="${e.id}"]`)] : [])].map((x) => x.getBoundingClientRect());
        const b = boxes.reduce((a, c) => (c.height > a.height ? c : a));
        return b.width > 0 && (b.height < 43.5 && b.width < 43.5 || b.height < 24);
      })
      .map((e) => `${e.tagName}#${e.id}[${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 30)}] ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  });
  expect(small, `target size ${label}`).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `no horizontal scroll ${label}`).toBe(true);
}

test("setup and English people page has no raw message keys", async () => {
  test.setTimeout(240_000);
  fam = await ownerWithPeople(page, `a11y-${Date.now()}@example.com`);
  await go(page, `/family/${fam}/people`, L);
  await expect(page.getByRole("row", { name: /Budi Santoso/ })).toContainText("Father");
  await expect(page.getByRole("row", { name: /Hadi Eyang/ })).toContainText("Eyang kakung");
  for (const k of ["Docs.people.add", "Docs.people.gedcom.export", "Docs.people.gedcom.import", "Docs.people.tidy.button", "Docs.people.filter.search", "Reminders.anniversary.title"])
    await expect(page.getByText(t(L, k), { exact: false }).first()).toBeVisible();
  const body = await page.locator("main").innerText();
  expect(body).not.toMatch(/\b(Docs|Family|Reminders|Common)\.[a-zA-Z.]+\b/); // next-intl prints the key path when a message is missing
  expect(body).not.toContain("@father");
});

const modes = [
  { name: "desktop light", w: 1280, h: 900, scheme: "light" },
  { name: "desktop dark", w: 1280, h: 900, scheme: "dark" },
  { name: "mobile light", w: 390, h: 844, scheme: "light" },
  { name: "mobile dark", w: 390, h: 844, scheme: "dark" },
] as const;

for (const m of modes) {
  test(`a11y: ${m.name}`, async () => {
    await page.setViewportSize({ width: m.w, height: m.h });
    await page.emulateMedia({ colorScheme: m.scheme });
    await go(page, `/family/${fam}/people`, L);
    await expect(page.getByRole("row", { name: /Budi Santoso/ })).toBeVisible();
    await audit(`${m.name} page`);

    await page.getByText(t(L, "Reminders.anniversary.title")).locator("xpath=ancestor::*[@data-slot='card'][1]").locator("summary").click();
    await audit(`${m.name} upcoming card + email switches`);
    await page.locator("#people-q").fill("budi");
    await page.locator("#people-status").selectOption("deceased");
    await audit(`${m.name} filters`);
    await page.locator("#people-q").fill("");
    await page.locator("#people-status").selectOption("all");

    await page.getByRole("button", { name: t(L, "Docs.people.add") }).first().click();
    await dlg().locator("#person-name").waitFor();
    await audit(`${m.name} person dialog`);
    await page.keyboard.press("Escape");
    await dlg().waitFor({ state: "detached" });

    await page.getByRole("button", { name: t(L, "Docs.people.tidy.button") }).click();
    await dlg().waitFor();
    await audit(`${m.name} tidy dialog`);
    await page.keyboard.press("Escape");
    await dlg().waitFor({ state: "detached" });

    await page.getByRole("button", { name: t(L, "Docs.people.gedcom.import") }).click().catch(() => undefined); // opens a file chooser, not a dialog: the dialog is the preview, covered below
  });
}

test("a11y: import preview dialog", async () => {
  const ged = `${process.cwd()}/src/lib/__fixtures__/gramps5.ged`;
  for (const m of modes) {
    await page.setViewportSize({ width: m.w, height: m.h });
    await page.emulateMedia({ colorScheme: m.scheme });
    await go(page, `/family/${fam}/people`, L);
    await page.locator('input[type=file][accept*=".ged"]').setInputFiles(ged);
    await dlg().waitFor();
    await audit(`${m.name} import dialog`);
    await page.keyboard.press("Escape");
    await dlg().waitFor({ state: "detached" });
  }
});
