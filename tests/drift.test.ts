import { describe, expect, it } from 'vitest';
import { detectDecisionDrift } from '../src/domain/drift.js';

describe('detectDecisionDrift', () => {
  it('flags a conflicting technology proposal against a confirmed decision', () => {
    const alerts = detectDecisionDrift(
      [{ id: 'd1', title: 'Backend platform', description: 'Use Supabase for the backend.', category: 'architecture', status: 'confirmed' }],
      [{ id: 'c1', title: 'Backend platform', description: 'Replace the backend with Firebase.', category: 'architecture' }],
      'claude'
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.category).toBe('direct_contradiction');
  });

  it('does not treat a proposed decision as authoritative', () => {
    const alerts = detectDecisionDrift(
      [{ id: 'd1', title: 'Backend platform', description: 'Use Supabase.', category: 'architecture', status: 'proposed' }],
      [{ id: 'c1', title: 'Backend platform', description: 'Use Firebase.', category: 'architecture' }],
      'chatgpt'
    );
    expect(alerts).toHaveLength(0);
  });
});
