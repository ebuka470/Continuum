import type { FastifyInstance } from 'fastify';
import { contextSchema, uuidSchema } from '../domain/schemas.js';\nimport { z } from 'zod';
import { compileContext } from '../domain/context-compiler.js';

export async function contextRoutes(app: FastifyInstance) {
  app.post('/api/context/pack', async (request, reply) => {
    const parsed = contextSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const input = parsed.data;
    const [workspace, decisions, constraints, rejected, questions, implementation] = await Promise.all([
      client.from('workspaces').select('*').eq('id', input.workspace_id).maybeSingle(),
      client.from('decisions').select('*').eq('workspace_id', input.workspace_id).in('status', ['confirmed','proposed','rejected']),
      client.from('constraints').select('*').eq('workspace_id', input.workspace_id),
      client.from('rejected_options').select('*').eq('workspace_id', input.workspace_id),
      client.from('open_questions').select('*').eq('workspace_id', input.workspace_id).eq('status', 'open'),
      client.from('implementation_items').select('*').eq('workspace_id', input.workspace_id)
    ]);
    const failed = [workspace, decisions, constraints, rejected, questions, implementation].find((r) => r.error);
    if (failed?.error) return reply.code(400).send({ error: 'database_error', message: failed.error.message });
    if (!workspace.data) return reply.code(404).send({ error: 'not_found' });

    const pack = compileContext({
      workspace: workspace.data, task: input.task, targetPlatform: input.target_platform,
      decisions: decisions.data ?? [], constraints: constraints.data ?? [],
      rejectedOptions: rejected.data ?? [], questions: questions.data ?? [],
      implementation: implementation.data ?? [], maxItems: input.max_items
    });
    const serialized = JSON.stringify(pack);
    const tokenEstimate = Math.ceil(serialized.length / 4);
    const { data: saved, error } = await client.from('context_packs').insert({
      workspace_id: input.workspace_id, created_by: user.id, target_platform: input.target_platform,
      task: input.task, state_version: workspace.data.state_version, content: pack, token_estimate: tokenEstimate
    }).select('id,workspace_id,target_platform,task,state_version,token_estimate,created_at').single();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { context_pack: saved, content: pack };
  });

  app.get('/api/context/packs/:workspace_id', async (request, reply) => {
    const params = z.object({ workspace_id: uuidSchema }).safeParse(request.params);
    const query = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) }).safeParse(request.query);
    if (!params.success || !query.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const { data, error } = await client.from('context_packs')
      .select('id,workspace_id,target_platform,task,state_version,token_estimate,created_at,content')
      .eq('workspace_id', params.data.workspace_id)
      .order('created_at', { ascending: false })
      .limit(query.data.limit);
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { context_packs: data ?? [] };
  });
}
