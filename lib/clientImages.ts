/**
 * Vercel rejects function request bodies over 4.5 MB (413), so the images in one request
 * together stay under this many data-URL characters, leaving room for the rest of the JSON.
 */
export const REQUEST_IMAGE_BUDGET = 4_000_000;

const MIN_QUALITY = 0.8;
const MIN_SIDE = 512;

export function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the image.");
  return { canvas, context };
}

/** Draw onto white, so transparent areas don't turn black in JPEG. */
function flattened(source: CanvasImageSource, width: number, height: number) {
  const { canvas, context } = canvasOf(width, height);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

/**
 * Downscale an image to at most `maxSide` pixels on its long side and encode it as JPEG,
 * flattening transparency onto white. When the result is longer than `maxChars`, it lowers
 * the quality to 0.8 and then the size until it fits. Used where the pixels don't have to be
 * exact (product references, unmasked edits).
 */
export async function toJpegDataUrl(url: string, maxSide: number, quality = 0.92, maxChars = Infinity) {
  const image = await loadImage(url);
  let scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  let currentQuality = quality;
  for (;;) {
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const dataUrl = flattened(image, width, height).toDataURL("image/jpeg", currentQuality);
    if (dataUrl.length <= maxChars || Math.max(width, height) <= MIN_SIDE) return dataUrl;
    if (currentQuality > MIN_QUALITY) currentQuality = MIN_QUALITY;
    else scale *= 0.8;
  }
}

/**
 * Encode a canvas as JPEG at its own size (a mask must match it pixel for pixel), lowering
 * the quality until it fits in `maxChars`.
 */
export function canvasToJpegDataUrl(source: HTMLCanvasElement, maxChars: number) {
  const canvas = flattened(source, source.width, source.height);
  let dataUrl = "";
  for (const quality of [0.92, 0.85, 0.75, 0.6]) {
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= maxChars) break;
  }
  return dataUrl;
}

/**
 * Put a masked edit back on the full-resolution original. The model works on a copy of at
 * most 2048² pixels; this scales its result up and takes from it only the pixels the mask
 * marks white, so everything else stays the original, untouched and at full size.
 */
export async function compositeMaskedEdit(originalUrl: string, editedUrl: string, maskUrl: string) {
  const [original, edited, mask] = await Promise.all([originalUrl, editedUrl, maskUrl].map(loadImage));
  const width = original.naturalWidth;
  const height = original.naturalHeight;

  // White in the mask becomes opaque, black becomes transparent.
  const stencil = canvasOf(mask.naturalWidth, mask.naturalHeight);
  stencil.context.drawImage(mask, 0, 0);
  const pixels = stencil.context.getImageData(0, 0, mask.naturalWidth, mask.naturalHeight);
  for (let offset = 0; offset < pixels.data.length; offset += 4) {
    pixels.data[offset + 3] = pixels.data[offset] >= 128 ? 255 : 0;
  }
  stencil.context.putImageData(pixels, 0, 0);

  const layer = canvasOf(width, height);
  layer.context.imageSmoothingQuality = "high";
  layer.context.drawImage(edited, 0, 0, width, height);
  layer.context.globalCompositeOperation = "destination-in";
  // A hard edge: no pixel outside the mask takes anything from the edit.
  layer.context.imageSmoothingEnabled = false;
  layer.context.drawImage(stencil.canvas, 0, 0, width, height);

  const result = canvasOf(width, height);
  result.context.drawImage(original, 0, 0);
  result.context.drawImage(layer.canvas, 0, 0);
  return originalUrl.startsWith("data:image/jpeg")
    ? result.canvas.toDataURL("image/jpeg", 0.95)
    : result.canvas.toDataURL("image/png");
}

export function readFileAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** The same SHA-1 hex id Excalidraw gives a file, so ids stay compatible. */
export async function fileId(file: Blob) {
  const hash = await crypto.subtle.digest("SHA-1", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
