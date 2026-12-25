import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { resolveDriftSchema, uuidSchema } from '../domain/schemas.js';
import { detectDecisionDrift } from '../domain/drift.js';

export async function driftRoutes(app: FastifyInstance) {
  app.get('/api/drift', async (request, reply) => {
    const query = z.object({ workspace_id: uuidSchema, status: z.enum(['open','kept_existing','approved_change','dismissed','deferred']).optional() }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    let builder = client.from('drift_alerts').select('*').eq('workspace_id', query.data.workspace_id).order('created_at', { ascending: false });
    if (query.data.status) builder = builder.eq('status', query.data.status);
    const { data, error } = await builder;
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { alerts: data };
  });

  app.post('/api/drift/check', async (request, reply) => {
    const body = z.object({ workspace_id: uuidSchema, source_platform: z.enum(['chatgpt','claude','gemini','user','other']).optional().default('other') }).safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const [confirmed, candidates] = await Promise.all([
      client.from('decisions').select('id,title,description,category,status').eq('workspace_id', body.data.workspace_id).eq('status', 'confirmed'),
      client.from('decision_candidates').select('id,title,description,category').eq('workspace_id', body.data.workspace_id).eq('status', 'pending')
    ]);
    if (confirmed.error || candidates.error) return reply.code(400).send({ error: 'database_error', message: confirmed.error?.message ?? candidates.error?.message });
    const detected = detectDecisionDrift(confirmed.data ?? [], candidates.data ?? [], body.data.source_platform);
    const { data: existing, error: existingError } = await client.from('drift_alerts').select('existing_decision_id,candidate_id,category')
      .eq('workspace_id', body.data.workspace_id).eq('status', 'open');
    if (existingError) return reply.code(400).send({ error: 'database_error', message: existingError.message });
    const fresh = detected.filter((item) => !(existing ?? []).some((row) =>
      row.existing_decision_id === item.existing_decision_id &&
      row.candidate_id === item.candidate_id && row.category === item.category
    ));
    if (!fresh.length) return { created: 0, alerts: [] };
    const { data, error } = await client.from('drift_alerts').insert(fresh.map((item) => ({
      ...item, workspace_id: body.data.workspace_id
    }))).select('*');
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { created: data.length, alerts: data };
  });

  app.post('/api/drift/:id/resolve', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    const body = resolveDriftSchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'validation_error' });
    const { client, user } = request.auth!;
    const { data, error } = await client.from('drift_alerts').update({
      status: body.data.resolution, resolution_note: body.data.resolution_note,
      resolved_by: user.id, resolved_at: new Date().toISOString()
    }).eq('id', params.data.id).eq('status', 'open').select('*').maybeSingle();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    if (!data) return reply.code(409).send({ error: 'conflict', message: 'Alert is missing or already resolved.' });
    return { alert: data };
  });
}
