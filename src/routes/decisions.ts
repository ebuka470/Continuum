import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { decisionCreateSchema, uuidSchema } from '../domain/schemas.js';

export async function decisionRoutes(app: FastifyInstance) {
  app.post('/api/workspaces/:workspaceId/decisions', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    const body = decisionCreateSchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'validation_error' });
    const { client, user } = request.auth!;
    const payload = {
      workspace_id: params.data.workspaceId,
      created_by: user.id,
      status: 'proposed' as const,
      title: body.data.title,
      description: body.data.description,
      category: body.data.category,
      source_platform: body.data.source_platform,
      reason: body.data.reason,
      ...(body.data.source_conversation !== undefined ? { source_conversation: body.data.source_conversation } : {}),
      ...(body.data.confidence !== undefined ? { confidence: body.data.confidence } : {})
    };
    const { data, error } = await client.from('decisions').insert(payload).select('*').single();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return reply.code(201).send({ decision: data });
  });

  app.post('/api/decisions/:id/confirm', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client, user } = request.auth!;
    const { data, error } = await client.from('decisions')
      .update({ status: 'confirmed', confirmed_by: user.id, confirmed_at: new Date().toISOString() })
      .eq('id', params.data.id).eq('status', 'proposed').select('*').maybeSingle();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    if (!data) return reply.code(409).send({ error: 'conflict', message: 'Decision is missing or is not proposed.' });
    return { decision: data };
  });

  app.post('/api/decisions/:id/reject', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const { data, error } = await client.from('decisions')
      .update({ status: 'rejected' }).eq('id', params.data.id).eq('status', 'proposed')
      .select('*').maybeSingle();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    if (!data) return reply.code(409).send({ error: 'conflict', message: 'Decision is missing or is not proposed.' });
    return { decision: data };
  });

  app.post('/api/decisions/:id/supersede', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    const body = decisionCreateSchema.extend({ reason: z.string().min(1).max(4000) }).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const { data, error } = await client.rpc('supersede_decision', {
      old_decision_id: params.data.id,
      new_title: body.data.title,
      new_description: body.data.description,
      new_category: body.data.category,
      new_reason: body.data.reason,
      new_source_platform: body.data.source_platform
    });
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return reply.code(201).send({ decision_id: data, status: 'confirmed', supersedes: params.data.id });
  });
}
