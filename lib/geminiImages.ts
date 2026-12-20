import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { IMAGE_ASPECT_RATIOS, IMAGE_MODEL, isImageSize, MASKED_EDIT_SIZE, type ImageSize } from "./imageModels";

export class ImageRequestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function imageErrorResponse(error: unknown) {
  const status = error instanceof ImageRequestError ? error.status : 500;
  const message = error instanceof Error ? error.message : "Image generation failed";
  return NextResponse.json({ status: "error", message }, { status });
}

/**
 * A success response, streamed: Vercel fails buffered function responses over 4.5 MB, and a
 * 2K PNG or a 4K/8K image is bigger than that. Streamed responses have no size limit there.
 */
export function streamedJson(body: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  const chunkSize = 1 << 20;
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      controller.enqueue(bytes.subarray(offset, offset + chunkSize));
      offset += chunkSize;
      if (offset >= bytes.length) controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/json" } });
}

/**
 * Parse a JSON request body. A body that does not parse is usually one Next.js cut off at
 * its size limit (`proxyClientMaxBodySize` in next.config.ts), so say that instead of
 * failing with a bare JSON syntax error.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJsonBody(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    throw new ImageRequestError(
      "The request could not be read. The images may be too large to send; try a smaller image or fewer product images.",
      413,
    );
  }
}

export function requireGeminiKey() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ImageRequestError("GEMINI_API_KEY not configured", 500);
  return apiKey;
}

interface ImageSettings {
  quality?: ImageSize;
  aspectRatio?: string;
}

export function resolveImageSettings(options: {
  model?: string;
  quality?: string;
  aspectRatio?: string;
}): ImageSettings {
  if (options.model && options.model !== IMAGE_MODEL) {
    throw new ImageRequestError("Unsupported image model. This app only uses Nano Banana 3.");
  }
  if (options.quality && !isImageSize(options.quality)) {
    throw new ImageRequestError("Unsupported image size.");
  }
  if (options.aspectRatio && !IMAGE_ASPECT_RATIOS.some((ratio) => ratio === options.aspectRatio)) {
    throw new ImageRequestError("Unsupported aspect ratio.");
  }

  return {
    quality: isImageSize(options.quality) ? options.quality : undefined,
    aspectRatio: options.aspectRatio || undefined,
  };
}

export interface InlineImage {
  data: string;
  mimeType: string;
}

export function parseImageDataUrl(value: unknown): InlineImage {
  const match = typeof value === "string" && /^data:(image\/[a-z+\d.-]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) throw new ImageRequestError("Expected an image encoded as a base64 data URL.");
  return { mimeType: match[1], data: match[2] };
}

interface GenerateImageOptions {
  apiKey: string;
  prompt: string;
  settings: ImageSettings;
  images?: InlineImage[];
  mask?: InlineImage;
}

interface InteractionResponse {
  error?: { message?: string };
  steps?: {
    type: string;
    content?: { type: string; mime_type?: string; data?: string; text?: string }[];
  }[];
}

export async function generateGeminiImage({
  apiKey,
  prompt,
  settings,
  images = [],
  mask,
}: GenerateImageOptions): Promise<string> {
  const inputImages = images.map(({ data, mimeType }) => ({
    type: "image",
    data,
    mime_type: mimeType,
  }));

  const input = mask
    ? [
        {
          ...inputImages[0],
          annotations: [{ type: "image_metadata", reference_type: "base_image" }],
        },
        {
          type: "image",
          data: mask.data,
          mime_type: mask.mimeType,
          annotations: [{ type: "image_metadata", reference_type: "mask" }],
        },
        // Extra images (e.g. product references) must stay untagged: the API only
        // accepts the base_image and mask reference types.
        ...inputImages.slice(1),
      ]
    : inputImages;

  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Api-Revision": "2026-05-20",
      "x-goog-api-key": apiKey,
    },
    signal: AbortSignal.timeout(300_000),
    body: JSON.stringify({
      model: IMAGE_MODEL,
      input: [...input, { type: "text", text: prompt }],
      response_modalities: ["text", "image"],
      response_format: {
        type: "image",
        ...(mask
          ? { mime_type: "image/png", image_size: MASKED_EDIT_SIZE }
          : { image_size: settings.quality, aspect_ratio: settings.aspectRatio }),
      },
    }),
  });
  const result = await response.json() as InteractionResponse;
  if (!response.ok) {
    throw new ImageRequestError(
      result.error?.message ?? "Gemini could not complete the image request.",
      response.status === 400 || response.status === 429 ? response.status : 502,
    );
  }

  const parts = result.steps
    ?.filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? []) ?? [];
  const image = parts.find((part) => part.type === "image" && part.data && part.mime_type);
  if (!image) {
    // When the model declines, its text usually says why.
    const reason = parts.filter((part) => part.type === "text" && part.text).map((part) => part.text).join(" ").trim();
    throw new ImageRequestError(reason ? `Gemini returned no image: ${reason}` : "Gemini returned no image.", 502);
  }
  return `data:${image.mime_type};base64,${image.data}`;
}

export async function enhanceImagePrompt(apiKey: string, instruction: string, prompt: string) {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: [{ text: instruction }],
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || prompt;
}
