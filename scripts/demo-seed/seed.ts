// Seeds the PUBLIC DEMO instance through the real UI (all data is encrypted client-side, so no SQL). See README.md.
// Fictional data only: generated initials avatars + "CONTOH/SPECIMEN" cards. No DB access; safe to re-run (skips existing).
import { chromium, type Browser, type Page } from "playwright";
import { appendFileSync, mkdirSync } from "node:fs";
import { avatar, card, type Card } from "./images.ts";

const BASE = process.env.APP_URL!;
const EMAIL = process.env.DEMO_EMAIL!;
const PASS = process.env.DEMO_PASSWORD!;
const PHRASE = process.env.DEMO_PASSPHRASE!;
const FAMILY = process.env.DEMO_FAMILY ?? "Keluarga Santoso (Demo)";
if (!BASE?.startsWith("https://demo-") || !EMAIL || !PASS || !PHRASE) throw new Error("need APP_URL (demo host), DEMO_EMAIL, DEMO_PASSWORD, DEMO_PASSPHRASE");
const DIR = new URL(".", import.meta.url).pathname;
const IMG = `${DIR}.img/`;
const log = (m: string) => { console.log(m); appendFileSync(`${DIR}progress.log`, `${new Date().toISOString().slice(0, 19).replace("T", " ")} ${m}\n`); };

const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const yrs = (y: number, extraDays = 0) => { const d = new Date(); d.setFullYear(d.getFullYear() + y); d.setDate(d.getDate() + extraDays); return d.toISOString().slice(0, 10); };

// ---------- data ----------
type P = { key: string; name: string; relation: string; gender: "m" | "f"; birth: string; place: string; parents?: string[]; spouses?: string[]; photo?: [string, string]; notes?: string };
const PEOPLE: P[] = [
  { key: "hadi", name: "Hadi Santoso", relation: "Kakek", gender: "m", birth: "1952-08-17", place: "Kota Surakarta, Jawa Tengah", photo: ["#0f766e", "#14b8a6"], notes: "Pensiunan guru SMA." },
  { key: "sri", name: "Sri Wahyuni", relation: "Nenek", gender: "f", birth: "1955-04-21", place: "Klaten, Jawa Tengah", spouses: ["hadi"], photo: ["#be185d", "#f472b6"] },
  { key: "budi", name: "Budi Santoso", relation: "Suami", gender: "m", birth: "1984-03-14", place: "Kota Semarang, Jawa Tengah", parents: ["hadi", "sri"], photo: ["#1d4ed8", "#6366f1"] },
  { key: "rina", name: "Rina Santoso", relation: "Diri sendiri", gender: "f", birth: "1986-11-02", place: "Kota Bandung, Jawa Barat", spouses: ["budi"], photo: ["#c2410c", "#f59e0b"] },
  { key: "dewi", name: "Dewi Santoso", relation: "Ipar", gender: "f", birth: "1989-06-09", place: "Kota Semarang, Jawa Tengah", parents: ["hadi", "sri"] },
  { key: "andi", name: "Andi Pratama", relation: "Ipar", gender: "m", birth: "1987-01-25", place: "Kota Yogyakarta, Daerah Istimewa Yogyakarta", spouses: ["dewi"] },
  { key: "raka", name: "Raka Santoso", relation: "Anak", gender: "m", birth: "2012-09-30", place: "Kota Semarang, Jawa Tengah", parents: ["budi", "rina"], photo: ["#7c3aed", "#a855f7"] },
  { key: "nadia", name: "Nadia Santoso", relation: "Anak", gender: "f", birth: "2016-02-12", place: "Kota Semarang, Jawa Tengah", parents: ["budi", "rina"] },
  { key: "kirana", name: "Kirana Pratama", relation: "Keponakan", gender: "f", birth: "2019-07-04", place: "Kota Yogyakarta, Daerah Istimewa Yogyakarta", parents: ["dewi", "andi"] },
];
const nameOf = (k: string) => PEOPLE.find((p) => p.key === k)!.name;

type D = { slug: string; cat: string; person: string | null; title: string; number?: string; issuer?: string; notes?: string; issued?: string; expires?: string; card: Omit<Card, "holder" | "number"> & { holder?: string } };
const blue: [string, string] = ["#dbeafe", "#bfdbfe"], green: [string, string] = ["#dcfce7", "#bbf7d0"], amber: [string, string] = ["#fef3c7", "#fde68a"],
  rose: [string, string] = ["#ffe4e6", "#fecdd3"], slate: [string, string] = ["#f1f5f9", "#e2e8f0"], violet: [string, string] = ["#ede9fe", "#ddd6fe"];

const SANTOSO: D[] = [
  { slug: "kk", cat: "kk", person: null, title: "Kartu Keluarga Santoso", number: "3374 01•• •••• 0001", issuer: "Disdukcapil Kota Semarang", notes: "Pembaruan terakhir setelah kelahiran Nadia.", issued: "2016-04-11",
    card: { kind: "KARTU KELUARGA", title: "KEPALA KELUARGA: BUDI SANTOSO", lines: [["Alamat", "Jl. Contoh Melati No. 12"], ["RT/RW", "004/009"], ["Kel./Desa", "Tembalang"], ["Jumlah anggota", "4 orang"]], tint: green } },
  { slug: "ktp-budi", cat: "ktp", person: "budi", title: "KTP Budi", number: "3374 01•• •••• 0001", issuer: "Disdukcapil Kota Semarang", notes: "Berlaku seumur hidup.", issued: "2018-02-05",
    card: { kind: "KARTU TANDA PENDUDUK", title: "PROVINSI JAWA TENGAH · KOTA SEMARANG", lines: [["Tempat/Tgl Lahir", "Semarang, 14-03-1984"], ["Jenis Kelamin", "Laki-laki"], ["Alamat", "Jl. Contoh Melati No. 12"], ["Berlaku", "Seumur hidup"]], tint: blue } },
  { slug: "ktp-rina", cat: "ktp", person: "rina", title: "KTP Rina", number: "3374 02•• •••• 0002", issuer: "Disdukcapil Kota Semarang", issued: "2018-02-05",
    card: { kind: "KARTU TANDA PENDUDUK", title: "PROVINSI JAWA TENGAH · KOTA SEMARANG", lines: [["Tempat/Tgl Lahir", "Bandung, 02-11-1986"], ["Jenis Kelamin", "Perempuan"], ["Alamat", "Jl. Contoh Melati No. 12"], ["Berlaku", "Seumur hidup"]], tint: blue } },
  { slug: "sim-budi", cat: "sim", person: "budi", title: "SIM A Budi", number: "8401-12••-••01", issuer: "Satpas Polrestabes Semarang", notes: "Perpanjang di Satpas atau SIM keliling.", issued: yrs(-5, 12), expires: day(12),
    card: { kind: "SURAT IZIN MENGEMUDI · A", title: "KEPOLISIAN NEGARA REPUBLIK INDONESIA", lines: [["Gol.", "A"], ["Tempat/Tgl Lahir", "Semarang, 14-03-1984"], ["Berlaku s/d", day(12)], ["Satpas", "Semarang"]], tint: amber } },
  { slug: "stnk", cat: "stnk", person: "budi", title: "STNK Avanza H 1234 XX", number: "H 1234 XX", issuer: "Samsat Kota Semarang", notes: "Pajak tahunan + ganti plat 5 tahunan.", issued: yrs(-5, 25), expires: day(25),
    card: { kind: "SURAT TANDA NOMOR KENDARAAN", title: "NO. REG: H 1234 XX", lines: [["Merk/Type", "Contoh Avanza 1.3"], ["Tahun", "2019"], ["Warna", "Silver"], ["Berlaku s/d", day(25)]], tint: slate } },
  { slug: "paspor-hadi", cat: "passport", person: "hadi", title: "Paspor Kakek Hadi", number: "X00••••01", issuer: "Kantor Imigrasi Surakarta", notes: "Sudah habis. Perlu diperpanjang sebelum umrah.", issued: yrs(-5, -20), expires: day(-20),
    card: { kind: "PASPOR · REPUBLIK INDONESIA", title: "PASSPORT / PASPOR", lines: [["Kewarganegaraan", "Indonesia"], ["Tgl Lahir", "17-08-1952"], ["Berlaku s/d", day(-20)], ["Kantor", "Surakarta"]], tint: rose } },
  { slug: "paspor-rina", cat: "passport", person: "rina", title: "Paspor Rina", number: "X00••••02", issuer: "Kantor Imigrasi Semarang", issued: yrs(-7), expires: yrs(3),
    card: { kind: "PASPOR · REPUBLIK INDONESIA", title: "PASSPORT / PASPOR", lines: [["Kewarganegaraan", "Indonesia"], ["Tgl Lahir", "02-11-1986"], ["Berlaku s/d", yrs(3)], ["Kantor", "Semarang"]], tint: rose } },
  { slug: "bpjs-hadi", cat: "bpjs", person: "hadi", title: "BPJS Kesehatan Kakek", number: "0001 23•• •••• 001", issuer: "BPJS Kesehatan", notes: "Faskes 1: Puskesmas Contoh.",
    card: { kind: "BPJS KESEHATAN · KIS", title: "KARTU INDONESIA SEHAT", lines: [["Faskes Tk. 1", "Puskesmas Contoh"], ["Kelas", "1"], ["Tgl Lahir", "17-08-1952"], ["Status", "Aktif"]], tint: green } },
  { slug: "polis-rina", cat: "insurance", person: "rina", title: "Polis Asuransi Kesehatan Keluarga", number: "POL-2026-••••-01", issuer: "Asuransi Contoh Sejahtera", notes: "Menanggung Budi, Rina, Raka, Nadia. Rawat inap kamar standar.", issued: yrs(0, -240), expires: yrs(1, 125),
    card: { kind: "POLIS ASURANSI KESEHATAN", title: "ASURANSI CONTOH SEJAHTERA", lines: [["Pemegang polis", "Rina Santoso"], ["Tertanggung", "4 orang"], ["Plan", "Keluarga Plus"], ["Berlaku s/d", yrs(1, 125)]], tint: violet } },
  { slug: "akta-raka", cat: "birth_cert", person: "raka", title: "Akta Kelahiran Raka", number: "3374-LT-30092012-••01", issuer: "Disdukcapil Kota Semarang", issued: "2012-10-15",
    card: { kind: "KUTIPAN AKTA KELAHIRAN", title: "PENCATATAN SIPIL · WARGA NEGARA INDONESIA", lines: [["Tempat lahir", "Semarang"], ["Tanggal", "30-09-2012"], ["Anak ke", "1"], ["Ayah/Ibu", "Budi / Rina"]], tint: slate } },
  { slug: "akta-nadia", cat: "birth_cert", person: "nadia", title: "Akta Kelahiran Nadia", number: "3374-LT-12022016-••02", issuer: "Disdukcapil Kota Semarang", issued: "2016-03-01",
    card: { kind: "KUTIPAN AKTA KELAHIRAN", title: "PENCATATAN SIPIL · WARGA NEGARA INDONESIA", lines: [["Tempat lahir", "Semarang"], ["Tanggal", "12-02-2016"], ["Anak ke", "2"], ["Ayah/Ibu", "Budi / Rina"]], tint: slate } },
  { slug: "akta-kirana", cat: "birth_cert", person: "kirana", title: "Akta Kelahiran Kirana", number: "3471-LT-04072019-••01", issuer: "Disdukcapil Kota Yogyakarta", issued: "2019-07-20",
    card: { kind: "KUTIPAN AKTA KELAHIRAN", title: "PENCATATAN SIPIL · WARGA NEGARA INDONESIA", lines: [["Tempat lahir", "Yogyakarta"], ["Tanggal", "04-07-2019"], ["Anak ke", "1"], ["Ayah/Ibu", "Andi / Dewi"]], tint: slate } },
  { slug: "ijazah-dewi", cat: "diploma", person: "dewi", title: "Ijazah S1 Dewi", number: "IJZ/2011/••••/017", issuer: "Universitas Contoh Nusantara", notes: "Legalisir tersimpan di map biru.", issued: "2011-09-24",
    card: { kind: "IJAZAH · SARJANA", title: "UNIVERSITAS CONTOH NUSANTARA", lines: [["Program studi", "Akuntansi"], ["Gelar", "S.Ak."], ["Lulus", "24-09-2011"], ["Predikat", "Sangat memuaskan"]], tint: amber } },
  { slug: "sim-andi", cat: "sim", person: "andi", title: "SIM C Andi", number: "8701-25••-••02", issuer: "Satpas Polresta Yogyakarta", issued: yrs(-3), expires: yrs(2),
    card: { kind: "SURAT IZIN MENGEMUDI · C", title: "KEPOLISIAN NEGARA REPUBLIK INDONESIA", lines: [["Gol.", "C"], ["Tempat/Tgl Lahir", "Yogyakarta, 25-01-1987"], ["Berlaku s/d", yrs(2)], ["Satpas", "Yogyakarta"]], tint: amber } },
  { slug: "npwp-budi", cat: "npwp", person: "budi", title: "NPWP Budi", number: "09.•••.•••.1-503.000", issuer: "KPP Pratama Semarang", issued: "2010-05-17",
    card: { kind: "NPWP", title: "DIREKTORAT JENDERAL PAJAK", lines: [["KPP", "Pratama Semarang"], ["Terdaftar", "17-05-2010"], ["Status", "Aktif"], ["NIK", "3374 01•• •••• 0001"]], tint: blue } },
  { slug: "polis-mobil", cat: "insurance", person: "budi", title: "Asuransi Mobil Avanza (2025)", number: "MV-2025-••••-07", issuer: "Asuransi Contoh Sejahtera", notes: "All risk, bengkel rekanan.", issued: yrs(-1, 50), expires: day(50),
    card: { kind: "POLIS ASURANSI KENDARAAN", title: "ASURANSI CONTOH SEJAHTERA", lines: [["Kendaraan", "H 1234 XX"], ["Jenis", "All risk"], ["Periode", "2025-2026"], ["Berlaku s/d", day(50)]], tint: violet } },
];
const RENEW = { of: "polis-mobil", title: "Asuransi Mobil Avanza (2026)", number: "MV-2026-••••-07", issued: day(-5), expires: yrs(1, 50),
  card: { kind: "POLIS ASURANSI KENDARAAN", title: "ASURANSI CONTOH SEJAHTERA", lines: [["Kendaraan", "H 1234 XX"], ["Jenis", "All risk"], ["Periode", "2026-2027"], ["Berlaku s/d", yrs(1, 50)]] as [string, string][], tint: violet } };

const EYANG_PEOPLE: P[] = [
  { key: "hadi", name: "Hadi Santoso", relation: "Kakek", gender: "m", birth: "1952-08-17", place: "Kota Surakarta, Jawa Tengah", photo: ["#0f766e", "#14b8a6"] },
  { key: "sri", name: "Sri Wahyuni", relation: "Nenek", gender: "f", birth: "1955-04-21", place: "Klaten, Jawa Tengah", spouses: ["hadi"], photo: ["#be185d", "#f472b6"] },
];
const EYANG: D[] = [
  { slug: "e-ktp-hadi", cat: "ktp", person: "hadi", title: "KTP Eyang Kakung", number: "3372 01•• •••• 0003", issuer: "Disdukcapil Kota Surakarta",
    card: { kind: "KARTU TANDA PENDUDUK", title: "PROVINSI JAWA TENGAH · KOTA SURAKARTA", lines: [["Tempat/Tgl Lahir", "Solo, 17-08-1952"], ["Jenis Kelamin", "Laki-laki"], ["Alamat", "Jl. Contoh Kenanga No. 3"], ["Berlaku", "Seumur hidup"]], tint: blue } },
  { slug: "e-ktp-sri", cat: "ktp", person: "sri", title: "KTP Eyang Putri", number: "3372 02•• •••• 0004", issuer: "Disdukcapil Kota Surakarta",
    card: { kind: "KARTU TANDA PENDUDUK", title: "PROVINSI JAWA TENGAH · KOTA SURAKARTA", lines: [["Tempat/Tgl Lahir", "Klaten, 21-04-1955"], ["Jenis Kelamin", "Perempuan"], ["Alamat", "Jl. Contoh Kenanga No. 3"], ["Berlaku", "Seumur hidup"]], tint: blue } },
  { slug: "e-shm", cat: "property", person: null, title: "Sertifikat Rumah Solo", number: "SHM No. ••12", issuer: "BPN Kota Surakarta", notes: "Asli disimpan di brankas bank.",
    card: { kind: "SERTIFIKAT HAK MILIK", title: "BADAN PERTANAHAN NASIONAL", lines: [["Luas", "180 m²"], ["Letak", "Kel. Contoh, Surakarta"], ["Pemegang hak", "Hadi Santoso"], ["Terbit", "1994"]], tint: green } },
];

// ---------- UI helpers ----------
let browser: Browser;

type NextWindow = { next?: { router?: { push(p: string): void } } };
async function go(page: Page, path: string) {
  const ok = page.url().startsWith(BASE) && await page.evaluate(() => Boolean((window as NextWindow).next?.router)).catch(() => false);
  if (ok) await page.evaluate((p) => (window as NextWindow).next!.router!.push(p), `/id${path}`);
  else await page.goto(`${BASE}/id${path}`);
  await page.waitForURL((u) => u.pathname === `/id${path.split("?")[0]}` || u.pathname.endsWith("/unlock"));
  if (new URL(page.url()).pathname.endsWith("/unlock")) { await unlock(page); return go(page, path); }
}

async function unlock(page: Page) {
  await page.fill("#passphrase", PHRASE);
  await page.getByRole("button", { name: "Buka", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.endsWith("/unlock"), { timeout: 60_000 });
}

async function createFamily(page: Page, name: string): Promise<string> {
  await go(page, "/family");
  await page.getByRole("button", { name: "Buat keluarga" }).first().click();
  await page.fill("#create-family-name", name);
  const sw = page.locator("#create-family-2fa");
  if ((await sw.getAttribute("aria-checked")) === "true") await sw.click();
  await page.getByRole("dialog").getByRole("button", { name: "Buat keluarga" }).click();
  await page.waitForURL(/\/family\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}

/** Drives a cmdk combobox: open the trigger, type, then click the exact master option (or the free-text "Gunakan “…”" item). */
async function pick(page: Page, id: string, text: string, free = false) {
  await page.locator(`#${id}`).click();
  await page.getByPlaceholder("Cari atau ketik sendiri…").fill(text); // popover is portaled out of the dialog
  await page.getByRole("option", free ? { name: `Gunakan “${text}”` } : { name: text, exact: true }).click();
}

async function addPeople(page: Page, fam: string, people: P[]) {
  await go(page, `/family/${fam}/people`);
  for (const p of people) {
    await page.getByRole("button", { name: "Tambah orang" }).first().click();
    const dlg = page.getByRole("dialog");
    await dlg.locator("#person-name").fill(p.name);
    if (p.photo) {
      const f = `${IMG}avatar-${p.key}.png`;
      await avatar(f, p.name, p.photo);
      await dlg.locator("#person-photo").setInputFiles(f);
      await dlg.getByRole("button", { name: "Terapkan", exact: true }).click(); // crop step
      await dlg.getByRole("button", { name: "Hapus foto" }).waitFor();
    }
    await pick(page, "person-relation", p.relation);
    await dlg.locator("#person-gender").selectOption(p.gender);
    await dlg.locator("#person-birth").fill(p.birth);
    await pick(page, "person-birthplace", p.place);
    for (const k of p.parents ?? []) await dlg.locator("fieldset", { hasText: "Orang tua" }).getByLabel(nameOf(k), { exact: true }).check();
    for (const k of p.spouses ?? []) await dlg.locator("fieldset", { hasText: "Pasangan" }).getByLabel(nameOf(k), { exact: true }).check();
    if (p.notes) await dlg.locator("#person-notes").fill(p.notes);
    await dlg.getByRole("button", { name: "Tambah orang" }).click();
    await dlg.waitFor({ state: "detached" });
    await page.getByRole("cell").getByText(p.name, { exact: true }).waitFor();
  }
}

async function fillDoc(page: Page, d: { title: string; number?: string; issuer?: string; notes?: string; issued?: string; expires?: string }) {
  const dlg = page.getByRole("dialog");
  await dlg.locator("#title").fill(d.title);
  await dlg.locator("#number").fill(d.number ?? "");
  await dlg.locator("#issuer").fill(d.issuer ?? "");
  await dlg.locator("#notes").fill(d.notes ?? "");
  await dlg.locator("#issuedAt").fill(d.issued ?? "");
  await dlg.locator("#expiresAt").fill(d.expires ?? "");
}

async function addDoc(page: Page, fam: string, people: P[], d: D): Promise<string> {
  const f = `${IMG}${d.slug}.jpg`;
  const holder = d.card.holder ?? (d.person ? people.find((p) => p.key === d.person)!.name : "Keluarga Santoso");
  await card(f, { ...d.card, holder, number: d.number ?? "" });
  // ?new=1 only opens the dialog on first mount; we are usually already on the list, so click the button instead.
  await go(page, `/family/${fam}/documents`);
  await page.getByRole("button", { name: "Tambah dokumen" }).first().click({ timeout: 60_000 }); // enabled once the vault key is ready
  const dlg = page.getByRole("dialog");
  await dlg.locator("#title").waitFor();
  await dlg.locator("#category").selectOption(d.cat);
  await dlg.locator("#person").selectOption({ label: d.person ? people.find((p) => p.key === d.person)!.name : "Seluruh keluarga" });
  await fillDoc(page, d);
  await dlg.locator("#files").setInputFiles(f);
  await dlg.getByRole("button", { name: "Unggah" }).click();
  await page.waitForURL(/\/documents\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  await page.getByRole("heading", { name: d.title }).first().waitFor();
  return page.url().split("/").pop()!;
}

async function download(page: Page) {
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Unduh/ }).first().click();
  await dl;
}

// ---------- main ----------
async function familyId(page: Page, name: string): Promise<string> {
  await go(page, "/family");
  const link = page.getByRole("link").filter({ hasText: name }).first(); // plain substring match, no regex from input
  if (await link.count()) { await link.click(); await page.waitForURL(/\/family\/[0-9a-f-]{36}/); return page.url().match(/family\/([0-9a-f-]{36})/)![1]!; }
  return createFamily(page, name);
}

async function missingPeople(page: Page, fam: string, people: P[]): Promise<P[]> {
  await go(page, `/family/${fam}/people`);
  await page.waitForTimeout(2500); // rows decrypt client-side
  const out: P[] = [];
  for (const p of people) if (!(await page.getByRole("cell").getByText(p.name, { exact: true }).count())) out.push(p);
  return out;
}

async function main() {
  mkdirSync(IMG, { recursive: true });
  // Turnstile rejects automation-launched browsers, so attach to a Chrome the user started and signed in to by hand.
  browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const page = browser.contexts()[0]!.pages().find((p) => p.url().startsWith(BASE)) ?? browser.contexts()[0]!.pages()[0]!;
  page.setDefaultTimeout(30_000);
  page.on("dialog", (d) => void d.accept());
  if (!page.url().startsWith(BASE)) await page.goto(`${BASE}/id/sign-in`);
  log("login + buka brankas di jendela Chrome itu; script menunggu sampai dashboard terbuka…");
  await page.waitForURL((u) => u.origin === BASE && !/\/(sign-in|unlock|two-factor)$/.test(u.pathname) && u.pathname !== "/id", { timeout: 600_000 });
  log("signed in");

  const fam = await familyId(page, FAMILY);
  const todo = await missingPeople(page, fam, PEOPLE);
  // parents/spouses must exist before a person references them: PEOPLE is already in that order
  await addPeople(page, fam, todo);
  log(`${FAMILY} ${fam}: +${todo.length} people`);

  await go(page, `/family/${fam}/documents`);
  await page.waitForTimeout(3000);
  const ids: Record<string, string> = {};
  for (const d of SANTOSO) {
    if (await page.getByText(d.title, { exact: true }).count()) { log(`skip ${d.slug} (exists)`); continue; }
    ids[d.slug] = await addDoc(page, fam, PEOPLE, d); log(`doc ${d.slug}`);
    await go(page, `/family/${fam}/documents`); await page.waitForTimeout(1500);
  }

  if (ids[RENEW.of]) {
    await go(page, `/family/${fam}/documents/${ids[RENEW.of]}`);
    await page.getByRole("button", { name: "Perpanjang" }).click();
    const rf = `${IMG}renew.jpg`;
    await card(rf, { ...RENEW.card, holder: "Budi Santoso", number: RENEW.number });
    await fillDoc(page, { ...SANTOSO.find((d) => d.slug === RENEW.of)!, ...RENEW });
    await page.getByRole("dialog").locator("#files").setInputFiles(rf);
    await page.getByRole("dialog").getByRole("button", { name: "Unggah" }).click();
    await page.waitForURL((u) => !u.pathname.endsWith(ids[RENEW.of]!), { timeout: 60_000 });
    log("renewed polis-mobil");
  }
  for (const slug of ["ktp-budi", "kk", "paspor-hadi"]) {
    if (!ids[slug]) continue;
    await go(page, `/family/${fam}/documents/${ids[slug]}`);
    await page.getByRole("heading").first().waitFor();
    await download(page);
  }

  const eyang = await familyId(page, "Rumah Eyang (Demo)");
  await addPeople(page, eyang, await missingPeople(page, eyang, EYANG_PEOPLE));
  await go(page, `/family/${eyang}/documents`); await page.waitForTimeout(2500);
  for (const d of EYANG) if (!(await page.getByText(d.title, { exact: true }).count())) { await addDoc(page, eyang, EYANG_PEOPLE, d); await go(page, `/family/${eyang}/documents`); await page.waitForTimeout(1500); }
  log(`Rumah Eyang (Demo) ${eyang} done`);

  await go(page, `/family/${fam}/dashboard`);
  log(`DONE. seeded_on=${day(0)}`);
}

main().catch(async (e) => { log(`FAILED: ${e instanceof Error ? e.message.split("\n")[0] : e}`); console.error(e); process.exit(1); });
