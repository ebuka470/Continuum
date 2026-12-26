import { describe, expect, it } from 'vitest';
import { inspectSharedLinkUrl, parseSharedConversation } from '../src/services/shared-links.js';

describe('shared conversation links', () => {
  it('accepts only supported HTTPS public-share URL shapes', () => {
    expect(inspectSharedLinkUrl('https://chatgpt.com/share/abc-123').provider).toBe('chatgpt');
    expect(inspectSharedLinkUrl('https://claude.ai/share/abc123').provider).toBe('claude');
    expect(inspectSharedLinkUrl('https://gemini.google.com/share/abc123').provider).toBe('gemini');
    expect(() => inspectSharedLinkUrl('http://chatgpt.com/share/abc')).toThrow(/HTTPS/);
    expect(() => inspectSharedLinkUrl('https://chatgpt.com/c/abc')).toThrow(/public conversation share URL/);
    expect(() => inspectSharedLinkUrl('https://example.com/share/abc')).toThrow(/not supported/);
    expect(() => inspectSharedLinkUrl('https://user:pass@claude.ai/share/abc')).toThrow(/HTTPS/);
  });

  it('extracts role-labelled messages from embedded public page JSON', () => {
    const payload = {
      messages: [
        { author: { role: 'user' }, content: { parts: ['Keep the API consent-based.'] } },
        { author: { role: 'assistant' }, content: { parts: ['Only import after the user reviews the preview.'] } }
      ]
    };
    const html = '<html><head><title>Project discussion</title><script type="application/json">' +
      JSON.stringify(payload) + '</script></head><body></body></html>';
    const result = parseSharedConversation(html, 'chatgpt');
    expect(result.title).toBe('Project discussion');
    expect(result.message_count).toBe(2);
    expect(result.content).toContain('User:\nKeep the API consent-based.');
    expect(result.content).toContain('Assistant:\nOnly import after the user reviews the preview.');
  });

  it('does not mistake a shell-only page for a readable conversation', () => {
    expect(() => parseSharedConversation('<html><body><nav>Sign in Home</nav></body></html>', 'claude'))
      .toThrow(/conversation text was not available/);
  });
});
