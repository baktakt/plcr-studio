import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '../route';
import { NextRequest } from 'next/server';

// Create mock function for generateContent
const mockGenerateContent = vi.fn();
const mockFetch = vi.fn<typeof fetch>();

// Mock Google GenAI
vi.mock('@google/genai', () => {
  return {
    Modality: { IMAGE: 'IMAGE' },
    GoogleGenAI: class {
      models = { generateContent: mockGenerateContent };
    },
  };
});

describe('/api/generate-environment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGenerateContent.mockReset();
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
      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.status).toBe('error');
      expect(data.message).toBe('Missing prompt');
    });

    it('should return 500 if GEMINI_API_KEY is not configured', async () => {
      delete process.env.GEMINI_API_KEY;

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({ prompt: 'test prompt' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.status).toBe('error');
      expect(data.message).toBe('GEMINI_API_KEY not configured');
    });
  });

  describe('Model and Config Parameters', () => {
    it('should use default model when not specified', async () => {
      mockGenerateContent.mockResolvedValue({
        candidates: [{
          content: { parts: [{ text: 'Enhanced prompt' }] },
        }],
      });

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({ prompt: 'test room' }),
      });

      await POST(request);

      expect(mockGenerateContent).toHaveBeenCalledOnce();
      expect(mockGenerateContent.mock.calls[0][0].model).toBe('gemini-3.5-flash-lite');
      const payload = JSON.parse(String(mockFetch.mock.calls[0][1]?.body));
      expect(payload.model).toBe('gemini-nano-banana-3');
    });

    it('should upgrade the previous Pro model ID to the supported model', async () => {
      mockGenerateContent.mockResolvedValue({
        candidates: [{
          content: { parts: [{ text: 'Enhanced prompt' }] },
        }],
      });

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({
          prompt: 'test room',
          model: 'gemini-3-pro-image-preview',
        }),
      });

      await POST(request);

      const imageGenerationCall = mockGenerateContent.mock.calls[1][0];
      expect(imageGenerationCall.model).toBe('gemini-3-pro-image');
    });

    it('should include imageConfig when quality and aspectRatio are provided', async () => {
      mockGenerateContent.mockResolvedValue({
        candidates: [{
          content: { parts: [{ text: 'Enhanced prompt' }] },
        }],
      });

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({
          prompt: 'test room',
          model: 'gemini-3.1-flash-image',
          quality: '2K',
          aspectRatio: '16:9',
        }),
      });

      await POST(request);

      const imageGenerationCall = mockGenerateContent.mock.calls[1][0];
      expect(imageGenerationCall.config.imageConfig).toEqual({
        imageSize: '2K',
        aspectRatio: '16:9',
      });
    });

    it('should honor aspect ratio with the supported Pro model', async () => {
      mockGenerateContent.mockResolvedValue({
        candidates: [{
          content: { parts: [{ text: 'Enhanced prompt' }] },
        }],
      });

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({
          prompt: 'test room',
          model: 'gemini-3-pro-image-preview',
          quality: '2K',
          aspectRatio: '16:9',
        }),
      });

      await POST(request);

      const imageGenerationCall = mockGenerateContent.mock.calls[1][0];
      expect(imageGenerationCall.config.imageConfig).toEqual({
        imageSize: '2K',
        aspectRatio: '16:9',
      });
    });
  });

  describe('Successful Generation', () => {
    it('should return success response with imageUrl and enhancedPrompt', async () => {
      mockGenerateContent
        .mockResolvedValueOnce({
          // Prompt enhancement response
          candidates: [{
            content: {
              parts: [{ text: 'A photorealistic, high-resolution modern living room' }],
            },
          }],
        })
        .mockResolvedValueOnce({
          // Image generation response
          candidates: [{
            content: {
              parts: [{
                inlineData: {
                  mimeType: 'image/png',
                  data: 'base64encodedimagedata',
                },
              }],
            },
            finishReason: 'STOP',
          }],
        });

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({ prompt: 'modern living room' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('success');
      expect(data.imageUrl).toBe('data:image/png;base64,base64encodedimagedata');
      expect(data.enhancedPrompt).toBe('A photorealistic, high-resolution modern living room');
    });
  });

  describe('Error Handling', () => {
    it('should handle API errors gracefully', async () => {
      mockGenerateContent.mockRejectedValue(new Error('API Error'));

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({ prompt: 'test room' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.status).toBe('error');
      expect(data.message).toBe('API Error');
    });

    it('should handle IMAGE_OTHER finish reason', async () => {
      mockGenerateContent
        .mockResolvedValueOnce({
          candidates: [{ content: { parts: [{ text: 'Enhanced' }] } }],
        })
        .mockResolvedValueOnce({
          candidates: [{
            finishReason: 'IMAGE_OTHER',
            finishMessage: 'Image generation blocked',
          }],
        });

      const request = new NextRequest('http://localhost:3000/api/generate-environment', {
        method: 'POST',
        body: JSON.stringify({ prompt: 'test room', model: 'gemini-3.1-flash-image' }),
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.status).toBe('error');
      expect(data.message).toBe('Image generation blocked');
    });
  });
});
