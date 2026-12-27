import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseServiceAccountConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json')
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as FirebaseAppletConfig;
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {
      // Ignore malformed optional config file
    }
  }
  return {};
}

export function parseServiceAccountKey(raw: string | undefined): FirebaseServiceAccountConfig | null {
  if (!raw || typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip surrounding single/double quotes if pasted verbatim into env UI
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }

  let jsonText = trimmed;
  if (!jsonText.startsWith('{')) {
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        jsonText = decoded;
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }

  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '';
    const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
    const rawPrivateKey = typeof parsed.private_key === 'string' ? parsed.private_key : '';
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n').trim();

    if (!projectId || !clientEmail || !privateKey) {
      return null;
    }
    return {
      projectId,
      clientEmail,
      privateKey
    };
  } catch {
    return null;
  }
}

function parseAdminEmails(raw: string | undefined): Set<string> {
  if (!raw) return new Set<string>();
  return new Set(
    raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0)
  );
}

function parseDailyLimit(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || n > 100) return 5;
  return Math.round(n);
}

function parseGlobalDailyAiLimit(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 50 || n > 100_000) return 1_000;
  return Math.round(n);
}

const appletConfig = loadFirebaseAppletConfig();
const firebaseServiceAccount = parseServiceAccountKey(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
const isVercel = process.env.VERCEL === '1';
const isProduction = process.env.NODE_ENV === 'production' || isVercel;
const encryptionKey = (process.env.ENCRYPTION_KEY || '').trim();
const ipHashSalt = (process.env.IP_HASH_SALT || '').trim();
if (isProduction) {
  const missing: string[] = [];
  if (!encryptionKey) missing.push('ENCRYPTION_KEY');
  if (!ipHashSalt) missing.push('IP_HASH_SALT');
  if (missing.length > 0) {
    throw new Error(
      `Konfigurasi server tidak valid: variabel environment wajib di produksi belum diisi: ${missing.join(', ')}. ` +
        'Isi nilai acak panjang (minimal 16 karakter) sebelum menjalankan server.'
    );
  }
}

const rootDir = path.resolve(__dirname, '..');

export const config = {
  port: Number(process.env.PORT) || 3000,
  host: '0.0.0.0',
  rootDir,
  isVercel,
  isProduction,
  storeFilePath: isVercel
    ? path.join('/tmp', 'promptin-aja-store.json')
    : path.join(rootDir, 'server', 'data', 'store.json'),
  firebaseProjectId:
    process.env.FIREBASE_PROJECT_ID ||
    firebaseServiceAccount?.projectId ||
    appletConfig.projectId ||
    '',
  firebaseDatabaseId:
    (process.env.FIREBASE_DATABASE_ID || appletConfig.firestoreDatabaseId || '(default)').trim(),
  firebaseServiceAccount,
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  encryptionKey,
  ipHashSalt,
  adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS),
  defaultDailyLimit: parseDailyLimit(process.env.DAILY_GENERATE_LIMIT),
  globalDailyAiLimit: parseGlobalDailyAiLimit(process.env.GLOBAL_DAILY_AI_LIMIT),
  allowLocalProviderUrl: process.env.ALLOW_LOCAL_PROVIDER_URL === 'true',
  gatewayTimeoutMs: 50_000,
  providerAttemptTimeoutMs: 24_000,
  generateGatewayTimeoutMs: 100_000,
  generatePrimaryTimeoutMs: 45_000,
  generateFallbackTimeoutMs: 35_000,
  cooldownMs: 60_000
} as const;
