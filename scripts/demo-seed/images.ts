// Fictional mock images: gradient initials avatars + clean specimen cards with a "CONTOH" watermark. No real faces/data.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";

export async function avatar(path: string, name: string, [a, b]: [string, string]) {
  const ini = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="512" height="512" fill="url(#g)"/>
    <circle cx="410" cy="90" r="150" fill="#fff" opacity=".10"/><circle cx="70" cy="470" r="120" fill="#000" opacity=".06"/>
    <text x="256" y="300" font-family="${FONT}" font-size="190" font-weight="600" fill="#fff" text-anchor="middle" letter-spacing="-4">${ini}</text></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path);
}

export type Card = { kind: string; title: string; holder: string; number: string; lines: [string, string][]; tint: [string, string] };

export async function card(path: string, c: Card) {
  const W = 1200, H = 760;
  const rows = c.lines.map(([k, v], i) => `
    <text x="380" y="${352 + i * 54}" font-size="24" fill="#5b6472">${esc(k)}</text>
    <text x="640" y="${352 + i * 54}" font-size="26" fill="#111827" font-weight="600">${esc(v)}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="${FONT}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.tint[0]}"/><stop offset="1" stop-color="${c.tint[1]}"/></linearGradient>
      <pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="14" cy="14" r="1.4" fill="#000" opacity=".06"/></pattern>
    </defs>
    <rect x="0" y="0" width="${W}" height="${H}" fill="#e9edf2"/>
    <rect x="40" y="40" width="${W - 80}" height="${H - 80}" rx="36" fill="url(#bg)"/>
    <rect x="40" y="40" width="${W - 80}" height="${H - 80}" rx="36" fill="url(#p)"/>
    <rect x="40" y="40" width="${W - 80}" height="120" rx="36" fill="#0f172a" opacity=".86"/>
    <rect x="40" y="124" width="${W - 80}" height="36" fill="#0f172a" opacity=".86"/>
    <text x="90" y="112" font-size="40" font-weight="700" fill="#fff" letter-spacing="2">${esc(c.kind)}</text>
    <text x="${W - 90}" y="112" font-size="22" fill="#cbd5e1" text-anchor="end">DOKUMEN FIKTIF · FAMDOCS DEMO</text>
    <text x="90" y="225" font-size="30" fill="#111827" font-weight="700">${esc(c.title)}</text>
    <text x="90" y="268" font-size="28" fill="#111827" font-family="Menlo, monospace" letter-spacing="3">${esc(c.number)}</text>
    <rect x="90" y="300" width="250" height="310" rx="18" fill="#fff" opacity=".7"/>
    <circle cx="215" cy="410" r="62" fill="#94a3b8" opacity=".55"/>
    <rect x="125" y="490" width="180" height="90" rx="45" fill="#94a3b8" opacity=".55"/>
    <text x="380" y="300" font-size="22" fill="#5b6472">Nama</text>
    <text x="640" y="300" font-size="28" fill="#111827" font-weight="700">${esc(c.holder.toUpperCase())}</text>
    ${rows}
    <g transform="translate(${W / 2} ${H / 2 + 20}) rotate(-18)">
      <text x="0" y="0" font-size="190" font-weight="800" fill="#dc2626" opacity=".16" text-anchor="middle" letter-spacing="24">CONTOH</text>
    </g>
    <text x="90" y="${H - 70}" font-size="20" fill="#475569">SPECIMEN — bukan dokumen resmi. Semua nama dan nomor fiktif.</text>
  </svg>`;
  await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toFile(path);
}

export const ensureDir = (d: string) => mkdirSync(d, { recursive: true });
