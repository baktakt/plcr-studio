import { describe, expect, it } from "vitest";
import { maskDimensionsSupported, maskWorkingSize } from "../maskDimensions";

// Sizes Gemini rejected, with the largest size it said it would accept instead.
const GEMINI_ANSWERS: [number, number, number, number][] = [
  [1833, 2287, 1820, 2272],
  [2500, 1677, 2480, 1664],
  [2496, 1674, 2481, 1664],
  [2730, 1536, 2720, 1530],
  [1824, 2276, 1820, 2272],
];

describe("mask dimensions", () => {
  it.each(GEMINI_ANSWERS)("rejects %ix%i and accepts Gemini's suggested %ix%i", (width, height, maxWidth, maxHeight) => {
    expect(maskDimensionsSupported(width, height)).toBe(false);
    expect(maskDimensionsSupported(maxWidth, maxHeight)).toBe(true);
  });

  it("accepts the sizes Gemini gives as examples", () => {
    expect(maskDimensionsSupported(2048, 2048)).toBe(true);
    expect(maskDimensionsSupported(2720, 1530)).toBe(true);
  });

  it.each([
    [6000, 7484], [1833, 2287], [2528, 1696], [8192, 5461], [4000, 2250], [7000, 1000], [3000, 3000],
  ])("scales %ix%i to a size Gemini accepts, keeping the aspect ratio", (width, height) => {
    const size = maskWorkingSize(width, height);
    expect(maskDimensionsSupported(size.width, size.height)).toBe(true);
    expect(Math.abs(size.width / size.height / (width / height) - 1)).toBeLessThan(0.002);
    // Close to the limit, not far under it.
    expect(size.width * size.height).toBeGreaterThan(0.97 * 2048 ** 2);
  });

  it("keeps images that already fit", () => {
    expect(maskWorkingSize(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });
});
