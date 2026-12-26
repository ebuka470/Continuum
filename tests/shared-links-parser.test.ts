import { describe, expect, it } from 'vitest';
import { inspectSharedLinkUrl, parseSharedConversation } from '../src/services/shared-links.js';

describe('shared conversation importer', () => {
  it('accepts only supported public share URL paths', () => {
    expect(inspectSharedLinkUrl('https://chatgpt.com/share/example-id').provider).toBe('chatgpt');
    expect(inspectSharedLinkUrl('https://chatgpt.com/s/t_6b30086a3a0881918cc0785be3b2563f').provider).toBe('chatgpt');
    expect(() => inspectSharedLinkUrl('https://chatgpt.com/c/private-chat')).toThrow(/public conversation share URL/i);
  });

  it('reads user and assistant turns from provider hydration JSON', () => {
    const hydration = {
      mapping: {
        one: { message: { author: { role: 'user' }, content: { parts: ['Use PostgreSQL for state persistence.'] } } },
        two: { message: { author: { role: 'assistant' }, content: { parts: ['Keep all captures explicitly approved.'] } } }
      }
    };
    const html = `<html><head><title>Architecture notes</title></head><body><script type="application/json" id="conversation-state">${JSON.stringify(hydration)}</script></body></html>`;
    const result = parseSharedConversation(html, 'chatgpt');
    expect(result.title).toBe('Architecture notes');
    expect(result.message_count).toBe(2);
    expect(result.content).toContain('User:\nUse PostgreSQL for state persistence.');
    expect(result.content).toContain('Assistant:\nKeep all captures explicitly approved.');
  });

  it('reads role-tagged server-rendered messages', () => {
    const html = `<main>
      <article data-message-author-role="user"><p>We need a stable data model for the workspace.</p></article>
      <article data-message-author-role="assistant"><p>Use a relational database and enforce access control.</p></article>
    </main>`;
    const result = parseSharedConversation(html, 'claude');
    expect(result.message_count).toBe(2);
    expect(result.content).toContain('We need a stable data model');
    expect(result.content).toContain('Use a relational database');
  });

  it('does not treat a page shell as readable conversation content', () => {
    expect(() => parseSharedConversation('<html><body><main>Sign in to continue</main></body></html>', 'gemini'))
      .toThrow(/conversation text was not available/i);
  });
});
