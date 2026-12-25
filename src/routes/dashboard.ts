import type { FastifyInstance } from 'fastify';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const assets = {
  'app.js': 'text/javascript; charset=utf-8',
  'styles.css': 'text/css; charset=utf-8'
} as const;

export async function dashboardRoutes(app: FastifyInstance) {
  app.get('/', async (_request, reply) => {
    const html = await readFile(resolve(process.cwd(), 'web', 'index.html'), 'utf8');
    return reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-cache').send(html);
  });

  app.get<{ Params: { asset: string } }>('/assets/:asset', async (request, reply) => {
    const asset = request.params.asset as keyof typeof assets;
    const contentType = assets[asset];
    if (!contentType) return reply.code(404).send({ error: 'not_found' });
    const content = await readFile(resolve(process.cwd(), 'web', asset), 'utf8');
    return reply.type(contentType).header('Cache-Control', 'no-cache').send(content);
  });
}
