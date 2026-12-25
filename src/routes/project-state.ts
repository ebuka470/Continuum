import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { uuidSchema, platformSchema } from '../domain/schemas.js';

const constraintSchema = z.object({
  workspace_id: uuidSchema,
  title: z.string().trim().min(1).max(240),
  description: z.string().max(12000).optional().default(''),
  category: z.string().trim().min(1).max(80).optional().default('general'),
  is_hard: z.boolean().optional().default(true),
  source_platform: platformSchema.optional().default('user'),
  source_reference: z.string().max(500).optional()
});
const rejectedSchema = z.object({
  workspace_id: uuidSchema,
  title: z.string().trim().min(1).max(240),
  description: z.string().max(12000).optional().default(''),
  reason: z.string().max(4000).optional().default(''),
  source_platform: platformSchema.optional().default('user'),
  source_reference: z.string().max(500).optional()
});
const questionSchema = z.object({
  workspace_id: uuidSchema,
  question: z.string().trim().min(1).max(2000),
  context: z.string().max(8000).optional().default('')
});
const implementationSchema = z.object({
  workspace_id: uuidSchema,
  title: z.string().trim().min(1).max(240),
  description: z.string().max(12000).optional().default(''),
  status: z.enum(['not_started','in_progress','blocked','completed']).optional().default('not_started'),
  source_reference: z.string().max(500).optional()
});

export async function projectStateRoutes(app: FastifyInstance) {
  app.post('/api/constraints', async (request, reply) => {
    const parsed = constraintSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const { source_reference, ...fields } = parsed.data;
    const { data, error } = await client.from('constraints').insert({
      ...fields, created_by: user.id,
      ...(source_reference !== undefined ? { source_reference } : {})
    }).select('*').single();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return reply.code(201).send({ constraint: data });
  });

  app.post('/api/rejected-options', async (request, reply) => {
    const parsed = rejectedSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const { source_reference, ...fields } = parsed.data;
    const { data, error } = await client.from('rejected_options').insert({
      ...fields, rejected_by: user.id,
      ...(source_reference !== undefined ? { source_reference } : {})
    }).select('*').single();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return reply.code(201).send({ rejected_option: data });
  });

  app.post('/api/open-questions', async (request, reply) => {
    const parsed = questionSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const { data, error } = await client.from('open_questions').insert({ ...parsed.data, created_by: user.id }).select('*').single();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return reply.code(201).send({ open_question: data });
  });

  app.patch('/api/open-questions/:id', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    const body = z.object({
      status: z.enum(['open','resolved','deferred']),
      resolution: z.string().max(4000).optional()
    }).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const update = {
      status: body.data.status,
      ...(body.data.resolution !== undefined ? { resolution: body.data.resolution } : {})
    };
    const { data, error } = await client.from('open_questions').update(update).eq('id', params.data.id).select('*').maybeSingle();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    if (!data) return reply.code(404).send({ error: 'not_found' });
    return { open_question: data };
  });

  app.post('/api/implementation-items', async (request, reply) => {
    const parsed = implementationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const { source_reference, ...fields } = parsed.data;
    const { data, error } = await client.from('implementation_items').insert({
      ...fields, created_by: user.id,
      ...(source_reference !== undefined ? { source_reference } : {})
    }).select('*').single();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return reply.code(201).send({ implementation_item: data });
  });

  app.patch('/api/implementation-items/:id', async (request, reply) => {
    const params = z.object({ id: uuidSchema }).safeParse(request.params);
    const body = z.object({
      title: z.string().trim().min(1).max(240).optional(),
      description: z.string().max(12000).optional(),
      status: z.enum(['not_started','in_progress','blocked','completed']).optional()
    }).strict().refine((value) => Object.keys(value).length > 0).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    const update = {
      ...(body.data.title !== undefined ? { title: body.data.title } : {}),
      ...(body.data.description !== undefined ? { description: body.data.description } : {}),
      ...(body.data.status !== undefined ? { status: body.data.status } : {})
    };
    const { data, error } = await client.from('implementation_items').update(update).eq('id', params.data.id).select('*').maybeSingle();
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    if (!data) return reply.code(404).send({ error: 'not_found' });
    return { implementation_item: data };
  });

  app.get('/api/candidates', async (request, reply) => {
    const query = z.object({
      workspace_id: uuidSchema,
      status: z.enum(['pending','accepted','dismissed']).optional()
    }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: 'validation_error' });
    const { client } = request.auth!;
    let builder = client.from('decision_candidates').select('*').eq('workspace_id', query.data.workspace_id).order('created_at', { ascending: false });
    if (query.data.status) builder = builder.eq('status', query.data.status);
    const { data, error } = await builder;
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { candidates: data };
  });
}
