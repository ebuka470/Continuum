import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { uuidSchema } from '../domain/schemas.js';

const registerDeviceSchema = z.object({
  device_id: uuidSchema,
  device_name: z.string().trim().min(1).max(120),
  platform: z.enum(['chrome','android','web','other'])
});

export async function deviceRoutes(app: FastifyInstance) {
  app.get('/api/devices', async (request, reply) => {
    const { client } = request.auth!;
    const { data, error } = await client.from('connected_devices')
      .select('id,device_name,platform,last_seen_at,created_at')
      .order('last_seen_at', { ascending: false });
    if (error) return reply.code(400).send({ error: 'database_error', message: error.message });
    return { devices: data };
  });

  app.post('/api/devices/register', async (request, reply) => {
    const parsed = registerDeviceSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const { device_id, device_name, platform } = parsed.data;
    const { data, error } = await client.from('connected_devices').upsert({
      id: device_id,
      user_id: user.id,
      device_name,
      platform,
      last_seen_at: new Date().toISOString()
    }, { onConflict: 'id' }).select('id,device_name,platform,last_seen_at,created_at').single();
    if (error) return reply.code(400).send({ error: 'device_registration_failed', message: error.message });
    return { device: data };
  });
}
