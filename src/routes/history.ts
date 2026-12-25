import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { uuidSchema } from '../domain/schemas.js';

export async function historyRoutes(app: FastifyInstance) {
  app.get('/api/history/:workspaceId', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    const query = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }).safeParse(request.query);
    if (!params.success || !query.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const [events, versions] = await Promise.all([
      client.from('history_events').select('*').eq('workspace_id', params.data.workspaceId)
        .order('created_at', { ascending: false }).limit(query.data.limit),
      client.from('decision_versions').select('*').eq('workspace_id', params.data.workspaceId)
        .order('changed_at', { ascending: false }).limit(query.data.limit)
    ]);
    if (events.error || versions.error) return reply.code(400).send({ error: 'database_error', message: events.error?.message ?? versions.error?.message });
    return { events: events.data, decision_versions: versions.data };
  });
}
