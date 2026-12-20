const MIN_SIDE = 512;
export const MASK_PIXEL_BUDGET = 2048 ** 2;

const floorTo16 = (value: number) => Math.floor(value / 16) * 16;

/**
 * Gemini's 2K limit for masked edits, worked out from its error messages: for the image's own
 * aspect ratio r = width / height, the width may be at most √(2048²·r) and the height at most
 * √(2048²/r), each rounded down to a multiple of 16. So 2048×2048 and 2720×1530 pass, while
 * 2500×1677 fails although it has fewer than 2048² pixels.
 */
function withinGeminiLimit(width: number, height: number) {
  const ratio = width / height;
  return width <= floorTo16(Math.sqrt(MASK_PIXEL_BUDGET * ratio))
    && height <= floorTo16(Math.sqrt(MASK_PIXEL_BUDGET / ratio));
}

export function maskDimensionsSupported(width: number, height: number) {
  const shortSide = Math.min(width, height);
  return shortSide >= MIN_SIDE
    && withinGeminiLimit(width, height)
    && Math.max(width, height) <= shortSide * 8;
}

/** The largest size with the image's aspect ratio that Gemini accepts for a masked edit. */
export function maskWorkingSize(width: number, height: number) {
  let scale = Math.min(1, Math.sqrt(MASK_PIXEL_BUDGET / (width * height)));
  for (;;) {
    const size = { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
    if (withinGeminiLimit(size.width, size.height) || scale < 0.01) return size;
    scale *= 0.999;
  }
}
