import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { config } from './config.js';
import { authPreHandler } from './plugins/auth.js';
import { healthRoutes } from './routes/health.js';
import { workspaceRoutes } from './routes/workspaces.js';
import { decisionRoutes } from './routes/decisions.js';
import { ingestRoutes } from './routes/ingest.js';
import { contextRoutes } from './routes/context.js';
import { driftRoutes } from './routes/drift.js';
import { historyRoutes } from './routes/history.js';
import { projectStateRoutes } from './routes/project-state.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { deviceRoutes } from './routes/devices.js';
import { publicAuthRoutes } from './routes/auth.js';
import { providerConnectionRoutes } from './routes/connections.js';
import { sourceRoutes } from './routes/sources.js';
import { sourceSyncWorkerRoutes } from './routes/source-sync-worker.js';
import { githubAppRoutes } from './routes/github-app.js';
import { sharedLinkRoutes } from './routes/shared-links.js';

export function buildServer() {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
    bodyLimit: 256 * 1024,
    trustProxy: config.NODE_ENV === 'production'
  });

  app.register(helmet);
  app.register(cors, {
    origin: [...config.corsOrigins, /^chrome-extension:\/\/[a-p]{32}$/],
    credentials: true
  });
  app.register(rateLimit, { max: 120, timeWindow: '1 minute' });
  app.decorateRequest('auth', null);

  app.register(healthRoutes);
  app.register(publicAuthRoutes);
  app.register(providerConnectionRoutes);
  app.register(sourceRoutes);
  app.register(sourceSyncWorkerRoutes);
  app.register(githubAppRoutes);
  app.register(sharedLinkRoutes);
  app.register(dashboardRoutes);
  app.register(async (protectedApp) => {
    protectedApp.addHook('preHandler', authPreHandler);
    protectedApp.register(workspaceRoutes);
    protectedApp.register(decisionRoutes);
    protectedApp.register(ingestRoutes);
    protectedApp.register(contextRoutes);
    protectedApp.register(driftRoutes);
    protectedApp.register(historyRoutes);
    protectedApp.register(projectStateRoutes);
    protectedApp.register(deviceRoutes);
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    request.log.error({ err: error }, 'request failed');
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    return reply.code(status).send({
      error: status >= 500 ? 'internal_server_error' : 'request_error',
      message: config.NODE_ENV === 'production' && status >= 500 ? 'An unexpected error occurred.' : error.message
    });
  });

  return app;
}

const app = buildServer();
if (process.env.NODE_ENV !== 'test') {
  app.listen({ port: config.PORT, host: config.HOST }).catch((error: unknown) => {
    app.log.error({ err: error instanceof Error ? error : new Error(String(error)) });
    process.exit(1);
  });
}
