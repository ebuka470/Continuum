import type { FastifyReply, FastifyRequest } from 'fastify';
import { authenticateAccessToken } from '../lib/supabase.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth: Awaited<ReturnType<typeof authenticateAccessToken>> | null;
  }
}

export async function authPreHandler(request: FastifyRequest, reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'unauthorized', message: 'A valid Bearer access token is required.' });
  }
  const token = header.slice(7).trim();
  if (!token || token.length > 8192) {
    return reply.code(401).send({ error: 'unauthorized', message: 'Invalid access token.' });
  }
  const authenticated = await authenticateAccessToken(token);
  if (!authenticated) {
    return reply.code(401).send({ error: 'unauthorized', message: 'The access token is invalid or expired.' });
  }
  request.auth = authenticated;
}
