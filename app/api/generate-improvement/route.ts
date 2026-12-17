import { NextRequest, NextResponse } from "next/server";
import {
  generateGeminiImage,
  imageErrorResponse,
  ImageRequestError,
  readJsonBody,
  requireGeminiKey,
  resolveImageSettings,
  parseImageDataUrl,
} from "@/lib/geminiImages";
import { prepareHardMask, restoreProtectedPixels } from "@/lib/hardMask";
import { MAX_PRODUCT_REFERENCES } from "@/lib/imageModels";

export const maxDuration = 300;

function productPlacementPrompt(referenceCount: number, prompt: string) {
  const references = referenceCount > 1
    ? `Images 3 to ${referenceCount + 2} are reference photos of one product, from different angles.`
    : "Image 3 is a reference photo of the product.";
  return `Image 1 is the base image and image 2 is its mask. ${references}

Edit only the part of image 1 marked white in the mask. Keep the camera and framing fixed.
Place exactly one instance of the product inside the editable area, at a realistic size for the scene. The editable area is the most space it may take; it does not have to fill it, and the rest of the area should continue the scene naturally.
Reproduce the product exactly as in the references: same shape, proportions, colours, materials, label text and logos.
Match the scene's perspective, scale and lighting, and add natural contact shadows and reflections.
Do not copy the reference backgrounds. Output a single image.${prompt ? `\n\nUser instructions: ${prompt}` : ""}`;
}

export async function POST(request: NextRequest) {
  try {
    const { image, mask, prompt: rawPrompt, productImages, model, quality, aspectRatio } = await readJsonBody(request);
    const prompt = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
    const references = productImages === undefined ? [] : productImages;
    if (!Array.isArray(references) || references.length > MAX_PRODUCT_REFERENCES) {
      throw new ImageRequestError(`Send at most ${MAX_PRODUCT_REFERENCES} product reference images.`);
    }
    if (references.length > 0 && mask === undefined) {
      throw new ImageRequestError("Product references are only supported for masked edits.");
    }
    if (!image || (!prompt && references.length === 0)) {
      throw new ImageRequestError("Missing required parameters (image or prompt)");
    }

    const apiKey = requireGeminiKey();
    const source = parseImageDataUrl(image);

    if (mask !== undefined) {
      // Masked edits have a fixed size and keep the source's framing.
      const settings = resolveImageSettings({ model });

      const productReferences = references.map(parseImageDataUrl);
      const maskImage = parseImageDataUrl(mask);
      const prepared = await prepareHardMask(source, maskImage);
      const result = await generateGeminiImage({
        apiKey,
        prompt: productReferences.length > 0
          ? productPlacementPrompt(productReferences.length, prompt)
          : `Edit only the part of the image marked white in the mask. Keep the camera and framing fixed. ${prompt}`,
        settings,
        images: [prepared.source, ...productReferences],
        mask: prepared.mask,
      });
      const generatedImage = await restoreProtectedPixels(result, prepared);
      return NextResponse.json({ status: "success", generatedImage });
    }

    const generatedImage = await generateGeminiImage({
      apiKey,
      prompt: `Edit this image. Maintain the overall composition and only change what the user requests. Output a single modified image.\n\n${prompt}`,
      settings: resolveImageSettings({ model, quality, aspectRatio }),
      images: [source],
    });
    return NextResponse.json({ status: "success", generatedImage });
  } catch (error) {
    return imageErrorResponse(error);
  }
}
