import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '../route';
import { NextRequest } from 'next/server';

const mockFetch = vi.fn<typeof fetch>();

function request(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/generate-improvement', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

describe('/api/generate-improvement (unmasked)', () => {
  const image = 'data:image/png;base64,aW1hZ2U=';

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
    it('should return 400 if image is missing', async () => {
      const response = await POST(request({ prompt: 'Make it brighter' }));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.message).toContain('Missing required parameters');
    });

    it('should return 500 if GEMINI_API_KEY is not configured', async () => {
      vi.stubEnv('GEMINI_API_KEY', '');
      const response = await POST(request({ image, prompt: 'Make it brighter' }));

      expect(response.status).toBe(500);
      expect((await response.json()).message).toBe('GEMINI_API_KEY not configured');
    });

    it('should return 413 with a clear message when the body was cut off', async () => {
      const truncated = new NextRequest('http://localhost:3000/api/generate-improvement', {
        method: 'POST',
        body: '{"image":"data:image/png;base64,AAAA',
      });
      const response = await POST(truncated);

      expect(response.status).toBe(413);
      expect((await response.json()).message).toContain('too large');
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should reject an unknown image size', async () => {
      const response = await POST(request({ image, prompt: 'Make it brighter', quality: '16K' }));

      expect(response.status).toBe(400);
      expect((await response.json()).message).toBe('Unsupported image size.');
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('Successful Generation', () => {
    it('should return the edited image at the chosen size', async () => {
      mockFetch.mockResolvedValue(Response.json({
        steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/jpeg', data: 'modifiedimagedata' }] }],
      }));

      const response = await POST(request({ image, prompt: 'Add more contrast', quality: '1K' }));
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.generatedImage).toBe('data:image/jpeg;base64,modifiedimagedata');
      const payload = JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
      expect(payload.model).toBe('gemini-nano-banana-3');
      expect(payload.response_format.image_size).toBe('1K');
    });
  });

  describe('Error Handling', () => {
    it('reports the model text when no image comes back', async () => {
      mockFetch.mockResolvedValue(Response.json({
        steps: [{ type: 'model_output', content: [{ type: 'text', text: 'I cannot edit this image.' }] }],
      }));

      const response = await POST(request({ image, prompt: 'Make it brighter' }));
      const data = await response.json();

      expect(response.status).toBe(502);
      expect(data.message).toBe('Gemini returned no image: I cannot edit this image.');
    });
  });
});
