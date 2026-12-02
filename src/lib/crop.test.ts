import { describe, expect, it } from "vitest";
import { cropRect } from "./crop";

describe("cropRect", () => {
  it("centers the largest square by default", () => {
    expect(cropRect(400, 200, 1)).toEqual({ size: 200, x: 100, y: 0 });
  });
  it("shrinks with zoom and clamps pan inside the image", () => {
    expect(cropRect(400, 200, 2, -50, 999)).toEqual({ size: 100, x: 0, y: 100 });
    expect(cropRect(400, 200, 2, 999, 0)).toEqual({ size: 100, x: 300, y: 0 });
  });
  it("clamps zoom to [1, 4]", () => {
    expect(cropRect(100, 100, 0.2).size).toBe(100);
    expect(cropRect(100, 100, 99).size).toBe(25);
  });
});
