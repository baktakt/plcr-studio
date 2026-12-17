import sharp from "sharp";
import { ImageRequestError, parseImageDataUrl, type InlineImage } from "./geminiImages";
import { maskDimensionsSupported, MASK_PIXEL_BUDGET } from "./maskDimensions";

export async function prepareHardMask(image: InlineImage, mask: InlineImage) {
  if (mask.mimeType !== "image/png") throw new ImageRequestError("The mask must be a black-and-white PNG.");

  const baseImage = sharp(Buffer.from(image.data, "base64"), { limitInputPixels: MASK_PIXEL_BUDGET });
  const maskImage = sharp(Buffer.from(mask.data, "base64"), { limitInputPixels: MASK_PIXEL_BUDGET });

  let base;
  let stencil;
  try {
    const maskMetadata = await maskImage.metadata();
    if (maskMetadata.format !== "png") throw new Error("Expected PNG data");

    [base, stencil] = await Promise.all([
      baseImage.autoOrient().toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
      maskImage.flatten({ background: "black" }).greyscale().raw().toBuffer({ resolveWithObject: true }),
    ]);
  } catch {
    throw new ImageRequestError("Use a valid base image and PNG mask within the 2K editing limit.");
  }

  const { width, height } = base.info;
  if (!maskDimensionsSupported(width, height)) {
    throw new ImageRequestError("The base image must be at least 512 pixels on each side and within the 2K editing limit.");
  }
  if (width !== stencil.info.width || height !== stencil.info.height) {
    throw new ImageRequestError("The mask must have the same dimensions as the base image.");
  }
  if (stencil.data.some((value) => value !== 0 && value !== 255)) {
    throw new ImageRequestError("Use pure black for protected pixels and pure white for editable pixels.");
  }
  if (!stencil.data.includes(255)) {
    throw new ImageRequestError("The mask must include an editable area.");
  }

  const [basePng, maskPng] = await Promise.all([
    sharp(base.data, { raw: { width, height, channels: 4 } }).png().toBuffer(),
    sharp(stencil.data, { raw: { width, height, channels: 1 } }).png().toBuffer(),
  ]);
  return {
    source: { data: basePng.toString("base64"), mimeType: "image/png" },
    mask: { data: maskPng.toString("base64"), mimeType: "image/png" },
    pixels: base.data,
    stencil: stencil.data,
    width,
    height,
  };
}

export async function restoreProtectedPixels(
  editedImage: string,
  { pixels, stencil, width, height }: Awaited<ReturnType<typeof prepareHardMask>>,
) {
  const { data } = parseImageDataUrl(editedImage);
  const result = sharp(Buffer.from(data, "base64"));
  const dimensions = await result.metadata();

  if (!dimensions.width || !dimensions.height
    || Math.abs(dimensions.width / dimensions.height / (width / height) - 1) > 0.01) {
    throw new ImageRequestError("Gemini returned an image that does not align with the mask.", 502);
  }

  // The provider may return the same framing at a different resolution.
  const editedPixels = await result.resize(width, height, { fit: "fill" })
    .toColourspace("srgb").ensureAlpha().raw().toBuffer();

  for (let index = 0; index < stencil.length; index++) {
    if (stencil[index] === 255) continue;
    const offset = index * 4;
    editedPixels[offset] = pixels[offset];
    editedPixels[offset + 1] = pixels[offset + 1];
    editedPixels[offset + 2] = pixels[offset + 2];
    editedPixels[offset + 3] = pixels[offset + 3];
  }

  const png = await sharp(editedPixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
