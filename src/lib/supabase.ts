import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { config } from '../config.js';
import type { Database } from '../types/database.types.js';

export type AuthenticatedSupabase = {
  client: SupabaseClient<Database>;
  user: User;
};

export async function authenticateAccessToken(token: string): Promise<AuthenticatedSupabase | null> {
  const client = createClient<Database>(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return { client, user: data.user };
}
