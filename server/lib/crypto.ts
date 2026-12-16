import crypto from 'node:crypto';
import { config } from '../config.js';

let cachedKey: Buffer | null = null;
let warnedEphemeral = false;

function getMasterKey(): Buffer {
  if (cachedKey) return cachedKey;
  if (config.encryptionKey) {
    cachedKey = crypto.createHash('sha256').update(config.encryptionKey, 'utf8').digest();
    return cachedKey;
  }
  if (!warnedEphemeral) {
    warnedEphemeral = true;
    console.warn('[Promptin.Aja] ENCRYPTION_KEY is not set; using an ephemeral in-memory key for this process.');
  }
  cachedKey = crypto.randomBytes(32);
  return cachedKey;
}

export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Encrypted payload format is invalid');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const data = Buffer.from(dataHex, 'hex');
  const key = getMasterKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskApiKey(rawKey: string): string {
  const compact = rawKey.trim().replace(/\s+/g, '');
  if (!compact) return '...';
  const suffix = compact.slice(-4);
  return `...${suffix}`;
}

export function hashIp(ip: string): string {
  const salt = config.encryptionKey || config.firebaseProjectId || 'promptin-aja';
  return crypto.createHash('sha256').update(`${ip}|${salt}`, 'utf8').digest('hex').slice(0, 32);
}
