import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { config } from '../config.js';
import { authPreHandler } from '../plugins/auth.js';
import { authenticateAccessToken } from '../lib/supabase.js';

type Provider = 'google' | 'github' | 'microsoft';
type OAuthState = {
  state: string;
  provider: Provider;
  workspaceId: string;
  userId: string;
  supabaseAccessToken: string;
  codeVerifier: string;
  expiresAt: number;
};

const providers: Record<Provider, {
  clientId: string; clientSecret: string; authorizeUrl: string; tokenUrl: string;
  scopes: string[]; userUrl: string;
}> = {
  google: {
    clientId: config.GOOGLE_OAUTH_CLIENT_ID, clientSecret: config.GOOGLE_OAUTH_CLIENT_SECRET,
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['openid', 'email', 'profile'], userUrl: 'https://openidconnect.googleapis.com/v1/userinfo'
  },
  github: {
    clientId: config.GITHUB_OAUTH_CLIENT_ID, clientSecret: config.GITHUB_OAUTH_CLIENT_SECRET,
    authorizeUrl: 'https://github.com/login/oauth/authorize', tokenUrl: 'https://github.com/login/oauth/access_token',
    scopes: ['read:user', 'user:email'], userUrl: 'https://api.github.com/user'
  },
  microsoft: {
    clientId: config.MICROSOFT_OAUTH_CLIENT_ID, clientSecret: config.MICROSOFT_OAUTH_CLIENT_SECRET,
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['openid', 'profile', 'email', 'User.Read', 'offline_access'], userUrl: 'https://graph.microsoft.com/v1.0/me'
  }
};
const providerSchema = z.enum(['google', 'github', 'microsoft']);
const startSchema = z.object({ workspace_id: z.string().uuid() });
const cookieName = 'continuum_provider_oauth';
const encryptionKey = () => createHash('sha256').update(config.IDEMPOTENCY_SECRET + ':provider-oauth-cookie:v1').digest();

function seal(value: OAuthState): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}
function open(value: string): OAuthState | null {
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length < 29) return null;
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const decoded = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    return JSON.parse(decoded) as OAuthState;
  } catch { return null; }
}
function readCookie(request: FastifyRequest): string | null {
  const header = request.headers.cookie || '';
  const pair = header.split(';').map(part => part.trim()).find(part => part.startsWith(cookieName + '='));
  return pair ? decodeURIComponent(pair.slice(cookieName.length + 1)) : null;
}
function clearCookie(reply: FastifyReply) {
  reply.header('Set-Cookie', cookieName + '=; Path=/api/connections/oauth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
}
function redirect(reply: FastifyReply, url: string) {
  return reply.code(302).header('Location', url).send();
}
function frontendResult(provider: Provider, result: 'success' | 'error', reason?: string) {
  const url = new URL('/', config.APP_BASE_URL);
  url.searchParams.set('connection', result);
  url.searchParams.set('provider', provider);
  if (reason) url.searchParams.set('reason', reason.slice(0, 120));
  return url.toString();
}
function providerConfig(provider: Provider) {
  const value = providers[provider];
  if (!value.clientId || !value.clientSecret) return null;
  return value;
}
async function exchangeCode(provider: Provider, code: string, verifier: string) {
  const settings = providerConfig(provider);
  if (!settings) throw new Error('This provider is not configured yet.');
  const redirectUri = config.API_PUBLIC_URL + '/api/connections/oauth/callback';
  const body = new URLSearchParams({
    client_id: settings.clientId, client_secret: settings.clientSecret, code,
    redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier
  });
  const response = await fetch(settings.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body, signal: AbortSignal.timeout(12000)
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok || typeof payload.access_token !== 'string') {
    throw new Error('The provider could not complete authorization.');
  }
  return payload;
}
async function fetchIdentity(provider: Provider, accessToken: string) {
  const settings = providers[provider];
  const response = await fetch(settings.userUrl, {
    headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json', 'User-Agent': 'Continuum' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Could not verify the connected provider account.');
  const data = await response.json() as Record<string, unknown>;
  const id = data.sub ?? data.id;
  const label = data.email ?? data.login ?? data.userPrincipalName ?? data.name;
  if (id === undefined || id === null) throw new Error('The provider did not return an account identifier.');
  return { id: String(id), label: typeof label === 'string' ? label : provider + ' account' };
}

export async function providerConnectionRoutes(app: FastifyInstance) {
  app.get('/api/connections', { preHandler: authPreHandler }, async (request) => {
    const { user } = request.auth!;
    const client = createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { Authorization: request.headers.authorization! } } });
    const workspaceId = typeof (request.query as { workspace_id?: unknown })?.workspace_id === 'string'
      ? (request.query as { workspace_id: string }).workspace_id : '';
    if (!z.string().uuid().safeParse(workspaceId).success) return { connections: [], providers: [] };
    const { data, error } = await client.from('provider_connections')
      .select('provider,account_label,scopes,connected_at,token_expires_at')
      .eq('workspace_id', workspaceId);
    if (error) throw new Error('Could not load connected accounts.');
    return {
      connections: data || [],
      providers: (Object.keys(providers) as Provider[]).map(provider => ({
        provider, configured: Boolean(providerConfig(provider))
      }))
    };
  });

  app.post('/api/connections/oauth/:provider/start', { preHandler: authPreHandler }, async (request, reply) => {
    const providerResult = providerSchema.safeParse((request.params as { provider?: string }).provider);
    const body = startSchema.safeParse(request.body);
    if (!providerResult.success || !body.success) return reply.code(400).send({ error: 'validation_error', message: 'Choose a supported provider and workspace.' });
    const provider = providerResult.data;
    const settings = providerConfig(provider);
    if (!settings) return reply.code(503).send({ error: 'provider_not_configured', message: 'This provider is not configured on the Continuum server yet.' });
    const { client, user } = request.auth!;
    const { data: workspace, error } = await client.from('workspaces').select('id').eq('id', body.data.workspace_id).maybeSingle();
    if (error || !workspace) return reply.code(404).send({ error: 'workspace_not_found', message: 'Workspace not found or you do not have access.' });

    const state = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const payload: OAuthState = {
      state, provider, workspaceId: body.data.workspace_id, userId: user.id,
      supabaseAccessToken: request.headers.authorization!.slice(7), codeVerifier,
      expiresAt: Date.now() + 10 * 60 * 1000
    };
    const redirectUri = config.API_PUBLIC_URL + '/api/connections/oauth/callback';
    const authorize = new URL(settings.authorizeUrl);
    authorize.searchParams.set('client_id', settings.clientId);
    authorize.searchParams.set('redirect_uri', redirectUri);
    authorize.searchParams.set('response_type', 'code');
    authorize.searchParams.set('scope', settings.scopes.join(' '));
    authorize.searchParams.set('state', state);
    authorize.searchParams.set('code_challenge', challenge);
    authorize.searchParams.set('code_challenge_method', 'S256');
    if (provider === 'google') {
      authorize.searchParams.set('access_type', 'offline');
      authorize.searchParams.set('prompt', 'consent');
    }
    reply.header('Set-Cookie', cookieName + '=' + encodeURIComponent(seal(payload)) + '; Path=/api/connections/oauth/callback; HttpOnly; Secure; SameSite=Lax; Max-Age=600');
    return { authorization_url: authorize.toString() };
  });

  app.get('/api/connections/oauth/callback', async (request, reply) => {
    const query = request.query as { state?: string; code?: string; error?: string };
    const clear = () => clearCookie(reply);
    const rawCookie = readCookie(request);
    const saved = rawCookie ? open(rawCookie) : null;
    if (!saved || !query.state || saved.state !== query.state || saved.expiresAt < Date.now()) {
      clear();
      return redirect(reply, frontendResult(saved?.provider || 'google', 'error', 'invalid_or_expired_state'));
    }
    if (query.error || !query.code) {
      clear();
      return redirect(reply, frontendResult(saved.provider, 'error', 'authorization_declined'));
    }
    try {
      const tokens = await exchangeCode(saved.provider, query.code, saved.codeVerifier);
      const accessToken = String(tokens.access_token);
      const identity = await fetchIdentity(saved.provider, accessToken);
      const authenticated = await authenticateAccessToken(saved.supabaseAccessToken);
      if (!authenticated || authenticated.user.id !== saved.userId) throw new Error('Your Continuum session expired. Please sign in and connect again.');
      const db = createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: 'Bearer ' + saved.supabaseAccessToken } }
      });
      const scopes = typeof tokens.scope === 'string' ? tokens.scope.split(/[ ,]+/).filter(Boolean) : providers[saved.provider].scopes;
      const expiresIn = Number(tokens.expires_in);
      const record = {
        workspace_id: saved.workspaceId, user_id: saved.userId, provider: saved.provider,
        provider_user_id: identity.id, account_label: identity.label,
        access_token_encrypted: sealToken(accessToken),
        refresh_token_encrypted: typeof tokens.refresh_token === 'string' ? sealToken(tokens.refresh_token) : null,
        scopes, token_expires_at: Number.isFinite(expiresIn) && expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
        connected_at: new Date().toISOString()
      };
      const { error } = await db.from('provider_connections').upsert(record, { onConflict: 'workspace_id,user_id,provider' });
      if (error) throw new Error('Could not save the provider connection. Check workspace permissions and database migration.');
      clear();
      return redirect(reply, frontendResult(saved.provider, 'success'));
    } catch (error) {
      request.log.warn({ provider: saved.provider, err: error instanceof Error ? error.message : 'OAuth callback failed' }, 'provider OAuth callback failed');
      clear();
      return redirect(reply, frontendResult(saved.provider, 'error', 'connection_failed'));
    }
  });

  app.delete('/api/connections/:provider', { preHandler: authPreHandler }, async (request, reply) => {
    const providerResult = providerSchema.safeParse((request.params as { provider?: string }).provider);
    const query = z.object({ workspace_id: z.string().uuid() }).safeParse(request.query);
    if (!providerResult.success || !query.success) return reply.code(400).send({ error: 'validation_error', message: 'Invalid provider or workspace.' });
    const { client, user } = request.auth!;
    const { error } = await client.from('provider_connections' as never)
      .delete().eq('provider', providerResult.data).eq('workspace_id', query.data.workspace_id).eq('user_id', user.id);
    if (error) return reply.code(400).send({ error: 'disconnect_failed', message: 'Could not remove this connection.' });
    return { disconnected: true };
  });
}

function sealToken(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}
