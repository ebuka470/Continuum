import Fastify, { type FastifyRequest } from 'fastify';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceRoutes } from '../src/routes/devices.js';
import type { Database } from '../src/types/database.types.js';

const userId = 'e739bf3a-249c-4f12-8734-1f7a480dec1e';
const deviceId = 'b3aabef0-4f14-4b3a-a9f1-9edc4d8b2d21';

describe('connected device routes', () => {
  let app: ReturnType<typeof Fastify>;
  let builder: {
    select: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
    single: ReturnType<typeof vi.fn>;
  };
  let from: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    const device = {
      id: deviceId,
      device_name: 'Chrome extension',
      platform: 'chrome',
      last_seen_at: '2026-12-25T12:00:00.000Z',
      created_at: '2026-12-25T11:00:00.000Z'
    };
    builder = {
      select: vi.fn(),
      order: vi.fn().mockResolvedValue({ data: [device], error: null }),
      upsert: vi.fn(),
      single: vi.fn().mockResolvedValue({ data: device, error: null })
    };
    builder.select.mockReturnValue(builder);
    builder.upsert.mockReturnValue(builder);
    from = vi.fn().mockReturnValue(builder);
    const client = { from } as unknown as SupabaseClient<Database>;
    const auth = { client, user: { id: userId } as User };

    app = Fastify();
    app.decorateRequest('auth', null);
    app.addHook('preHandler', async (request: FastifyRequest) => {
      request.auth = auth;
    });
    await app.register(deviceRoutes);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('lists only devices visible through the authenticated Supabase client', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/devices' });
    expect(response.statusCode).toBe(200);
    expect(response.json().devices).toHaveLength(1);
    expect(from).toHaveBeenCalledWith('connected_devices');
  });

  it('registers a device under the authenticated user and refreshes last-seen time', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/devices/register',
      payload: {
        device_id: deviceId,
        device_name: 'Chrome extension',
        platform: 'chrome'
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().device.id).toBe(deviceId);
    expect(builder.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: deviceId,
        user_id: userId,
        device_name: 'Chrome extension',
        platform: 'chrome',
        last_seen_at: expect.any(String)
      }),
      { onConflict: 'id' }
    );
  });

  it('rejects invalid device identifiers before writing', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/devices/register',
      payload: { device_id: 'not-a-uuid', device_name: 'Browser', platform: 'web' }
    });

    expect(response.statusCode).toBe(400);
    expect(builder.upsert).not.toHaveBeenCalled();
  });
});
