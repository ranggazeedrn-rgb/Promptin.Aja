import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import type {
  ProviderRecord,
  PublicProviderDto,
  ServerStoreData,
  UsageLogRecord
} from '../types.js';

export function todayKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function defaultStore(): ServerStoreData {
  return {
    dailyLimit: config.defaultDailyLimit,
    providers: [],
    usageLogs: [],
    quotasByUid: {},
    quotasByIp: {}
  };
}

let memoryStore: ServerStoreData | null = null;

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  }
}

function sanitizeStore(raw: unknown): ServerStoreData {
  const base = defaultStore();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.dailyLimit === 'number' && Number.isFinite(obj.dailyLimit)) {
    base.dailyLimit = Math.min(20, Math.max(1, Math.round(obj.dailyLimit)));
  }

  if (Array.isArray(obj.providers)) {
    base.providers = obj.providers.filter((item): item is ProviderRecord => {
      return Boolean(
        item &&
          typeof item === 'object' &&
          typeof (item as ProviderRecord).id === 'string' &&
          typeof (item as ProviderRecord).name === 'string' &&
          typeof (item as ProviderRecord).baseUrl === 'string' &&
          typeof (item as ProviderRecord).apiKeyEncrypted === 'string' &&
          typeof (item as ProviderRecord).model === 'string'
      );
    });
  }

  if (Array.isArray(obj.usageLogs)) {
    base.usageLogs = obj.usageLogs
      .filter((item): item is UsageLogRecord => {
        return Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as UsageLogRecord).id === 'string' &&
            typeof (item as UsageLogRecord).createdAt === 'string'
        );
      })
      .slice(0, 200);
  }

  if (obj.quotasByUid && typeof obj.quotasByUid === 'object') {
    base.quotasByUid = obj.quotasByUid as ServerStoreData['quotasByUid'];
  }

  if (obj.quotasByIp && typeof obj.quotasByIp === 'object') {
    base.quotasByIp = obj.quotasByIp as ServerStoreData['quotasByIp'];
  }

  return base;
}

export function readStore(): ServerStoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(config.storeFilePath)) {
      const content = fs.readFileSync(config.storeFilePath, 'utf-8');
      memoryStore = sanitizeStore(JSON.parse(content));
      return memoryStore;
    }
  } catch (error) {
    console.warn('[Promptin.Aja] Failed to read server store, initializing fresh store:', error instanceof Error ? error.message : 'unknown');
  }
  memoryStore = defaultStore();
  writeStore(memoryStore);
  return memoryStore;
}

export function writeStore(data: ServerStoreData): void {
  memoryStore = data;
  const dir = path.dirname(config.storeFilePath);
  ensureDir(dir);
  const tmpPath = `${config.storeFilePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, config.storeFilePath);
}

export function syncProviderDailyCounters(store: ServerStoreData): boolean {
  const today = todayKey();
  let changed = false;
  for (const provider of store.providers) {
    if (provider.usageDate !== today) {
      provider.usageDate = today;
      provider.usedToday = 0;
      changed = true;
    }
  }
  return changed;
}

export function toPublicProvider(provider: ProviderRecord): PublicProviderDto {
  return {
    id: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl,
    keyMask: provider.keyMask,
    model: provider.model,
    priority: provider.priority,
    isActive: provider.isActive,
    dailyLimit: provider.dailyLimit,
    usedToday: provider.usedToday,
    cooldownUntil: provider.cooldownUntil,
    createdAt: provider.createdAt,
    updatedAt: provider.updatedAt
  };
}

export function appendUsageLog(entry: Omit<UsageLogRecord, 'id' | 'createdAt'>): UsageLogRecord {
  const store = readStore();
  const record: UsageLogRecord = {
    id: `log-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
    providerId: entry.providerId,
    providerName: entry.providerName,
    kind: entry.kind,
    statusCode: entry.statusCode,
    tokens: entry.tokens,
    latencyMs: entry.latencyMs
  };
  store.usageLogs.unshift(record);
  if (store.usageLogs.length > 200) {
    store.usageLogs.length = 200;
  }
  writeStore(store);
  return record;
}
