import { createHash, createHmac } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { ingestSchema, uuidSchema } from '../domain/schemas.js';
import { detectDecisionDrift } from '../domain/drift.js';
import { extractDecisionCandidates } from '../services/extraction.js';

export async function ingestRoutes(app: FastifyInstance) {
  app.get('/api/workspaces/:workspaceId/candidates', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const { data, error } = await client.from('decision_candidates').select('*')
      .eq('workspace_id', params.data.workspaceId).eq('status', 'pending')
      .order('created_at', { ascending: false }).limit(50);
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { candidates: data };
  });

  app.post('/api/ingest', async (request, reply) => {
    const parsed = ingestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const input = parsed.data;
    if (!config.GEMINI_API_KEY) {
      return reply.code(503).send({
        error: 'extraction_not_configured',
        message: 'Conversation text was received, but automated extraction is unavailable. Configure GEMINI_API_KEY before importing.'
      });
    }
    const contentHash = createHash('sha256').update(input.content).digest('hex');
    const rawKey = request.headers['idempotency-key'];
    const idempotencyHash = typeof rawKey === 'string'
      ? createHmac('sha256', config.IDEMPOTENCY_SECRET).update(rawKey).digest('hex')
      : null;

    if (idempotencyHash) {
      const { data: prior } = await client.from('ingestion_events').select('id,extraction_status')
        .eq('workspace_id', input.workspace_id).eq('idempotency_key_hash', idempotencyHash).maybeSingle();
      if (prior) return reply.code(200).send({ ingestion_event_id: prior.id, duplicate: true, status: prior.extraction_status });
    }

    const { data: event, error: eventError } = await client.from('ingestion_events').insert({
      workspace_id: input.workspace_id, actor_id: user.id, source_platform: input.source_platform,
      ...(input.source_conversation !== undefined ? { source_conversation: input.source_conversation } : {}),
      content_sha256: contentHash,
      idempotency_key_hash: idempotencyHash, metadata: input.metadata, extraction_status: 'received'
    }).select('*').single();
    if (eventError) return reply.code(400).send({ error: 'database_error', message: eventError.message });

    try {
      const extracted = await extractDecisionCandidates(input.content);
      const rows = extracted.map((candidate) => ({
        ...candidate, workspace_id: input.workspace_id, ingestion_event_id: event.id,
        source_platform: input.source_platform, status: 'pending' as const
      }));
      const { data: candidates, error: candidateError } = rows.length
        ? await client.from('decision_candidates').insert(rows).select('*')
        : { data: [], error: null };
      if (candidateError) throw candidateError;

      const { data: confirmed } = await client.from('decisions').select('id,title,description,category,status')
        .eq('workspace_id', input.workspace_id).eq('status', 'confirmed');
      const alerts = detectDecisionDrift(confirmed ?? [], candidates ?? [], input.source_platform);
      if (alerts.length) {
        const { error } = await client.from('drift_alerts').insert(alerts.map((a) => ({
          ...a, workspace_id: input.workspace_id
        })));
        if (error) throw error;
      }
      await client.from('ingestion_events').update({ extraction_status: 'processed' }).eq('id', event.id);
      await client.from('history_events').insert({
        workspace_id: input.workspace_id, actor_id: user.id, event_type: 'conversation.ingested',
        entity_type: 'ingestion_event', entity_id: event.id,
        summary: `Captured ${input.source_platform} conversation metadata`,
        details: { content_sha256: contentHash, candidate_count: candidates?.length ?? 0, raw_content_retained: false }
      });
      return reply.code(201).send({
        ingestion_event_id: event.id, candidate_count: candidates?.length ?? 0,
        candidates, drift_alerts: alerts, raw_content_retained: false,
        extraction_configured: Boolean(config.GEMINI_API_KEY)
      });
    } catch (error) {
      await client.from('ingestion_events').update({
        extraction_status: 'failed',
        extraction_error: error instanceof Error ? error.message.slice(0, 1000) : 'Unknown extraction error'
      }).eq('id', event.id);
      return reply.code(502).send({
        error: 'ingestion_processing_failed',
        ingestion_event_id: event.id,
        message: error instanceof Error ? error.message.slice(0, 500) : 'Conversation processing failed.'
      });
    }
  });

  app.post('/api/candidates/:id/accept', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const { data: decisionId, error } = await client.rpc('accept_decision_candidate', {
      target_candidate_id: params.data.id
    });
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    const { data: decision, error: fetchError } = await client.from('decisions').select('*').eq('id', decisionId).single();
    if (fetchError) return reply.code(400).send({ error: 'database_error', message: fetchError.message });
    return reply.code(201).send({ decision, requires_explicit_confirmation: true });
  });

  app.post('/api/candidates/:id/dismiss', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client, user } = request.auth!;
    const { data, error } = await client.from('decision_candidates')
      .update({ status: 'dismissed', reviewed_by: user.id, reviewed_at: new Date().toISOString() })
      .eq('id', params.data.id).eq('status', 'pending').select('*').maybeSingle();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    if (!data) return reply.code(409).send({ error: 'conflict', message: 'Candidate is missing or already reviewed.' });
    return { candidate: data };
  });
}
