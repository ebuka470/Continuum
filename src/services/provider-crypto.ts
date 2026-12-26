import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';
const key = () => createHash('sha256').update(config.IDEMPOTENCY_SECRET + ':provider-token:v1').digest();
export function sealProviderToken(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}
