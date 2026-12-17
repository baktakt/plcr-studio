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

export async function POST(request: NextRequest) {
  try {
    const { sketchImage, environmentImage, productImages, prompt, isFirstIteration, model, quality, aspectRatio } = await readJsonBody(request);
    if (!sketchImage || !environmentImage || typeof prompt !== "string" || !prompt.trim()) {
      throw new ImageRequestError("Missing required parameters (sketchImage, environmentImage, or prompt)");
    }

    const apiKey = requireGeminiKey();
    const settings = resolveImageSettings({ model, quality, aspectRatio });
    const references = isFirstIteration && Array.isArray(productImages) ? productImages : [];
    const images = [sketchImage, environmentImage, ...references].map(parseImageDataUrl);
    const productCount = references.length;
    const hasProductImages = productCount > 0;
    const productImageLabels = references.map((_, index) =>
      `Image ${String.fromCharCode(67 + index)} = Product reference (angle ${index + 1})`,
    ).join("\n");

    const contentPrompt = `Image A = Sketch with annotations (arrows, circles, text showing placement)
Image B = Environment (BASE IMAGE - edit this one)
${productImageLabels}

TASK:
Edit Image B only by ${hasProductImages ? `compositing the product into the scene at the position indicated in Image A. ${productCount > 1 ? `You have ${productCount} reference images showing different angles of the same product - use them to understand the product's full appearance and choose the best angle/perspective for the composition.` : ''}` : 'modifying it according to Image A annotations'}.

CRITICAL RULES:
1. Use Image B as the BASE - edit only this image
2. ${hasProductImages ? 'Place the product EXACTLY where arrows point in Image A' : 'Follow arrows and annotations in Image A for modifications'}
3. Match perspective, scale, lighting, and shadows to Image B
4. Remove ALL annotations (arrows, circles, text, rectangles)
5. Output a SINGLE FINAL IMAGE ONLY — no collage, no side-by-side, do not include Image A${hasProductImages ? ' or the product reference images' : ''} as separate panels
6. Keep the EXACT resolution and aspect ratio of Image B (no crop, no resize)
7. Maintain photorealism and natural integration
${productCount > 1 ? '8. Use all product reference images to understand the complete product, but only composite ONE instance of the product into the scene' : ''}

User Instructions: ${prompt}`;

    const generatedImage = await generateGeminiImage({ apiKey, prompt: contentPrompt, settings, images });
    return NextResponse.json({ status: "success", generatedImage });
  } catch (error) {
    return imageErrorResponse(error);
  }
}
