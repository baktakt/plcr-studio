import { describe, expect, it } from "vitest";
import { estimateImageCost, formatCost } from "../imagePricing";

describe("image cost estimates", () => {
  it("uses the per-image output price for each size", () => {
    expect(estimateImageCost("1K")).toBeCloseTo(0.0336);
    expect(estimateImageCost("2K")).toBeCloseTo(0.0504);
    expect(estimateImageCost("4K")).toBeCloseTo(0.113);
    expect(estimateImageCost("8K")).toBeCloseTo(0.3402);
  });

  it("adds a small amount per input image", () => {
    expect(estimateImageCost("2K", 4)).toBeCloseTo(0.0504 + 4 * 0.0017);
  });

  it("formats as an approximate dollar amount", () => {
    expect(formatCost(0.0504)).toBe("≈ $0.05");
    expect(formatCost(0.3402)).toBe("≈ $0.34");
    expect(formatCost(0.004)).toBe("< $0.01");
  });
});
