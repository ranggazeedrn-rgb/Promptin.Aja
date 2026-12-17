import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import type {
  ProviderRecord,
  PublicProviderDto,
  QuotaEntry,
  ServerStoreData,
  StorageMode,
  UsageLogRecord
} from '../types.js';
import { getAdminFirestore } from './firebase-auth.js';

const MAX_USAGE_LOGS = 200;
const SETTINGS_DOC_ID = 'global';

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

export function clampDailyLimit(value: unknown, fallback = config.defaultDailyLimit): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(20, Math.max(1, Math.round(num)));
}

function defaultStore(): ServerStoreData {
  return {
    dailyLimit: clampDailyLimit(config.defaultDailyLimit, 5),
    providers: [],
    usageLogs: [],
    quotasByUid: {},
    quotasByIp: {}
  };
}

let memoryStore: ServerStoreData | null = null;
let firestoreDisabledReason: string | null = null;
let lastLoadedFromFirestoreAt = 0;
const FIRESTORE_CACHE_TTL_MS = 4000;

function fallbackStorageMode(): Exclude<StorageMode, 'firestore'> {
  return config.isVercel ? 'tmp' : 'local';
}

export function getStorageMode(): StorageMode {
  if (getAdminFirestore() && !firestoreDisabledReason) {
    return 'firestore';
  }
  return fallbackStorageMode();
}

function safeQuotaDocId(prefix: 'uid' | 'ip', key: string): string {
  if (/^[a-zA-Z0-9_-]{1,100}$/.test(key)) {
    return `${prefix}_${key}`;
  }
  const digest = crypto.createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 32);
  return `${prefix}_${digest}`;
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  }
}

export function sanitizeStore(raw: unknown): ServerStoreData {
  const base = defaultStore();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.dailyLimit === 'number' && Number.isFinite(obj.dailyLimit)) {
    base.dailyLimit = clampDailyLimit(obj.dailyLimit, base.dailyLimit);
  }

  if (Array.isArray(obj.providers)) {
    base.providers = obj.providers
      .filter((item): item is ProviderRecord => {
        return Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as ProviderRecord).id === 'string' &&
            typeof (item as ProviderRecord).name === 'string' &&
            typeof (item as ProviderRecord).baseUrl === 'string' &&
            typeof (item as ProviderRecord).apiKeyEncrypted === 'string' &&
            typeof (item as ProviderRecord).model === 'string'
        );
      })
      .sort((a, b) => a.priority - b.priority);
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
      .slice(0, MAX_USAGE_LOGS);
  }

  if (obj.quotasByUid && typeof obj.quotasByUid === 'object') {
    base.quotasByUid = obj.quotasByUid as ServerStoreData['quotasByUid'];
  }

  if (obj.quotasByIp && typeof obj.quotasByIp === 'object') {
    base.quotasByIp = obj.quotasByIp as ServerStoreData['quotasByIp'];
  }

  return base;
}

function readFileStore(): ServerStoreData {
  try {
    if (fs.existsSync(config.storeFilePath)) {
      const content = fs.readFileSync(config.storeFilePath, 'utf-8');
      return sanitizeStore(JSON.parse(content));
    }
  } catch (error) {
    console.warn(
      '[Promptin.Aja] Failed to read local/tmp store, initializing fresh store:',
      error instanceof Error ? error.message : 'unknown'
    );
  }
  const fresh = defaultStore();
  writeFileStore(fresh);
  return fresh;
}

function writeFileStore(data: ServerStoreData): void {
  const dir = path.dirname(config.storeFilePath);
  ensureDir(dir);
  const tmpPath = `${config.storeFilePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpPath, config.storeFilePath);
}

function handleFirestoreFallback(opName: string, error: unknown): void {
  const msg = error instanceof Error ? error.message : 'unknown error';
  firestoreDisabledReason = msg;
  console.warn(
    `[Promptin.Aja] Cloud Firestore (${opName}) unavailable, falling back to ${fallbackStorageMode()} store: ${msg}`
  );
}

async function loadFromFirestore(): Promise<ServerStoreData | null> {
  const db = getAdminFirestore();
  if (!db || firestoreDisabledReason) return null;

  try {
    const today = todayKey();
    const [settingsSnap, providersSnap, logsSnap, quotasSnap] = await Promise.all([
      db.collection('settings').doc(SETTINGS_DOC_ID).get(),
      db.collection('providers').get(),
      db
        .collection('usageLogs')
        .orderBy('createdAt', 'desc')
        .limit(MAX_USAGE_LOGS + 20)
        .get(),
      db.collection('quotas').where('date', '==', today).get()
    ]);

    const dailyLimit = settingsSnap.exists
      ? clampDailyLimit(settingsSnap.data()?.dailyLimit, config.defaultDailyLimit)
      : clampDailyLimit(config.defaultDailyLimit, 5);

    const providers: ProviderRecord[] = [];
    for (const docSnap of providersSnap.docs) {
      const data = docSnap.data() as Partial<ProviderRecord>;
      if (
        typeof data.id === 'string' &&
        typeof data.name === 'string' &&
        typeof data.baseUrl === 'string' &&
        typeof data.apiKeyEncrypted === 'string' &&
        typeof data.model === 'string'
      ) {
        providers.push({
          id: data.id,
          name: data.name,
          baseUrl: data.baseUrl,
          apiKeyEncrypted: data.apiKeyEncrypted,
          keyMask: typeof data.keyMask === 'string' ? data.keyMask : '...',
          model: data.model,
          priority: Number.isFinite(Number(data.priority)) ? Number(data.priority) : 1,
          isActive: data.isActive !== false,
          dailyLimit: Number.isFinite(Number(data.dailyLimit)) ? Number(data.dailyLimit) : 100,
          usedToday: Number.isFinite(Number(data.usedToday)) ? Number(data.usedToday) : 0,
          usageDate: typeof data.usageDate === 'string' ? data.usageDate : today,
          cooldownUntil: Number.isFinite(Number(data.cooldownUntil)) ? Number(data.cooldownUntil) : 0,
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()
        });
      }
    }
    providers.sort((a, b) => a.priority - b.priority);

    const usageLogs: UsageLogRecord[] = [];
    const overflowLogRefs = logsSnap.docs.slice(MAX_USAGE_LOGS).map((d) => d.ref);
    for (const docSnap of logsSnap.docs.slice(0, MAX_USAGE_LOGS)) {
      const data = docSnap.data() as Partial<UsageLogRecord>;
      if (typeof data.id === 'string' && typeof data.createdAt === 'string') {
        usageLogs.push({
          id: data.id,
          providerId: typeof data.providerId === 'string' ? data.providerId : '',
          providerName: typeof data.providerName === 'string' ? data.providerName : '',
          kind: (data.kind ?? 'generate') as UsageLogRecord['kind'],
          statusCode: Number(data.statusCode) || 200,
          tokens: Number(data.tokens) || 0,
          latencyMs: Number(data.latencyMs) || 0,
          createdAt: data.createdAt
        });
      }
    }

    const quotasByUid: Record<string, QuotaEntry> = {};
    const quotasByIp: Record<string, QuotaEntry> = {};
    for (const docSnap of quotasSnap.docs) {
      const data = docSnap.data() as {
        type?: unknown;
        key?: unknown;
        date?: unknown;
        count?: unknown;
      };
      if (data.date !== today || typeof data.key !== 'string') continue;
      const entry: QuotaEntry = {
        date: today,
        count: Math.max(0, Number(data.count) || 0)
      };
      if (data.type === 'uid') {
        quotasByUid[data.key] = entry;
      } else if (data.type === 'ip') {
        quotasByIp[data.key] = entry;
      }
    }

    const loaded = sanitizeStore({
      dailyLimit,
      providers,
      usageLogs,
      quotasByUid,
      quotasByIp
    });

    const countersSynced = syncProviderDailyCounters(loaded);
    if (countersSynced || overflowLogRefs.length > 0) {
      const batch = db.batch();
      if (countersSynced) {
        for (const p of loaded.providers) {
          batch.set(db.collection('providers').doc(p.id), p);
        }
      }
      for (const ref of overflowLogRefs) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    lastLoadedFromFirestoreAt = Date.now();
    return loaded;
  } catch (error) {
    handleFirestoreFallback('load', error);
    return null;
  }
}

export async function readStore(options: { forceRefresh?: boolean } = {}): Promise<ServerStoreData> {
  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    const cacheStale = Date.now() - lastLoadedFromFirestoreAt > FIRESTORE_CACHE_TTL_MS;
    if (!memoryStore || options.forceRefresh || cacheStale) {
      const remote = await loadFromFirestore();
      if (remote) {
        memoryStore = remote;
        return memoryStore;
      }
    } else {
      return memoryStore;
    }
  }

  if (!memoryStore) {
    memoryStore = readFileStore();
  }
  return memoryStore;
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

export async function syncAndPersistProviderCounters(store: ServerStoreData): Promise<void> {
  if (!syncProviderDailyCounters(store)) return;
  await saveAllProviders(store.providers);
}

export async function saveProvider(provider: ProviderRecord): Promise<void> {
  const store = await readStore();
  const idx = store.providers.findIndex((p) => p.id === provider.id);
  if (idx === -1) {
    store.providers.push(provider);
  } else {
    store.providers[idx] = provider;
  }
  store.providers.sort((a, b) => a.priority - b.priority);
  memoryStore = store;

  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    try {
      await db.collection('providers').doc(provider.id).set(provider);
      lastLoadedFromFirestoreAt = Date.now();
      return;
    } catch (error) {
      handleFirestoreFallback('saveProvider', error);
    }
  }
  writeFileStore(store);
}

export async function saveAllProviders(providers: ProviderRecord[]): Promise<void> {
  const store = await readStore();
  store.providers = providers.slice().sort((a, b) => a.priority - b.priority);
  memoryStore = store;

  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    try {
      const batch = db.batch();
      for (const p of store.providers) {
        batch.set(db.collection('providers').doc(p.id), p);
      }
      await batch.commit();
      lastLoadedFromFirestoreAt = Date.now();
      return;
    } catch (error) {
      handleFirestoreFallback('saveAllProviders', error);
    }
  }
  writeFileStore(store);
}

export async function deleteProviderById(id: string): Promise<boolean> {
  const store = await readStore();
  const idx = store.providers.findIndex((p) => p.id === id);
  if (idx === -1) return false;

  store.providers.splice(idx, 1);
  store.providers.forEach((p, index) => {
    p.priority = index + 1;
  });
  memoryStore = store;

  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    try {
      const batch = db.batch();
      batch.delete(db.collection('providers').doc(id));
      for (const p of store.providers) {
        batch.set(db.collection('providers').doc(p.id), p);
      }
      await batch.commit();
      lastLoadedFromFirestoreAt = Date.now();
      return true;
    } catch (error) {
      handleFirestoreFallback('deleteProvider', error);
    }
  }
  writeFileStore(store);
  return true;
}

export async function saveDailyLimit(dailyLimit: number): Promise<number> {
  const clamped = clampDailyLimit(dailyLimit, 5);
  const store = await readStore();
  store.dailyLimit = clamped;
  memoryStore = store;

  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    try {
      await db.collection('settings').doc(SETTINGS_DOC_ID).set(
        {
          dailyLimit: clamped,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      lastLoadedFromFirestoreAt = Date.now();
      return clamped;
    } catch (error) {
      handleFirestoreFallback('saveDailyLimit', error);
    }
  }
  writeFileStore(store);
  return clamped;
}

export async function getQuotaSnapshot(
  uid: string,
  ipHash: string
): Promise<{ used: number; limit: number; date: string }> {
  const today = todayKey();
  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    try {
      const uidDocId = safeQuotaDocId('uid', uid);
      const ipDocId = safeQuotaDocId('ip', ipHash);
      const [settingsSnap, uidSnap, ipSnap] = await Promise.all([
        db.collection('settings').doc(SETTINGS_DOC_ID).get(),
        db.collection('quotas').doc(uidDocId).get(),
        db.collection('quotas').doc(ipDocId).get()
      ]);

      const limit = settingsSnap.exists
        ? clampDailyLimit(settingsSnap.data()?.dailyLimit, config.defaultDailyLimit)
        : clampDailyLimit(config.defaultDailyLimit, 5);

      const uidData = uidSnap.exists ? (uidSnap.data() as Partial<QuotaEntry>) : null;
      const ipData = ipSnap.exists ? (ipSnap.data() as Partial<QuotaEntry>) : null;

      const uidCount = uidData?.date === today ? Math.max(0, Number(uidData.count) || 0) : 0;
      const ipCount = ipData?.date === today ? Math.max(0, Number(ipData.count) || 0) : 0;

      if (memoryStore) {
        memoryStore.dailyLimit = limit;
        memoryStore.quotasByUid[uid] = { date: today, count: uidCount };
        memoryStore.quotasByIp[ipHash] = { date: today, count: ipCount };
      }

      return {
        used: Math.max(uidCount, ipCount),
        limit,
        date: today
      };
    } catch (error) {
      handleFirestoreFallback('getQuotaSnapshot', error);
    }
  }

  const store = await readStore();
  const uidEntry = store.quotasByUid[uid]?.date === today ? store.quotasByUid[uid] : { date: today, count: 0 };
  const ipEntry = store.quotasByIp[ipHash]?.date === today ? store.quotasByIp[ipHash] : { date: today, count: 0 };
  return {
    used: Math.max(uidEntry.count, ipEntry.count),
    limit: store.dailyLimit,
    date: today
  };
}

export async function consumeQuotaEntry(
  uid: string,
  ipHash: string
): Promise<{ used: number; limit: number; date: string }> {
  const today = todayKey();
  const current = await getQuotaSnapshot(uid, ipHash);
  const limit = current.limit;
  const db = getAdminFirestore();

  if (db && !firestoreDisabledReason) {
    try {
      const uidDocId = safeQuotaDocId('uid', uid);
      const ipDocId = safeQuotaDocId('ip', ipHash);
      const txCounts = await db.runTransaction(async (tx) => {
        const uidRef = db.collection('quotas').doc(uidDocId);
        const ipRef = db.collection('quotas').doc(ipDocId);
        const [uidSnap, ipSnap] = await Promise.all([tx.get(uidRef), tx.get(ipRef)]);
        const uData = uidSnap.exists ? (uidSnap.data() as Partial<QuotaEntry>) : null;
        const iData = ipSnap.exists ? (ipSnap.data() as Partial<QuotaEntry>) : null;
        const uNext = (uData?.date === today ? Math.max(0, Number(uData.count) || 0) : 0) + 1;
        const iNext = (iData?.date === today ? Math.max(0, Number(iData.count) || 0) : 0) + 1;

        tx.set(uidRef, { type: 'uid', key: uid, date: today, count: uNext });
        tx.set(ipRef, { type: 'ip', key: ipHash, date: today, count: iNext });
        return { uNext, iNext };
      });
      if (memoryStore) {
        memoryStore.quotasByUid[uid] = { date: today, count: txCounts.uNext };
        memoryStore.quotasByIp[ipHash] = { date: today, count: txCounts.iNext };
      }
      return {
        used: Math.max(txCounts.uNext, txCounts.iNext),
        limit,
        date: today
      };
    } catch (error) {
      handleFirestoreFallback('consumeQuotaEntry', error);
    }
  }

  const store = await readStore();
  const prevUid = store.quotasByUid[uid]?.date === today ? store.quotasByUid[uid].count : 0;
  const prevIp = store.quotasByIp[ipHash]?.date === today ? store.quotasByIp[ipHash].count : 0;
  const nextUidCount = prevUid + 1;
  const nextIpCount = prevIp + 1;

  store.quotasByUid[uid] = { date: today, count: nextUidCount };
  store.quotasByIp[ipHash] = { date: today, count: nextIpCount };

  for (const k of Object.keys(store.quotasByUid)) {
    if (store.quotasByUid[k]?.date !== today) delete store.quotasByUid[k];
  }
  for (const k of Object.keys(store.quotasByIp)) {
    if (store.quotasByIp[k]?.date !== today) delete store.quotasByIp[k];
  }
  memoryStore = store;

  writeFileStore(store);
  return { used: Math.max(nextUidCount, nextIpCount), limit, date: today };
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

export async function appendUsageLog(
  entry: Omit<UsageLogRecord, 'id' | 'createdAt'>
): Promise<UsageLogRecord> {
  const store = await readStore();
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
  if (store.usageLogs.length > MAX_USAGE_LOGS) {
    store.usageLogs.length = MAX_USAGE_LOGS;
  }
  memoryStore = store;

  const db = getAdminFirestore();
  if (db && !firestoreDisabledReason) {
    try {
      await db.collection('usageLogs').doc(record.id).set(record);
      return record;
    } catch (error) {
      handleFirestoreFallback('appendUsageLog', error);
    }
  }

  writeFileStore(store);
  return record;
}
