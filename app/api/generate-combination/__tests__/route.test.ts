import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '../route';
import { NextRequest } from 'next/server';

const mockFetch = vi.fn<typeof fetch>();

function imageResponse(data: string) {
  return Response.json({
    steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/png', data }] }],
  });
}

function request(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/generate-combination', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

describe('/api/generate-combination', () => {
  const sketchImage = 'data:image/png;base64,c2tldGNo';
  const environmentImage = 'data:image/png;base64,ZW52';

  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-api-key');
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  describe('Request Validation', () => {
    it('should return 400 if sketchImage is missing', async () => {
      const response = await POST(request({ environmentImage, prompt: 'test prompt' }));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.status).toBe('error');
      expect(data.message).toContain('Missing required parameters');
    });

    it('should return 500 if GEMINI_API_KEY is not configured', async () => {
      vi.stubEnv('GEMINI_API_KEY', '');
      const response = await POST(request({ sketchImage, environmentImage, prompt: 'test' }));
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.message).toBe('GEMINI_API_KEY not configured');
    });

    it('should reject models other than Nano Banana 3', async () => {
      const response = await POST(request({ sketchImage, environmentImage, prompt: 'test', model: 'gemini-3-pro-image' }));

      expect(response.status).toBe(400);
      expect((await response.json()).message).toContain('Unsupported image model');
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('Successful Generation', () => {
    it('sends every image to Nano Banana 3 with the chosen size and aspect ratio', async () => {
      mockFetch.mockResolvedValue(imageResponse('generatedimagedata'));

      const response = await POST(request({
        sketchImage,
        environmentImage,
        productImages: ['data:image/jpeg;base64,cHJvZHVjdA=='],
        isFirstIteration: true,
        prompt: 'Composite product',
        quality: '4K',
        aspectRatio: '16:9',
      }));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.generatedImage).toBe('data:image/png;base64,generatedimagedata');

      const payload = JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
      expect(payload.model).toBe('gemini-nano-banana-3');
      expect(payload.input.filter((part: { type: string }) => part.type === 'image')).toHaveLength(3);
      expect(payload.response_format).toEqual({ type: 'image', image_size: '4K', aspect_ratio: '16:9' });
    });
  });

  describe('Error Handling', () => {
    it('passes on the provider error message', async () => {
      mockFetch.mockResolvedValue(Response.json({ error: { message: 'Quota exceeded' } }, { status: 429 }));

      const response = await POST(request({ sketchImage, environmentImage, prompt: 'test' }));
      const data = await response.json();

      expect(response.status).toBe(429);
      expect(data.message).toBe('Quota exceeded');
    });
  });
});
