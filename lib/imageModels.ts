/** The only image model the app uses: cheapest per image and the only one with hard masks. */
export const IMAGE_MODEL = "gemini-nano-banana-3";
export const IMAGE_MODEL_LABEL = "Nano Banana 3";

export const IMAGE_SIZES = ["1K", "2K", "4K", "8K"] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];
export const DEFAULT_IMAGE_SIZE: ImageSize = "2K";
/** Masked edits always come back at this size (the provider's hard-mask limit). */
export const MASKED_EDIT_SIZE: ImageSize = "2K";

export const IMAGE_ASPECT_RATIOS = [
  "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9",
] as const;

/** Product photos that can accompany one masked edit as references. */
export const MAX_PRODUCT_REFERENCES = 4;

export function isImageSize(value: unknown): value is ImageSize {
  return IMAGE_SIZES.some((size) => size === value);
}
