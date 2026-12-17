const MIN_SIDE = 512;
export const MASK_PIXEL_BUDGET = 2048 ** 2;

export function maskDimensionsSupported(width: number, height: number) {
  const shortSide = Math.min(width, height);
  return shortSide >= MIN_SIDE
    && width * height <= MASK_PIXEL_BUDGET
    && Math.max(width, height) <= shortSide * 8;
}

export function maskWorkingSize(width: number, height: number) {
  const scale = Math.min(1, Math.sqrt(MASK_PIXEL_BUDGET / (width * height)));
  return { width: Math.floor(width * scale), height: Math.floor(height * scale) };
}
