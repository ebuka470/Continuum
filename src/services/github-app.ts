import { createSign } from 'node:crypto';
import { config } from '../config.js';

function b64(value: string) { return Buffer.from(value).toString('base64url'); }
export function githubAppConfigured() {
  return Boolean(config.GITHUB_APP_ID && config.GITHUB_APP_PRIVATE_KEY && config.GITHUB_APP_SLUG);
}
export async function createInstallationToken(installationId: number): Promise<string> {
  if (!githubAppConfigured()) throw new Error('GitHub App is not configured.');
  const now = Math.floor(Date.now() / 1000);
  const header = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64(JSON.stringify({ iat: now - 30, exp: now + 8 * 60, iss: config.GITHUB_APP_ID }));
  const unsigned = header + '.' + payload;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const jwt = unsigned + '.' + signer.sign(config.GITHUB_APP_PRIVATE_KEY.replace(/\\n/g, '\n')).toString('base64url');
  const response = await fetch('https://api.github.com/app/installations/' + installationId + '/access_tokens', {
    method: 'POST', headers: { Authorization: 'Bearer ' + jwt, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'Continuum' },
    signal: AbortSignal.timeout(12000)
  });
  const data = await response.json().catch(() => ({})) as { token?: string };
  if (!response.ok || !data.token) throw new Error('Could not obtain a GitHub installation access token.');
  return data.token;
}
