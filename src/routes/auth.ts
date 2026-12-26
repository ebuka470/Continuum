import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';

const signUpSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(128),
  full_name: z.string().trim().max(120).optional()
});

const recoverSchema = z.object({
  email: z.string().trim().email().max(320)
});

const signInSchema = z.object({
  email: z.string().trim().email().max(320),
  // Do not impose the registration minimum on existing accounts.
  password: z.string().min(1).max(128)
});

async function proxyAuth(path: 'signup' | 'token' | 'recover', body: Record<string, unknown>, reply: FastifyReply) {
  try {
    const response = await fetch(new URL('/auth/v1/' + path + (path === 'token' ? '?grant_type=password' : ''), config.SUPABASE_URL), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: config.SUPABASE_PUBLISHABLE_KEY
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000)
    });
    const payload: unknown = await response.json().catch(() => ({}));
    return reply.code(response.status).send(payload);
  } catch {
    return reply.code(502).send({
      error: 'auth_upstream_unavailable',
      message: 'The authentication service is temporarily unreachable. Please try again.'
    });
  }
}

export async function publicAuthRoutes(app: FastifyInstance) {
  app.post('/api/auth/signup', async (request, reply) => {
    const parsed = signUpSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', message: 'Enter a valid email and a password of at least 8 characters.' });
    const { full_name, ...credentials } = parsed.data;
    return proxyAuth('signup', { ...credentials, data: full_name ? { full_name } : {} }, reply);
  });

  app.post('/api/auth/recover', async (request, reply) => {
    const parsed = recoverSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', message: 'Enter a valid email address.' });
    return proxyAuth('recover', parsed.data, reply);
  });

  app.post('/api/auth/signin', async (request, reply) => {
    const parsed = signInSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', message: 'Enter a valid email and password.' });
    return proxyAuth('token', parsed.data, reply);
  });
}
