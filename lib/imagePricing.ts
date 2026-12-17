import type { ImageSize } from "./imageModels";

/**
 * Nano Banana 3 paid-tier prices in USD, from https://aistudio.google.com/docs/pricing
 * (checked 2026-12-17). Update these when Google changes its prices.
 */
export const PRICES_CHECKED = "2026-12-17";

const OUTPUT_PRICE_PER_IMAGE: Record<ImageSize, number> = {
  "1K": 0.0336,
  "2K": 0.0504,
  "4K": 0.113,
  "8K": 0.3402,
};

// Input is $1.50 per 1M tokens; an input image is roughly 1,120 tokens.
const INPUT_PRICE_PER_IMAGE = 0.0017;

/** Estimated cost of one generation. Excludes the model's thinking text, which is usually a small extra. */
export function estimateImageCost(size: ImageSize, inputImages = 0) {
  return OUTPUT_PRICE_PER_IMAGE[size] + inputImages * INPUT_PRICE_PER_IMAGE;
}

export function formatCost(usd: number) {
  return usd < 0.01 ? "< $0.01" : `≈ $${usd.toFixed(2)}`;
}
