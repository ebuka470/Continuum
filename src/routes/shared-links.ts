import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authPreHandler } from '../plugins/auth.js';
import { resolveSharedConversation } from '../services/shared-links.js';

const inputSchema = z.object({
  workspace_id: z.string().uuid(),
  url: z.string().trim().min(1).max(2048)
}).strict();

export async function sharedLinkRoutes(app: FastifyInstance) {
  app.post('/api/shared-links/resolve', { preHandler: authPreHandler }, async (request, reply) => {
    const parsed = inputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client } = request.auth!;
    const { data: workspace, error } = await client.from('workspaces').select('id')
      .eq('id', parsed.data.workspace_id).maybeSingle();
    if (error || !workspace) return reply.code(404).send({ error: 'workspace_not_found' });
    try {
      const result = await resolveSharedConversation(parsed.data.url);
      return reply.send({ ...result, requires_user_approval: true, raw_content_retained: false });
    } catch (error) {
      return reply.code(422).send({
        error: 'shared_link_unavailable',
        message: error instanceof Error ? error.message : 'This shared conversation could not be read.'
      });
    }
  });
}
