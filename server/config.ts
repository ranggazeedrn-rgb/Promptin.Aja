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

const appletConfig = loadFirebaseAppletConfig();

const rootDir = path.resolve(__dirname, '..');

export const config = {
  port: Number(process.env.PORT) || 3000,
  host: '0.0.0.0',
  rootDir,
  storeFilePath:
    process.env.VERCEL === '1'
      ? path.join('/tmp', 'promptin-aja-store.json')
      : path.join(rootDir, 'server', 'data', 'store.json'),
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || appletConfig.projectId || '',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  encryptionKey: (process.env.ENCRYPTION_KEY || '').trim(),
  adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS),
  defaultDailyLimit: parseDailyLimit(process.env.DAILY_GENERATE_LIMIT),
  allowLocalProviderUrl: process.env.ALLOW_LOCAL_PROVIDER_URL === 'true',
  gatewayTimeoutMs: 55_000,
  cooldownMs: 60_000
} as const;
