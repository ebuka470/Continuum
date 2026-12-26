import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/config.js', () => ({
  config: {
    GEMINI_API_KEY: 'test-api-key',
    GEMINI_MODEL: 'gemini-3.5-flash-lite'
  }
}));

import { config } from '../src/config.js';
import { extractDecisionCandidates } from '../src/services/extraction.js';

describe('extractDecisionCandidates', () => {
  beforeEach(() => {
    config.GEMINI_API_KEY = 'test-api-key';
    config.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('skips extraction when Gemini is not configured', async () => {
    config.GEMINI_API_KEY = '';
    await expect(extractDecisionCandidates('A conversation')).rejects.toThrow(/Gemini extraction is not configured/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('parses candidates and bounds fields before returning them', async () => {
    const modelOutput = {
      candidates: [{
        title: '  Use Supabase  ',
        description: 'Backend platform',
        category: 'architecture',
        reason: 'Explicitly selected by the user',
        confidence: 1.7
      }, {
        title: '   ',
        description: 'This row should be ignored',
        category: 'general',
        reason: '',
        confidence: 0.4
      }]
    };
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(modelOutput) }] } }]
    }), { status: 200 }));

    const result = await extractDecisionCandidates('Use Supabase for the backend.');

    expect(result).toEqual([{
      title: 'Use Supabase',
      description: 'Backend platform',
      category: 'architecture',
      reason: 'Explicitly selected by the user',
      confidence: 1
    }]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/models/gemini-3.5-flash-lite:generateContent'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-goog-api-key': 'test-api-key' }),
        body: expect.stringContaining('"thinkingLevel":"MINIMAL"')
      })
    );
    const requestBody = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(requestBody.generationConfig).not.toHaveProperty('temperature');
  });

  it('returns an empty list when the model has no candidate text', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      candidates: [{ content: { parts: [] } }]
    }), { status: 200 }));
    await expect(extractDecisionCandidates('Nothing to extract')).resolves.toEqual([]);
  });

  it('surfaces provider failures to the ingestion error handler', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('temporarily unavailable', { status: 503 }));
    await expect(extractDecisionCandidates('A conversation'))
      .rejects.toThrow('Gemini extraction returned HTTP 503');
  });
});
