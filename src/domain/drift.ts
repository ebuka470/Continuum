export type DecisionLike = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
};

export type CandidateLike = {
  id: string;
  title: string;
  description: string;
  category: string;
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function detectDecisionDrift(
  confirmed: DecisionLike[],
  candidates: CandidateLike[],
  sourcePlatform: string
) {
  const alerts: Array<{
    category: 'direct_contradiction' | 'decision_regression';
    severity: 'medium' | 'high';
    existing_decision_id: string;
    candidate_id: string;
    title: string;
    explanation: string;
    source_platform: string;
  }> = [];

  for (const candidate of candidates) {
    const candidateText = normalize(`${candidate.title} ${candidate.description}`);
    for (const decision of confirmed) {
      if (decision.status !== 'confirmed') continue;
      const existingText = normalize(`${decision.title} ${decision.description}`);
      const sameTopic = normalize(decision.title) === normalize(candidate.title)
        || (decision.category !== 'general' && decision.category === candidate.category);
      if (!sameTopic) continue;

      const mentionsSupabase = /\bsupabase\b/.test(candidateText);
      const mentionsFirebase = /\bfirebase\b/.test(candidateText);
      const mentionsPostgres = /\bpostgres(?:ql)?\b/.test(candidateText);
      const existingSupabase = /\bsupabase\b/.test(existingText);
      const directConflict = (existingSupabase && mentionsFirebase) || (mentionsSupabase && /\bfirebase\b/.test(existingText))
        || (mentionsPostgres && /\bmongodb\b/.test(existingText));

      if (directConflict) {
        alerts.push({
          category: 'direct_contradiction',
          severity: 'high',
          existing_decision_id: decision.id,
          candidate_id: candidate.id,
          title: `Potential conflict: ${decision.title}`,
          explanation: `A new ${sourcePlatform} candidate appears to propose a different technology or approach from the confirmed decision “${decision.title}”. This is a deterministic signal, not an automatic state change. Review both sources before resolving it.`,
          source_platform: sourcePlatform
        });
      } else if (normalize(decision.title) === normalize(candidate.title)) {
        alerts.push({
          category: 'decision_regression',
          severity: 'medium',
          existing_decision_id: decision.id,
          candidate_id: candidate.id,
          title: `Revisit confirmed decision: ${decision.title}`,
          explanation: `A new candidate addresses the same topic as a confirmed decision. Check whether it is a compatible refinement or a proposed reversal.`,
          source_platform: sourcePlatform
        });
      }
    }
  }
  return alerts;
}
