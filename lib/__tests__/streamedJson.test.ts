// @vitest-environment node
import { describe, expect, it } from "vitest";
import { streamedJson } from "../geminiImages";

describe("streamedJson", () => {
  it("streams a body larger than Vercel's 4.5 MB buffered limit in pieces", async () => {
    const image = `data:image/png;base64,${"A".repeat(6_000_000)}`;
    const response = streamedJson({ status: "success", generatedImage: image });

    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Content-Length")).toBeNull();

    const reader = response.body!.getReader();
    let chunks = 0;
    let text = "";
    const decoder = new TextDecoder();
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      chunks++;
      text += decoder.decode(next.value, { stream: true });
    }
    expect(chunks).toBeGreaterThan(1);
    expect(JSON.parse(text)).toEqual({ status: "success", generatedImage: image });
  });

  it("streams a small body", async () => {
    expect(await streamedJson({ status: "success" }).json()).toEqual({ status: "success" });
  });
});
