import { createDecipheriv, createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';
import { extractDecisionCandidates } from '../services/extraction.js';
import { sealProviderToken } from '../services/provider-crypto.js';
import { createInstallationToken } from '../services/github-app.js';

const tokenKey = () => createHash('sha256').update(config.IDEMPOTENCY_SECRET + ':provider-token:v1').digest();
function unseal(value: string): string {
  const raw = Buffer.from(value, 'base64url');
  if (raw.length < 29) throw new Error('Stored provider credential is invalid.');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}
function authorized(header: string | undefined) {
  if (!config.SOURCE_SYNC_CRON_SECRET || !header?.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(config.SOURCE_SYNC_CRON_SECRET);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
async function providerFetch(url: string, token: string, github = false) {
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token, Accept: github ? 'application/vnd.github+json' : 'application/json',
      ...(github ? { 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Continuum' } : {}) },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Provider request failed with HTTP ' + response.status + '.');
  return response;
}
async function accessToken(db: any, connection: any, provider: 'google' | 'github') {
  let token = unseal(connection.access_token_encrypted);
  const expiry = connection.token_expires_at ? Date.parse(connection.token_expires_at) : 0;
  if (provider === 'google' && expiry && expiry < Date.now() + 60000) {
    if (!connection.refresh_token_encrypted) throw new Error('Google authorization expired; reconnect to resume sync.');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.GOOGLE_OAUTH_CLIENT_ID, client_secret: config.GOOGLE_OAUTH_CLIENT_SECRET,
        refresh_token: unseal(connection.refresh_token_encrypted), grant_type: 'refresh_token' }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof payload.access_token !== 'string') throw new Error('Google authorization expired; reconnect to resume sync.');
    token = payload.access_token;
    const seconds = Number(payload.expires_in);
    await db.from('provider_connections').update({
      access_token_encrypted: sealProviderToken(token),
      token_expires_at: Number.isFinite(seconds) && seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : null
    }).eq('id', connection.id);
  }
  return token;
}
async function readSource(source: any, token: string) {
  if (source.provider === 'google') {
    const mime = source.mime_type || '';
    const isDoc = mime === 'application/vnd.google-apps.document';
    if (!isDoc && !['text/plain','text/markdown','text/csv','text/html'].includes(mime)) throw new Error('Unsupported Drive file type.');
    const url = isDoc
      ? 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(source.external_id) + '/export?mimeType=text/plain'
      : 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(source.external_id) + '?alt=media';
    const response = await providerFetch(url, token);
    return (await response.text()).slice(0, 100000);
  }
  const parts = String(source.external_id).split('/');
  if (parts.length !== 2) throw new Error('Invalid GitHub repository identifier.');
  const metadata = await (await providerFetch('https://api.github.com/repos/' + parts.map(encodeURIComponent).join('/'), token, true)).json() as { default_branch?: string };
  const branch = encodeURIComponent(metadata.default_branch || 'main');
  const tree = await (await providerFetch('https://api.github.com/repos/' + parts.map(encodeURIComponent).join('/') + '/git/trees/' + branch + '?recursive=1', token, true)).json() as { tree?: Array<{path:string;type:string}> };
  const docs = (tree.tree || []).filter(item => item.type === 'blob' &&
    (item.path.toLowerCase() === 'readme.md' || item.path.toLowerCase().startsWith('docs/') && /\.(md|mdx|txt)$/i.test(item.path))).slice(0,20);
  const chunks: string[] = [];
  for (const item of docs) {
    const url = 'https://api.github.com/repos/' + parts.map(encodeURIComponent).join('/') + '/contents/' + item.path.split('/').map(encodeURIComponent).join('/');
    const file = await (await providerFetch(url, token, true)).json() as {encoding?:string;content?:string;type?:string};
    if (file.type === 'file' && file.encoding === 'base64' && file.content) chunks.push('# ' + item.path + '\n' + Buffer.from(file.content.replace(/\n/g,''),'base64').toString('utf8'));
  }
  return chunks.join('\n\n').slice(0,100000);
}

export async function sourceSyncWorkerRoutes(app: FastifyInstance) {
  app.post('/api/internal/sources/sync-due', async (request, reply) => {
    if (!authorized(request.headers.authorization)) return reply.code(401).send({ error: 'unauthorized' });
    if (!config.SUPABASE_SERVICE_ROLE_KEY) return reply.code(503).send({ error: 'worker_not_configured', message: 'Supabase service role key is not configured.' });
    const db = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: sources, error } = await db.from('connected_sources').select('*').eq('sync_enabled', true)
      .or('last_synced_at.is.null,last_synced_at.lt.' + new Date(Date.now() - 15 * 60 * 1000).toISOString())
      .order('last_synced_at', { ascending: true, nullsFirst: true }).limit(20);
    if (error) return reply.code(500).send({ error: 'source_query_failed' });
    const results: Array<{source_id:string;status:string;candidate_count?:number;reason?:string}> = [];
    for (const source of sources || []) {
      try {
        const { data: connection, error: connectionError } = await db.from('provider_connections').select('*').eq('id', source.connection_id).maybeSingle();
        if (connectionError || !connection) throw new Error('Provider connection missing; reconnect the account.');
        let token = await accessToken(db, connection, source.provider);
        if (source.provider === 'github') {
          const { data: installation } = await db.from('github_app_installations').select('installation_id')
            .eq('workspace_id', source.workspace_id).eq('user_id', source.user_id).maybeSingle();
          if (installation) token = await createInstallationToken(Number(installation.installation_id));
        }
        const content = await readSource(source, token);
        if (!content.trim()) {
          await db.from('connected_sources').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', source.id);
          results.push({ source_id: source.id, status: 'empty', candidate_count: 0 });
          continue;
        }
        const hash = createHash('sha256').update(content).digest('hex');
        if (source.sync_state?.content_hash === hash) {
          await db.from('connected_sources').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', source.id);
          results.push({ source_id: source.id, status: 'unchanged', candidate_count: 0 });
          continue;
        }
        const candidates = await extractDecisionCandidates(content);
        const { data: event, error: eventError } = await db.from('ingestion_events').insert({
          workspace_id: source.workspace_id, actor_id: source.user_id,
          source_platform: source.provider === 'google' ? 'google_drive' : 'github',
          source_conversation: source.external_id.slice(0,500), content_sha256: hash, extraction_status: 'processed',
          metadata: { capture_method: 'approved_source_background_sync', source_name: source.display_name, source_id: source.id, raw_content_retained: false }
        }).select('id').single();
        if (eventError || !event) throw new Error('Could not record sync event.');
        const rows = candidates.map(candidate => ({ ...candidate, workspace_id: source.workspace_id, ingestion_event_id: event.id,
          source_platform: source.provider === 'google' ? 'google_drive' : 'github', status: 'pending' }));
        if (rows.length) {
          const { error: candidateError } = await db.from('decision_candidates').insert(rows);
          if (candidateError) throw new Error('Could not save extracted suggestions.');
        }
        await db.from('connected_sources').update({ sync_state: { content_hash: hash }, last_synced_at: new Date().toISOString(), last_error: null }).eq('id', source.id);
        await db.from('history_events').insert({
          workspace_id: source.workspace_id, actor_id: source.user_id, event_type: 'source.synced',
          entity_type: 'connected_source', entity_id: source.id, summary: 'Background-synced approved source: ' + source.display_name,
          details: { provider: source.provider, content_sha256: hash, candidate_count: rows.length, raw_content_retained: false }
        });
        results.push({ source_id: source.id, status: 'synced', candidate_count: rows.length });
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Source sync failed.';
        await db.from('connected_sources').update({ last_error: reason.slice(0,500) }).eq('id', source.id);
        results.push({ source_id: source.id, status: 'failed', reason: reason.slice(0,160) });
      }
    }
    return { processed: results.length, results };
  });
}
