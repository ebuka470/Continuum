import { describe, expect, it } from 'vitest';
import { compileContext } from '../src/domain/context-compiler.js';

describe('compileContext', () => {
  it('preserves confirmed decisions and marks proposed state separately', () => {
    const result = compileContext({
      workspace: { id: 'w1', name: 'Continuum', description: '', goal: 'Cross-device continuity', state_version: 4 },
      task: 'Review backend architecture',
      targetPlatform: 'claude',
      decisions: [
        { id: 'd1', title: 'Backend', description: 'Supabase', status: 'confirmed' },
        { id: 'd2', title: 'Queue', description: 'Consider a queue', status: 'proposed' }
      ],
      constraints: [], rejectedOptions: [], questions: [], implementation: [], maxItems: 20
    });
    expect(result.confirmed_decisions).toHaveLength(1);
    expect(result.confirmed_decisions[0]?.id).toBe('d1');
    expect(result.operating_rules.join(' ')).toContain('Proposed decisions are not approved');
  });
});
