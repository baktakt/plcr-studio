const standardSizes = ["1K", "2K", "4K"] as const;

export const HARD_MASK_MODEL = "gemini-nano-banana-3";

export const IMAGE_MODELS = [
  { id: HARD_MASK_MODEL, label: "Nano Banana 3", sizes: [...standardSizes, "8K"] },
  { id: "gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image", sizes: standardSizes },
  { id: "gemini-3-pro-image", label: "Gemini 3 Pro Image", sizes: standardSizes },
] as const;

export const DEFAULT_IMAGE_MODEL = IMAGE_MODELS[0].id;

export const IMAGE_ASPECT_RATIOS = [
  "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9",
] as const;

export type ImageModelId = (typeof IMAGE_MODELS)[number]["id"];

export function imageModelFor(id: string) {
  return IMAGE_MODELS.find((model) => model.id === id);
}
