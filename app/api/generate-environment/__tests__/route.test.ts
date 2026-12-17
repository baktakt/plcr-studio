import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '../route';
import { NextRequest } from 'next/server';

// Prompt enhancement still uses the Gemini SDK; image generation goes through fetch.
const mockGenerateContent = vi.fn();
const mockFetch = vi.fn<typeof fetch>();

vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: class {
      models = { generateContent: mockGenerateContent };
    },
  };
});

function request(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/generate-environment', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

function sentPayload() {
  return JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
}

describe('/api/generate-environment', () => {
  beforeEach(() => {
    mockGenerateContent.mockReset();
    mockGenerateContent.mockResolvedValue({
      candidates: [{ content: { parts: [{ text: 'A photorealistic, high-resolution modern living room' }] } }],
    });
    vi.stubEnv('GEMINI_API_KEY', 'test-api-key');
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
    mockFetch.mockResolvedValue(Response.json({
      steps: [{
        type: 'model_output',
        content: [{ type: 'image', mime_type: 'image/png', data: 'base64encodedimagedata' }],
      }],
    }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('Request Validation', () => {
    it('should return 400 if prompt is missing', async () => {
      const response = await POST(request({}));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.message).toBe('Missing prompt');
    });

    it('should return 500 if GEMINI_API_KEY is not configured', async () => {
      vi.stubEnv('GEMINI_API_KEY', '');
      const response = await POST(request({ prompt: 'test prompt' }));

      expect(response.status).toBe(500);
      expect((await response.json()).message).toBe('GEMINI_API_KEY not configured');
    });

    it('should reject the removed models', async () => {
      for (const model of ['gemini-3-pro-image-preview', 'gemini-3.1-flash-image']) {
        const response = await POST(request({ prompt: 'test room', model }));
        expect(response.status).toBe(400);
      }
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('Model and Config Parameters', () => {
    it('should enhance the prompt, then generate with Nano Banana 3', async () => {
      await POST(request({ prompt: 'test room' }));

      expect(mockGenerateContent).toHaveBeenCalledOnce();
      expect(mockGenerateContent.mock.calls[0][0].model).toBe('gemini-3.5-flash-lite');
      expect(sentPayload().model).toBe('gemini-nano-banana-3');
    });

    it('should pass size and aspect ratio through', async () => {
      await POST(request({ prompt: 'test room', quality: '8K', aspectRatio: '16:9' }));

      expect(sentPayload().response_format).toEqual({ type: 'image', image_size: '8K', aspect_ratio: '16:9' });
    });
  });

  describe('Successful Generation', () => {
    it('should return success response with imageUrl and enhancedPrompt', async () => {
      const response = await POST(request({ prompt: 'modern living room' }));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.imageUrl).toBe('data:image/png;base64,base64encodedimagedata');
      expect(data.enhancedPrompt).toBe('A photorealistic, high-resolution modern living room');
      expect(sentPayload().input.at(-1).text).toBe('A photorealistic, high-resolution modern living room');
    });
  });

  describe('Error Handling', () => {
    it('should handle prompt enhancement errors gracefully', async () => {
      mockGenerateContent.mockRejectedValue(new Error('API Error'));

      const response = await POST(request({ prompt: 'test room' }));
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.message).toBe('API Error');
    });

    it('should report when no image comes back', async () => {
      mockFetch.mockResolvedValue(Response.json({ steps: [] }));

      const response = await POST(request({ prompt: 'test room' }));

      expect(response.status).toBe(502);
      expect((await response.json()).message).toBe('Gemini returned no image.');
    });
  });
});
