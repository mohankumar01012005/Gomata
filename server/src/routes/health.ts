import type { FastifyPluginAsync } from 'fastify';

export const healthRoutes: FastifyPluginAsync = async app => {
  app.get('/health', async (_req, reply) => {
    try {
      await app.pingDb(); // SELECT 1 on Neon
      return { status: 'ok', db: 'connected' };
    } catch (err) {
      app.log.error({ err }, 'health: database check failed');
      return reply.code(503).send({ status: 'error', db: 'disconnected' });
    }
  });
};
