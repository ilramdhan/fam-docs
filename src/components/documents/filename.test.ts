import { describe, expect, it } from "vitest";
import { fileName, slug } from "./filename";

describe("fileName", () => {
  it("slugs the title and maps the extension", () => {
    expect(fileName({ title: "Paspor Budi Ñandú", category: "passport", mimeType: "image/jpeg", index: 0, total: 1 })).toBe("paspor-budi-nandu.jpg");
    expect(fileName({ title: "KTP", category: "ktp", mimeType: "application/pdf", index: 1, total: 3 })).toBe("ktp-2.pdf");
  });
  it("strips path and dot tricks", () => {
    expect(slug("../../etc/passwd")).toBe("etc-passwd");
    expect(slug("..\\..\\x.exe")).toBe("x-exe");
    expect(fileName({ title: "...", category: "birth_cert", mimeType: "image/png", index: 0, total: 1 })).toBe("birth-cert.png");
  });
  it("falls back for unknown title/mime", () => {
    expect(fileName({ title: null, category: "", mimeType: "text/html", index: 0, total: 1 })).toBe("document.bin");
    expect(slug("x".repeat(100))).toHaveLength(60);
  });
});
