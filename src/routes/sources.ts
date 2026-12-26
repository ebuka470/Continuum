import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { authPreHandler } from '../plugins/auth.js';
import { extractDecisionCandidates } from '../services/extraction.js';
import { createInstallationToken } from '../services/github-app.js';

const uuid = z.string().uuid();
const sourceInput = z.object({
  workspace_id: uuid,
  provider: z.enum(['google', 'github']),
  external_id: z.string().trim().min(1).max(500),
  display_name: z.string().trim().min(1).max(300),
  mime_type: z.string().max(160).optional()
}).superRefine((value, ctx) => {
  if (value.provider === 'github' && !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value.external_id)) {
    ctx.addIssue({ code: 'custom', path: ['external_id'], message: 'GitHub source must be an owner/repository pair.' });
  }
});
const key = () => createHash('sha256').update(config.IDEMPOTENCY_SECRET + ':provider-token:v1').digest();
function unseal(value: string): string {
  const raw = Buffer.from(value, 'base64url');
  if (raw.length < 29) throw new Error('Stored provider credential is invalid.');
  const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}
function seal(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}
async function providerFetch(url: string, token: string, provider: 'google' | 'github') {
  const response = await fetch(url, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: provider === 'github' ? 'application/vnd.github+json' : 'application/json',
      ...(provider === 'github' ? { 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Continuum' } : {})
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Provider request failed with HTTP ' + response.status + '.');
  return response;
}
async function tokenFor(client: any, connection: any, provider: 'google' | 'github') {
  let accessToken = unseal(connection.access_token_encrypted);
  const expiry = connection.token_expires_at ? Date.parse(connection.token_expires_at) : 0;
  if (provider === 'google' && expiry && expiry < Date.now() + 60000) {
    if (!connection.refresh_token_encrypted) throw new Error('Google authorization expired. Reconnect Google to continue syncing.');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.GOOGLE_OAUTH_CLIENT_ID,
        client_secret: config.GOOGLE_OAUTH_CLIENT_SECRET,
        refresh_token: unseal(connection.refresh_token_encrypted),
        grant_type: 'refresh_token'
      }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok || typeof payload.access_token !== 'string') throw new Error('Google authorization expired. Reconnect Google to continue syncing.');
    accessToken = payload.access_token;
    const seconds = Number(payload.expires_in);
    const { error } = await client.from('provider_connections').update({
      access_token_encrypted: seal(accessToken),
      token_expires_at: Number.isFinite(seconds) && seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : null
    }).eq('id', connection.id);
    if (error) throw new Error('Could not refresh the Google connection.');
  }
  return accessToken;
}
async function readGoogleFile(fileId: string, mimeType: string, token: string) {
  const id = encodeURIComponent(fileId);
  const isGoogleDoc = mimeType === 'application/vnd.google-apps.document';
  if (!isGoogleDoc && !['text/plain','text/markdown','text/csv','text/html'].includes(mimeType)) {
    throw new Error('Only Google Docs and supported text files can be synced in this release.');
  }
  const url = isGoogleDoc
    ? 'https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=text/plain'
    : 'https://www.googleapis.com/drive/v3/files/' + id + '?alt=media';
  const response = await providerFetch(url, token, 'google');
  const text = await response.text();
  if (text.length > 100000) return text.slice(0, 100000);
  return text;
}
async function readGitHubRepo(repo: string, token: string) {
  const metadataResponse = await providerFetch('https://api.github.com/repos/' + repo.split('/').map(encodeURIComponent).join('/'), token, 'github');
  const metadata = await metadataResponse.json() as { default_branch?: string; private?: boolean };
  const branch = encodeURIComponent(metadata.default_branch || 'main');
  const treeResponse = await providerFetch('https://api.github.com/repos/' + repo + '/git/trees/' + branch + '?recursive=1', token, 'github');
  const tree = await treeResponse.json() as { tree?: Array<{ path: string; type: string }> };
  const paths = (tree.tree || []).filter(item => item.type === 'blob' &&
    (item.path.toLowerCase() === 'readme.md' || item.path.toLowerCase().startsWith('docs/') && /\.(md|mdx|txt)$/i.test(item.path)))
    .slice(0, 20);
  const chunks: string[] = [];
  for (const item of paths) {
    const fileResponse = await providerFetch('https://api.github.com/repos/' + repo + '/contents/' + item.path.split('/').map(encodeURIComponent).join('/'), token, 'github');
    const file = await fileResponse.json() as { encoding?: string; content?: string; type?: string };
    if (file.type === 'file' && file.encoding === 'base64' && file.content) {
      chunks.push('# ' + item.path + '\n' + Buffer.from(file.content.replace(/\n/g, ''), 'base64').toString('utf8'));
    }
  }
  return chunks.join('\n\n').slice(0, 100000);
}

export async function sourceRoutes(app: FastifyInstance) {
  app.get('/api/sources', { preHandler: authPreHandler }, async (request, reply) => {
    const workspaceId = (request.query as { workspace_id?: string }).workspace_id || '';
    if (!uuid.safeParse(workspaceId).success) return reply.code(400).send({ error: 'validation_error' });
    const { data, error } = await (request.auth!.client as any).from('connected_sources')
      .select('id,provider,external_id,display_name,mime_type,sync_enabled,last_synced_at,last_error,created_at')
      .eq('workspace_id', workspaceId).order('created_at', { ascending: false });
    if (error) return reply.code(400).send({ error: 'database_error', message: 'Could not load approved sources.' });
    return { sources: data || [] };
  });

  app.get('/api/sources/catalog', { preHandler: authPreHandler }, async (request, reply) => {
    const query = z.object({ workspace_id: uuid, provider: z.enum(['google', 'github']) }).safeParse(request.query);
    if (!query.success) return reply.code(400).send({ error: 'validation_error' });
    const client = request.auth!.client as any;
    const { data: connection, error } = await client.from('provider_connections').select('*')
      .eq('workspace_id', query.data.workspace_id).eq('user_id', request.auth!.user.id)
      .eq('provider', query.data.provider).maybeSingle();
    if (error || !connection) return reply.code(404).send({ error: 'connection_required', message: 'Connect this account before selecting sources.' });
    try {
      let token = await tokenFor(client, connection, query.data.provider);
      if (query.data.provider === 'github') {
        const { data: installation } = await client.from('github_app_installations').select('installation_id')
          .eq('workspace_id', query.data.workspace_id).eq('user_id', request.auth!.user.id).maybeSingle();
        if (installation) token = await createInstallationToken(Number(installation.installation_id));
      }
      if (query.data.provider === 'google') {
        const url = new URL('https://www.googleapis.com/drive/v3/files');
        url.searchParams.set('q', "trashed = false");
        url.searchParams.set('pageSize', '50');
        url.searchParams.set('orderBy', 'modifiedTime desc');
        url.searchParams.set('fields', 'files(id,name,mimeType,modifiedTime,webViewLink),nextPageToken');
        const response = await providerFetch(url.toString(), token, 'google');
        const payload = await response.json() as { files?: Array<Record<string, unknown>> };
        return { items: (payload.files || []).filter(file => typeof file.id === 'string' && typeof file.name === 'string')
          .map(file => ({ id: file.id, name: file.name, mime_type: file.mimeType, modified_at: file.modifiedTime, url: file.webViewLink })) };
      }
      const { data: installation } = await client.from('github_app_installations').select('installation_id')
        .eq('workspace_id', query.data.workspace_id).eq('user_id', request.auth!.user.id).maybeSingle();
      const githubToken = installation ? await createInstallationToken(Number(installation.installation_id)) : token;
      const response = await providerFetch(installation
        ? 'https://api.github.com/installation/repositories?per_page=100'
        : 'https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member', githubToken, 'github');
      const payload = await response.json() as { repositories?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
      const repos = Array.isArray(payload) ? payload : (payload.repositories || []);
      return { items: repos.map(repo => ({
        id: repo.full_name, name: repo.full_name, description: repo.description, url: repo.html_url,
        default_branch: repo.default_branch, private: repo.private === true
      })) };
    } catch (error) {
      return reply.code(502).send({ error: 'provider_read_failed', message: error instanceof Error ? error.message : 'Could not list provider sources.' });
    }
  });

  app.post('/api/sources', { preHandler: authPreHandler }, async (request, reply) => {
    const parsed = sourceInput.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'validation_error', details: parsed.error.flatten() });
    const { client, user } = request.auth!;
    const db = client as any;
    const { data: connection } = await db.from('provider_connections').select('id')
      .eq('workspace_id', parsed.data.workspace_id).eq('user_id', user.id).eq('provider', parsed.data.provider).maybeSingle();
    if (!connection) return reply.code(404).send({ error: 'connection_required' });
    const { data, error } = await db.from('connected_sources').upsert({
      workspace_id: parsed.data.workspace_id, user_id: user.id, connection_id: connection.id,
      provider: parsed.data.provider, external_id: parsed.data.external_id,
      display_name: parsed.data.display_name, mime_type: parsed.data.mime_type || null,
      sync_enabled: true
    }, { onConflict: 'workspace_id,user_id,provider,external_id' })
      .select('id,provider,external_id,display_name,mime_type,sync_enabled,last_synced_at').single();
    if (error) return reply.code(400).send({ error: 'source_save_failed', message: 'Could not save the selected source.' });
    return reply.code(201).send({ source: data });
  });

  app.post('/api/sources/:id/sync', { preHandler: authPreHandler }, async (request, reply) => {
    const params = z.object({ id: uuid }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { client, user } = request.auth!;
    const db = client as any;
    const { data: source, error } = await db.from('connected_sources').select('*')
      .eq('id', params.data.id).eq('user_id', user.id).maybeSingle();
    if (error || !source) return reply.code(404).send({ error: 'source_not_found' });
    if (!source.sync_enabled) return reply.code(409).send({ error: 'sync_paused' });
    const { data: connection } = await db.from('provider_connections').select('*')
      .eq('id', source.connection_id).eq('user_id', user.id).maybeSingle();
    if (!connection) return reply.code(409).send({ error: 'connection_required', message: 'Reconnect this provider to continue.' });
    try {
      let token = await tokenFor(db, connection, source.provider);
      if (source.provider === 'github') {
        const { data: installation } = await db.from('github_app_installations').select('installation_id')
          .eq('workspace_id', source.workspace_id).eq('user_id', user.id).maybeSingle();
        if (installation) token = await createInstallationToken(Number(installation.installation_id));
      }
      const content = source.provider === 'google'
        ? await readGoogleFile(source.external_id, source.mime_type || '', token)
        : await readGitHubRepo(source.external_id, token);
      if (!content.trim()) return reply.code(200).send({ unchanged: true, candidate_count: 0, message: 'No readable text was found in this source.' });
      const hash = createHash('sha256').update(content).digest('hex');
      if (source.sync_state?.content_hash === hash) {
        await db.from('connected_sources').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', source.id);
        return { unchanged: true, candidate_count: 0 };
      }
      const candidates = await extractDecisionCandidates(content);
      const { data: event, error: eventError } = await db.from('ingestion_events').insert({
        workspace_id: source.workspace_id, actor_id: user.id,
        source_platform: source.provider === 'google' ? 'google_drive' : 'github',
        source_conversation: source.external_id.slice(0, 500),
        content_sha256: hash, extraction_status: 'processed',
        metadata: { capture_method: 'approved_source_sync', source_name: source.display_name, source_id: source.id, raw_content_retained: false }
      }).select('id').single();
      if (eventError || !event) throw new Error('Could not record the source sync event.');
      const rows = candidates.map(candidate => ({
        ...candidate, workspace_id: source.workspace_id, ingestion_event_id: event.id,
        source_platform: source.provider === 'google' ? 'google_drive' : 'github', status: 'pending'
      }));
      if (rows.length) {
        const { error: candidateError } = await db.from('decision_candidates').insert(rows);
        if (candidateError) throw new Error('Could not save extracted suggestions.');
      }
      await db.from('connected_sources').update({
        sync_state: { content_hash: hash }, last_synced_at: new Date().toISOString(), last_error: null
      }).eq('id', source.id);
      await db.from('history_events').insert({
        workspace_id: source.workspace_id, actor_id: user.id, event_type: 'source.synced',
        entity_type: 'connected_source', entity_id: source.id,
        summary: 'Synced approved source: ' + source.display_name,
        details: { provider: source.provider, content_sha256: hash, candidate_count: rows.length, raw_content_retained: false }
      });
      return { unchanged: false, candidate_count: rows.length, candidates, raw_content_retained: false };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Source sync failed.';
      await db.from('connected_sources').update({ last_error: message.slice(0, 500) }).eq('id', source.id);
      request.log.warn({ source_id: source.id, provider: source.provider }, 'approved source sync failed');
      return reply.code(502).send({ error: 'source_sync_failed', message });
    }
  });

  app.patch('/api/sources/:id', { preHandler: authPreHandler }, async (request, reply) => {
    const params = z.object({ id: uuid }).safeParse(request.params);
    const body = z.object({ sync_enabled: z.boolean() }).safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'validation_error' });
    const { data, error } = await (request.auth!.client as any).from('connected_sources')
      .update({ sync_enabled: body.data.sync_enabled }).eq('id', params.data.id)
      .eq('user_id', request.auth!.user.id).select('id,sync_enabled').maybeSingle();
    if (error || !data) return reply.code(404).send({ error: 'source_update_failed' });
    return { source: data };
  });

  app.delete('/api/sources/:id', { preHandler: authPreHandler }, async (request, reply) => {
    const params = z.object({ id: uuid }).safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'validation_error' });
    const { error } = await (request.auth!.client as any).from('connected_sources')
      .delete().eq('id', params.data.id).eq('user_id', request.auth!.user.id);
    if (error) return reply.code(400).send({ error: 'source_delete_failed' });
    return { deleted: true };
  });
}
