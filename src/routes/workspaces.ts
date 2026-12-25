import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { workspaceCreateSchema, uuidSchema } from '../domain/schemas.js';

export async function workspaceRoutes(app: FastifyInstance) {
  app.get('/api/auth-context', async (request, reply) => {
    const { client, user } = request.auth!;
    const { data, error } = await client.rpc('continuum_auth_context_probe');
    if (error) return reply.code(500).send({ error: 'auth_context_probe_failed', message: error.message });
    return { api_user_id: user.id, database_context: data };
  });

  app.post('/api/workspaces', async (request, reply) => {
    const body = workspaceCreateSchema.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: 'validation_error', details: body.error.flatten() });
    const { client, user } = request.auth!;
    const workspaceId = randomUUID();
    const { error: insertError } = await client.from('workspaces').insert({
      ...body.data, id: workspaceId, owner_id: user.id
    });
    if (insertError) {
      return reply.code(400).send({
        error: 'workspace_insert_failed', message: insertError.message
      });
    }
    const { data, error: readError } = await client.from('workspaces')
      .select('*').eq('id', workspaceId).single();
    if (readError) {
      return reply.code(500).send({
        error: 'workspace_readback_failed', workspace_id: workspaceId,
        message: readError.message
      });
    }
    return reply.code(201).send({ workspace: data });
  });

  app.get('/api/workspaces', async (request, reply) => {
    const { client } = request.auth!;
    const { data, error } = await client.from('workspaces')
      .select('id,name,description,goal,state_version,owner_id,created_at,updated_at')
      .order('updated_at', { ascending: false });
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { workspaces: data };
  });

  app.get('/api/workspaces/:id/state', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const id = params.data.id;
    const [workspace, decisions, constraints, rejected, questions, implementation, alerts] = await Promise.all([
      client.from('workspaces').select('*').eq('id', id).maybeSingle(),
      client.from('decisions').select('*').eq('workspace_id', id).order('updated_at', { ascending: false }),
      client.from('constraints').select('*').eq('workspace_id', id).order('created_at', { ascending: false }),
      client.from('rejected_options').select('*').eq('workspace_id', id).order('rejected_at', { ascending: false }),
      client.from('open_questions').select('*').eq('workspace_id', id).order('created_at', { ascending: false }),
      client.from('implementation_items').select('*').eq('workspace_id', id).order('updated_at', { ascending: false }),
      client.from('drift_alerts').select('*').eq('workspace_id', id).eq('status', 'open').order('created_at', { ascending: false })
    ]);
    const failure = [workspace, decisions, constraints, rejected, questions, implementation, alerts].find((r) => r.error);
    if (failure?.error) return reply.code(400).send({ error: 'database_error', message: failure.error.message });
    if (!workspace.data) return reply.code(404).send({ error: 'not_found' });
    return {
      workspace: workspace.data,
      decisions: decisions.data,
      constraints: constraints.data,
      rejected_options: rejected.data,
      open_questions: questions.data,
      implementation_state: implementation.data,
      drift_alerts: alerts.data
    };
  });
}
