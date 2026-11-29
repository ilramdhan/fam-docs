import { describe, expect, it } from "vitest";
import { datesError, ENVELOPE_OVERHEAD, objectKey, r2Origin } from "./docs";
import { newDek, encryptFile } from "./crypto/file";

const F = "11111111-1111-4111-8111-111111111111", D = "22222222-2222-4222-8222-222222222222", X = "33333333-3333-4333-8333-333333333333";

describe("objectKey", () => {
  it("builds f/<family>/<doc>/<file>", () => expect(objectKey(F, D, X)).toBe(`f/${F}/${D}/${X}`));
  it("rejects anything that is not a uuid", () => {
    expect(() => objectKey(F, "../x", X)).toThrow();
    expect(() => objectKey(F, D, `${X}/a`)).toThrow();
  });
});

describe("r2Origin", () => {
  it("derives from account id", () => expect(r2Origin({ R2_ACCOUNT_ID: "abc123" })).toBe("https://abc123.r2.cloudflarestorage.com"));
  it("null when unconfigured", () => expect(r2Origin({})).toBeNull());
  it("rejects header injection", () => expect(() => r2Origin({ R2_ACCOUNT_ID: "a; script-src *" })).toThrow());
  it("endpoint override: https anywhere, http only localhost", () => {
    expect(r2Origin({ R2_ENDPOINT: "https://s3.example.com/x" })).toBe("https://s3.example.com");
    expect(r2Origin({ R2_ENDPOINT: "http://localhost:9000" })).toBe("http://localhost:9000");
    expect(() => r2Origin({ R2_ENDPOINT: "http://evil.com" })).toThrow();
  });
});

describe("datesError", () => {
  it("expiry before issue", () => {
    expect(datesError("2026-01-02", "2026-01-01")).toBe("DATES");
    expect(datesError("2026-01-01", "2026-01-01")).toBeNull();
    expect(datesError(null, "2020-01-01")).toBeNull();
  });
});

it("envelope overhead matches the real cipher", async () => {
  const vk = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const { dek } = await newDek(vk, D);
  expect((await encryptFile(dek, new Uint8Array(1000), D, X)).length).toBe(1000 + ENVELOPE_OVERHEAD);
});
