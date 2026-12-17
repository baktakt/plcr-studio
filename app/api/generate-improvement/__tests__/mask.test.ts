// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { POST } from "../route";

const width = 640;
const height = 512;

function imageUrl(data: Buffer) {
  return `data:image/png;base64,${data.toString("base64")}`;
}

function png(color: string) {
  return sharp({ create: { width, height, channels: 4, background: color } }).png().toBuffer();
}

function maskPng(pixels: Buffer, maskWidth = width) {
  return sharp(pixels, { raw: { width: maskWidth, height, channels: 1 } }).png().toBuffer();
}

function request(body: {
  image: string;
  mask?: string;
  model?: string;
  quality?: string;
  aspectRatio?: string;
  prompt?: string;
  productImages?: unknown;
}) {
  return new NextRequest("http://localhost:3000/api/generate-improvement", {
    method: "POST",
    body: JSON.stringify({ prompt: "Change the background.", ...body }),
  });
}

describe("masked image edits", () => {
  const mockFetch = vi.fn<typeof fetch>();
  let originalImage: string;

  beforeEach(async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-api-key");
    vi.stubGlobal("fetch", mockFetch);
    mockFetch.mockReset();
    originalImage = imageUrl(await png("#ff0000"));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends a hard mask to Nano Banana 3 and restores protected pixels in the final PNG", async () => {
    const mask = Buffer.alloc(width * height, 255);
    for (let row = 0; row < height; row++) mask.fill(0, row * width, row * width + width / 2);

    const aiOutput = await png("#0000ff");
    mockFetch.mockResolvedValue(Response.json({
      steps: [
        { type: "model_output", content: [{ type: "text", text: "Edited room" }] },
        { type: "model_output", content: [{ type: "image", mime_type: "image/png", data: aiOutput.toString("base64") }] },
      ],
    }));

    const response = await POST(request({
      image: originalImage,
      mask: imageUrl(await maskPng(mask)),
      quality: "8K",
      aspectRatio: "9:16",
    }));

    expect(response.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, options] = mockFetch.mock.calls[0];
    const payload = JSON.parse(String(options?.body));
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(new Headers(options?.headers).get("Api-Revision")).toBe("2026-05-20");
    expect(payload.model).toBe("gemini-nano-banana-3");
    expect(payload.input[0].annotations).toEqual([{ type: "image_metadata", reference_type: "base_image" }]);
    expect(payload.input[1].annotations).toEqual([{ type: "image_metadata", reference_type: "mask" }]);
    expect(payload.response_format).toEqual({ type: "image", mime_type: "image/png", image_size: "2K" });

    const sentMask = await sharp(Buffer.from(payload.input[1].data, "base64")).greyscale().raw().toBuffer();
    expect(sentMask.equals(mask)).toBe(true);

    const result = await response.json();
    const bytes = Buffer.from(result.generatedImage.split(",")[1], "base64");
    const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width, height, channels: 4 });
    expect([...data.subarray((width / 2 - 1) * 4, width / 2 * 4)]).toEqual([255, 0, 0, 255]);
    expect([...data.subarray(width / 2 * 4, (width / 2 + 1) * 4)]).toEqual([0, 0, 255, 255]);
  });

  it("rejects a mask of the wrong size before making a provider request", async () => {
    const mask = imageUrl(await maskPng(Buffer.alloc((width - 1) * height, 255), width - 1));
    const response = await POST(request({ image: originalImage, mask }));
    expect(response.status).toBe(400);
    expect((await response.json()).message).toContain("same dimensions");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("rejects a fully protected mask before making a provider request", async () => {
    const mask = imageUrl(await maskPng(Buffer.alloc(width * height)));
    const response = await POST(request({ image: originalImage, mask }));
    expect(response.status).toBe(400);
    expect((await response.json()).message).toContain("editable area");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("rejects masked edits on any other model", async () => {
    const mask = imageUrl(await maskPng(Buffer.alloc(width * height, 255)));
    const response = await POST(request({ image: originalImage, mask, model: "gemini-3-pro-image" }));
    expect(response.status).toBe(400);
    expect((await response.json()).message).toContain("Unsupported image model");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  describe("with product references", () => {
    async function halfMask() {
      const mask = Buffer.alloc(width * height, 255);
      for (let row = 0; row < height; row++) mask.fill(0, row * width, row * width + width / 2);
      return imageUrl(await maskPng(mask));
    }

    it("sends the references untagged after the base image and mask, with a placement prompt", async () => {
      mockFetch.mockResolvedValue(Response.json({
        steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: (await png("#0000ff")).toString("base64") }] }],
      }));
      const product = `data:image/jpeg;base64,${Buffer.from("product").toString("base64")}`;

      const response = await POST(request({
        image: originalImage,
        mask: await halfMask(),
        prompt: "",
        productImages: [product, product],
      }));

      expect(response.status).toBe(200);
      const payload = JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
      expect(payload.input).toHaveLength(5);
      expect(payload.input[0].annotations[0].reference_type).toBe("base_image");
      expect(payload.input[1].annotations[0].reference_type).toBe("mask");
      for (const reference of payload.input.slice(2, 4)) {
        expect(reference).toEqual({ type: "image", data: Buffer.from("product").toString("base64"), mime_type: "image/jpeg" });
      }
      const text = payload.input[4].text;
      expect(text).toContain("Images 3 to 4 are reference photos of one product");
      expect(text).toContain("Place exactly one instance of the product");
      expect(text).not.toContain("User instructions");
    });

    it("appends the user's notes to the placement prompt", async () => {
      mockFetch.mockResolvedValue(Response.json({
        steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: (await png("#0000ff")).toString("base64") }] }],
      }));
      await POST(request({ image: originalImage, mask: await halfMask(), prompt: "Label facing camera", productImages: [originalImage] }));
      const text = JSON.parse(String(mockFetch.mock.calls[0][1]?.body)).input.at(-1).text;
      expect(text).toContain("Image 3 is a reference photo of the product.");
      expect(text).toContain("User instructions: Label facing camera");
    });

    it("rejects too many references", async () => {
      const response = await POST(request({
        image: originalImage, mask: await halfMask(), productImages: Array(5).fill(originalImage),
      }));
      expect(response.status).toBe(400);
      expect((await response.json()).message).toContain("at most 4");
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("rejects references without a mask", async () => {
      const response = await POST(request({ image: originalImage, productImages: [originalImage] }));
      expect(response.status).toBe(400);
      expect((await response.json()).message).toContain("only supported for masked edits");
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("still requires a prompt when there are no references", async () => {
      const response = await POST(request({ image: originalImage, mask: await halfMask(), prompt: "  " }));
      expect(response.status).toBe(400);
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });
});
