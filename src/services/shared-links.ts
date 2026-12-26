import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import type { IncomingMessage } from 'node:http';

export type SharedProvider = 'chatgpt' | 'claude' | 'gemini';
const HOSTS: Record<SharedProvider, string[]> = {
  chatgpt: ['chatgpt.com', 'www.chatgpt.com'],
  claude: ['claude.ai'],
  gemini: ['gemini.google.com']
};
const MAX_BYTES = 2 * 1024 * 1024;

function publicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const octets = address.split('.').map(Number);
    const [a,b] = octets;
    if (a === undefined || b === undefined) return false;
    const c = octets[2];
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 2 || b === 88 && c === 99 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) ||
      (a === 203 && b === 0 && c === 113));
  }
  if (isIP(address) === 6) {
    const value = address.toLowerCase();
    return !(value === '::' || value === '::1' || value.startsWith('fc') ||
      value.startsWith('fd') || value.startsWith('fe8') || value.startsWith('fe9') ||
      value.startsWith('fea') || value.startsWith('feb') || value.startsWith('ff') ||
      value.startsWith('::ffff:'));
  }
  return false;
}

export function inspectSharedLinkUrl(raw: string): { url: URL; provider: SharedProvider } {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Enter a valid shared conversation URL.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    throw new Error('Only standard HTTPS public-share links are supported.');
  }
  const provider = (Object.keys(HOSTS) as SharedProvider[]).find(key => HOSTS[key].includes(url.hostname.toLowerCase()));
  if (!provider) throw new Error('This provider is not supported. Use a ChatGPT, Claude or Gemini public share link.');
  // ChatGPT currently issues both canonical /share/{id} URLs and short
  // /s/t_{id} share URLs. The latter commonly redirect to the canonical page.
  const validPath = provider === 'chatgpt'
    ? (/^\/share\/[A-Za-z0-9_-]+\/?$/.test(url.pathname) || /^\/s\/t_[A-Za-z0-9_-]+\/?$/.test(url.pathname))
    : /^\/share\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  if (!validPath) throw new Error('Use the provider’s public conversation share URL, not a private chat or account URL.');
  url.hash = '';
  url.search = '';
  return { url, provider };
}

async function getPublicHtml(url: URL, provider: SharedProvider, redirects = 0): Promise<string> {
  if (redirects > 3) throw new Error('The share link redirected too many times.');
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(item => !publicAddress(item.address))) {
    throw new Error('The share link host did not resolve to a public address.');
  }
  const selected = addresses[0]!;
  const response = await new Promise<{ response: IncomingMessage; body: Buffer }>((resolve, reject) => {
    const req = httpsRequest(url, {
      method: 'GET',
      headers: { Accept: 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity', 'User-Agent': 'Continuum-Shared-Link-Importer/1.0' },
      timeout: 12000,
      lookup: (_hostname, _options, callback) => callback(null, selected.address, selected.family)
    }, res => {
      const chunks: Buffer[] = [];
      let total = 0;
      res.on('data', chunk => {
        const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += part.length;
        if (total > MAX_BYTES) {
          req.destroy(new Error('The shared page is larger than the supported limit.'));
          return;
        }
        chunks.push(part);
      });
      res.on('end', () => resolve({ response: res, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('The shared page took too long to respond.')));
    req.on('error', reject);
    req.end();
  });
  const status = response.response.statusCode || 0;
  if ([301,302,303,307,308].includes(status)) {
    const location = response.response.headers.location;
    if (!location) throw new Error('The share page returned an invalid redirect.');
    const next = new URL(location, url);
    if (!HOSTS[provider].includes(next.hostname.toLowerCase()) || next.protocol !== 'https:' || next.username || next.password || next.port) {
      throw new Error('The share page redirected outside its provider domain.');
    }
    return getPublicHtml(next, provider, redirects + 1);
  }
  if (status < 200 || status >= 300) throw new Error(status === 404 || status === 410
    ? 'This shared conversation is unavailable or has expired.'
    : 'The provider did not make this shared conversation publicly readable.');
  const type = String(response.response.headers['content-type'] || '').toLowerCase();
  if (!type.includes('text/html') && !type.includes('application/xhtml+xml')) {
    throw new Error('The provider returned a page format Continuum cannot preview.');
  }
  return response.body.toString('utf8');
}

function decodeEntities(value: string): string {
  return value.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)));
}
function plainText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join('\n');
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    for (const key of ['text', 'content', 'parts', 'value']) {
      if (item[key] !== undefined) {
        const text = plainText(item[key]);
        if (text) return text;
      }
    }
  }
  return '';
}

export function parseSharedConversation(html: string, provider: SharedProvider): { title: string; content: string; message_count: number } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeEntities((titleMatch?.[1] || provider + ' shared conversation').replace(/<[^>]+>/g, '').trim()).slice(0, 240);
  const messages: Array<{ role: string; text: string }> = [];
  const seen = new Set<string>();
  const add = (role: string, value: unknown) => {
    const text = plainText(value).replace(/\s+/g, ' ').trim();
    const normalizedRole = role.toLowerCase();
    if (!text || text.length < 2 || !['user','assistant','system'].includes(normalizedRole)) return;
    const key = normalizedRole + ':' + text;
    if (seen.has(key)) return;
    seen.add(key);
    messages.push({ role: normalizedRole, text: text.slice(0, 30000) });
  };
  const visit = (value: unknown, depth = 0) => {
    if (depth > 18 || value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) { for (const child of value) visit(child, depth + 1); return; }
    const item = value as Record<string, unknown>;
    const author = item.author && typeof item.author === 'object' ? item.author as Record<string, unknown> : {};
    const rawRole = String(author.role || item.role || item.speaker || item.sender || '');
    const role = ({ human: 'user', model: 'assistant', bot: 'assistant' } as Record<string, string>)[rawRole.toLowerCase()] || rawRole.toLowerCase();
    const body = item.content ?? item.message ?? item.text ?? item.parts;
    if (body !== undefined && ['user','assistant','system'].includes(role)) add(role, body);
    for (const [key, child] of Object.entries(item)) {
      if (key !== 'content' && key !== 'text') visit(child, depth + 1);
    }
  };
  // Provider share pages move their hydration payloads between script IDs and
  // application/json blocks. Inspect bounded inline JSON scripts, not just
  // Next.js's legacy __NEXT_DATA__ container.
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attributes = match[1] || '';
    const source = (match[2] || '').trim();
    if (!source || source.length > 2_000_000) continue;
    const looksLikeJson = /(?:application\/json|application\/ld\+json)/i.test(attributes) ||
      /__NEXT_DATA__|initial-state|hydration|shared.*conversation|conversation.*data/i.test(attributes) ||
      source.startsWith('{') || source.startsWith('[');
    if (looksLikeJson) {
      try { visit(JSON.parse(source)); } catch { /* Provider may wrap JSON in executable JS. */ }
    }
    // Next.js App Router streams serialized React data in these flight chunks.
    for (const flight of source.matchAll(/self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)/g)) {
      try {
        const decoded = JSON.parse(flight[1] || '""');
        for (const embedded of decoded.matchAll(/\{(?:[^{}]|\{[^{}]*\}){20,}\}/g)) {
          try { visit(JSON.parse(embedded[0])); } catch { /* Ignore non-message flight records. */ }
        }
      } catch { /* Ignore malformed flight chunks. */ }
    }
  }

  // Some providers render message roles directly into server HTML.
  if (!messages.length) {
    for (const match of html.matchAll(/<(?:article|div|section)[^>]*data-message-author-role=["'](user|assistant)["'][^>]*>([\s\S]*?)<\/(?:article|div|section)>/gi)) {
      const text = decodeEntities((match[2] || '').replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
      if (text) add(match[1] || 'assistant', text);
    }
  }

  if (!messages.length) {
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || html;
    const body = decodeEntities(main.replace(/<(script|style|noscript|nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/article|\/section|\/li|\/h[1-6])[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
    if (body.length > 120) add('assistant', body);
  }
  const content = messages.map(message => (message.role === 'user' ? 'User' : message.role === 'assistant' ? 'Assistant' : 'System') + ':\n' + message.text).join('\n\n');
  if (!content || content.length < 80) throw new Error('The provider page loaded, but its conversation text was not available to the importer. Paste or share the conversation text instead.');
  if (content.length > 100000) throw new Error('This shared conversation is too long for one import. Copy a smaller section and import that excerpt.');
  return { title, content, message_count: messages.length };
}

export async function resolveSharedConversation(rawUrl: string) {
  const { url, provider } = inspectSharedLinkUrl(rawUrl);
  const html = await getPublicHtml(url, provider);
  const parsed = parseSharedConversation(html, provider);
  return { provider, canonical_url: url.toString(), ...parsed };
}
