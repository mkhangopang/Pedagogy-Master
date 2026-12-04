import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  sanitizeStreamMaterials,
  validateStreamImage,
} from './stream-safety';
import {
  normalizeHistoryForProvider,
  buildGeminiContents,
  SynthesizerCore,
  SynthesizerError,
} from './synthesizer-core';

const mockGenerateStream = vi.fn();

vi.mock('@google/genai', () => {
  class MockGoogleGenAI {
    private apiKey: string;
    constructor(opts: { apiKey: string }) {
      this.apiKey = opts.apiKey;
    }
    models = {
      generateContentStream: (args: any) => mockGenerateStream(this.apiKey, args),
      generateContent: vi.fn(),
    };
  }
  return {
    GoogleGenAI: MockGoogleGenAI,
    ThinkingLevel: {
      MINIMAL: 'MINIMAL',
      LOW: 'LOW',
      MEDIUM: 'MEDIUM',
      HIGH: 'HIGH',
    },
  };
});

describe('STREAM safety guard, multimodal synthesis & /api/ai error integrity', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY_1;
    delete process.env.GEMINI_API_KEY_2;
    delete process.env.API_KEY;
  });

  it('censors sharp, flammable, toxic, and inappropriate items into safe classroom equivalents', () => {
    const dirty = 'Use a box cutter, broken glass bottle, bleach, lighter fluid, matches, syringe, and cardboard tubes.';
    const res = sanitizeStreamMaterials(dirty);

    expect(res.hadHazards).toBe(true);
    expect(res.sanitizedText.toLowerCase()).not.toContain('box cutter');
    expect(res.sanitizedText.toLowerCase()).not.toContain('broken glass');
    expect(res.sanitizedText.toLowerCase()).not.toContain('bleach');
    expect(res.sanitizedText.toLowerCase()).not.toContain('lighter fluid');
    expect(res.sanitizedText.toLowerCase()).not.toContain('syringe');
    expect(res.sanitizedText).toContain('blunt-tip safety scissors');
    expect(res.sanitizedText).toContain('clear PET plastic bottle');
    expect(res.sanitizedText).toContain('non-toxic vinegar and baking soda solution');
    expect(res.sanitizedText).toContain('cardboard tubes');
    expect(res.replacements.length).toBeGreaterThanOrEqual(4);
  });

  it('validates allowed image MIME types and rejects unsafe or oversized payloads', () => {
    const validPng = validateStreamImage({
      mimeType: 'image/png',
      data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    });
    expect(validPng.ok).toBe(true);
    if (validPng.ok) {
      expect(validPng.image.mimeType).toBe('image/png');
      expect(validPng.image.data.startsWith('iVBOR')).toBe(true);
    }

    const svgAttempt = validateStreamImage({
      mimeType: 'image/svg+xml',
      data: 'PHN2Zz48L3N2Zz4=',
    });
    expect(svgAttempt.ok).toBe(false);

    const tooLarge = validateStreamImage({
      mimeType: 'image/jpeg',
      data: 'A'.repeat(6_000_000),
    });
    expect(tooLarge.ok).toBe(false);
  });

  it('normalizes blank history entries, merges consecutive same-role turns, and attaches inlineData images', () => {
    const normalized = normalizeHistoryForProvider([
      { role: 'user', content: 'First prompt' },
      { role: 'assistant', content: '   ' },
      { role: 'user', content: 'Follow-up' },
      { role: 'assistant', content: 'Valid answer' },
    ]);
    expect(normalized).toEqual([
      { role: 'user', content: 'First prompt\n\nFollow-up' },
      { role: 'assistant', content: 'Valid answer' },
    ]);

    const contents = buildGeminiContents('Analyze items', normalized, [
      { mimeType: 'image/png', data: 'abc123==' },
    ]);
    const lastTurn = contents[contents.length - 1];
    expect(lastTurn.role).toBe('user');
    expect(lastTurn.parts[0]).toEqual({ inlineData: { mimeType: 'image/png', data: 'abc123==' } });
    expect(lastTurn.parts[1]).toEqual({ text: 'Analyze items' });
  });

  it('rotates across configured Gemini keys on 429/403 and throws SynthesizerError instead of fake prose when all fail', async () => {
    process.env.GEMINI_API_KEY = 'key_one_invalid_0001';
    process.env.GEMINI_API_KEY_2 = 'key_two_healthy_0002';

    mockGenerateStream.mockImplementation(async (apiKey: string) => {
      if (apiKey === 'key_one_invalid_0001') {
        throw new Error('429 RESOURCE_EXHAUSTED');
      }
      return (async function* () {
        yield { text: 'Verified STREAM prototype plan.' };
      })();
    });

    const core = new SynthesizerCore();
    const chunks: string[] = [];
    for await (const c of core.synthesizeStream('Design cardboard turbine', { complexity: 2 })) {
      chunks.push(c);
    }
    expect(chunks.join('')).toContain('Verified STREAM prototype plan.');
    expect(mockGenerateStream.mock.calls.some((c) => c[0] === 'key_two_healthy_0002')).toBe(true);

    // When every key fails, verify it throws SynthesizerError instead of returning "high latency" prose
    mockGenerateStream.mockRejectedValue(new Error('429 RESOURCE_EXHAUSTED'));
    const failCore = new SynthesizerCore();
    const drain = async () => {
      for await (const _ of failCore.synthesizeStream('Failing prompt', { complexity: 2 })) {
        // should not yield fake warning prose
      }
    };
    await expect(drain()).rejects.toBeInstanceOf(SynthesizerError);
  });

  it('never appends Institutional Artifact footer or consumes quota when synthesis fails on /api/ai', async () => {
    vi.resetModules();
    const mockConsumeAi = vi.fn();
    const mockGetAiQuota = vi.fn().mockResolvedValue({
      allowed: true,
      isDeveloper: false,
      plan: 'free',
      limit: 12,
      used: 0,
      remaining: 12,
      globalUsed: 1,
      globalLimit: 1500,
      resetsAt: '2026-12-04T00:00:00.000Z',
    });

    vi.doMock('../../lib/supabase', () => ({
      supabase: {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'user-1', email: 'teacher@example.com' } },
            error: null,
          }),
        },
      },
      getSupabaseServerClient: vi.fn(() => ({
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({ data: { workspace_name: 'Demo School' } }),
            })),
          })),
        })),
      })),
    }));

    vi.doMock('../../lib/rate-limit/free-tier-guard', () => ({
      getAiQuotaStatus: mockGetAiQuota,
      checkAndConsumeAiQuota: mockConsumeAi,
      buildAiQuotaExceededMessage: vi.fn(() => 'Quota exceeded'),
      getStreamQuotaStatus: vi.fn(),
      checkAndConsumeStreamQuota: vi.fn(),
      buildStreamQuotaExceededMessage: vi.fn(),
    }));

    vi.doMock('../../lib/ai/multi-provider-router', () => ({
      generateAIResponseStream: async function* () {
        throw new Error('Upstream keys exhausted (429)');
      },
    }));

    const { POST } = await import('../../app/api/ai/route');
    const req = new NextRequest('http://localhost:3000/api/ai', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid_educator_jwt_token_123',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        toolType: 'master_plan',
        userInput: 'Design Grade 5 fractions lesson',
      }),
    });

    const res = await POST(req);
    const bodyText = await res.text();

    expect(res.status).toBe(200);
    expect(bodyText).toContain('"error"');
    expect(bodyText).not.toContain('Verified Alignment');
    expect(bodyText).not.toContain('Institutional Artifact');
    expect(mockConsumeAi).not.toHaveBeenCalled();
  });
});
