import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "FamDocs";

/** OG card in the landing's style: logo, headline, a row of bento tiles. Localised per /[locale]. */
export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale === "en" ? "en" : "id";
  const t = await getTranslations({ locale, namespace: "Home" });
  const logo = `data:image/svg+xml;base64,${(await readFile(join(process.cwd(), "public", "logo.svg"))).toString("base64")}`;
  const tiles = [t("e2eTitle"), t("remindTitle"), t("familyTitle")];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#f6f1e7", color: "#1b2a4e", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={logo} width={88} height={88} alt="" />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>FamDocs</span>
            <span style={{ fontSize: 24, color: "#b86e12" }}>{t("eyebrow")}</span>
          </div>
        </div>
        <div style={{ display: "flex", marginTop: 44, fontSize: 64, fontWeight: 700, letterSpacing: -2, lineHeight: 1.08, maxWidth: 1000 }}>{t("title")}</div>
        <div style={{ display: "flex", gap: 20, marginTop: 52 }}>
          {tiles.map((x) => (
            <div key={x} style={{ display: "flex", flex: 1, padding: "26px 28px", borderRadius: 28, background: "#ffffff", fontSize: 26, fontWeight: 600, boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>{x}</div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
