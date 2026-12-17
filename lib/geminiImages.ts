import { GoogleGenAI, Modality } from "@google/genai";
import { NextResponse } from "next/server";
import {
  DEFAULT_IMAGE_MODEL,
  HARD_MASK_MODEL,
  IMAGE_ASPECT_RATIOS,
  imageModelFor,
  type ImageModelId,
} from "./imageModels";

const legacyModelIds = new Map([
  ["gemini-3.1-flash-image-preview", "gemini-3.1-flash-image"],
  ["gemini-3-pro-image-preview", "gemini-3-pro-image"],
]);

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

export function requireGeminiKey() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ImageRequestError("GEMINI_API_KEY not configured", 500);
  return apiKey;
}

interface ImageSettings {
  model: ImageModelId;
  quality?: string;
  aspectRatio?: string;
}

export function resolveImageSettings(options: {
  model?: string;
  quality?: string;
  aspectRatio?: string;
}): ImageSettings {
  const requestedModel = options.model || DEFAULT_IMAGE_MODEL;
  const model = imageModelFor(legacyModelIds.get(requestedModel) ?? requestedModel);
  if (!model) throw new ImageRequestError("Unsupported image model.");

  if (options.quality && !model.sizes.some((size) => size === options.quality)) {
    throw new ImageRequestError("This model does not support the requested image size.");
  }
  if (options.aspectRatio && !IMAGE_ASPECT_RATIOS.some((ratio) => ratio === options.aspectRatio)) {
    throw new ImageRequestError("Unsupported aspect ratio.");
  }

  return {
    model: model.id,
    quality: options.quality || undefined,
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
    content?: { type: string; mime_type?: string; data?: string }[];
  }[];
}

async function generateInteraction({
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
      model: settings.model,
      input: [...input, { type: "text", text: prompt }],
      response_modalities: ["text", "image"],
      response_format: {
        type: "image",
        ...(mask
          ? { mime_type: "image/png", image_size: "2K" }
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

  const image = result.steps
    ?.filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .find((part) => part.type === "image" && part.data && part.mime_type);
  if (!image) throw new ImageRequestError("Gemini returned no image.", 502);
  return `data:${image.mime_type};base64,${image.data}`;
}

export async function generateGeminiImage(options: GenerateImageOptions): Promise<string> {
  const { apiKey, prompt, settings, images = [], mask } = options;
  if (settings.model === HARD_MASK_MODEL) return generateInteraction(options);
  if (mask) throw new ImageRequestError("Masked edits require Nano Banana 3.");

  const ai = new GoogleGenAI({ apiKey });
  const result = await ai.models.generateContent({
    model: settings.model,
    contents: [...images.map((image) => ({ inlineData: image })), { text: prompt }],
    config: {
      responseModalities: [Modality.IMAGE],
      ...(settings.quality || settings.aspectRatio ? {
        imageConfig: { imageSize: settings.quality, aspectRatio: settings.aspectRatio },
      } : {}),
    },
  });
  const candidate = result.candidates?.[0];
  if (!candidate) throw new Error("No image generated from API");
  if (candidate.finishReason === "IMAGE_OTHER" || !candidate.content?.parts) {
    throw new ImageRequestError(candidate.finishMessage || "Could not generate image");
  }

  const image = candidate.content.parts.find((part) => part.inlineData?.data && part.inlineData.mimeType)?.inlineData;
  if (!image) throw new Error("No image data in response");
  return `data:${image.mimeType};base64,${image.data}`;
}

export async function enhanceImagePrompt(apiKey: string, instruction: string, prompt: string) {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: [{ text: instruction }],
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || prompt;
}
