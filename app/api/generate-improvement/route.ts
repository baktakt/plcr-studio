import { NextRequest, NextResponse } from "next/server";
import {
  generateGeminiImage,
  imageErrorResponse,
  ImageRequestError,
  requireGeminiKey,
  resolveImageSettings,
  parseImageDataUrl,
} from "@/lib/geminiImages";
import { prepareHardMask, restoreProtectedPixels } from "@/lib/hardMask";
import { HARD_MASK_MODEL } from "@/lib/imageModels";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    const { image, mask, prompt, model, quality, aspectRatio } = await request.json();
    if (!image || typeof prompt !== "string" || !prompt.trim()) {
      throw new ImageRequestError("Missing required parameters (image or prompt)");
    }

    const apiKey = requireGeminiKey();
    const source = parseImageDataUrl(image);

    if (mask !== undefined) {
      const settings = resolveImageSettings({ model });
      if (settings.model !== HARD_MASK_MODEL) {
        throw new ImageRequestError("Masked edits require Nano Banana 3.");
      }

      const maskImage = parseImageDataUrl(mask);
      const prepared = await prepareHardMask(source, maskImage);
      const result = await generateGeminiImage({
        apiKey,
        prompt: `Edit only the part of the image marked white in the mask. Keep the camera and framing fixed. ${prompt}`,
        settings,
        images: [prepared.source],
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
