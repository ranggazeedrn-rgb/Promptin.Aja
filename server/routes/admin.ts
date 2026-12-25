import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { testStoredProvider } from '../gateway/index.js';
import { fetchOpenAICompatibleModels } from '../gateway/openai-client.js';
import { decryptSecret, encryptSecret, maskApiKey } from '../lib/crypto.js';
import {
  deleteProviderById,
  getStorageMode,
  readStore,
  saveAllProviders,
  saveDailyLimit,
  saveProvider,
  syncAndPersistProviderCounters,
  todayKey,
  toPublicProvider
} from '../lib/store.js';
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest
} from '../middleware/auth.js';
import {
  cleanInputString,
  validateModelName,
  validateProviderBaseUrl
} from '../middleware/validate.js';
import type { ProviderRecord } from '../types.js';

export const adminRouter = Router();

adminRouter.use('/admin', requireAuth, requireAdmin);

adminRouter.get('/admin/providers', async (_req: AuthenticatedRequest, res: Response) => {
  const store = await readStore({ forceRefresh: true });
  await syncAndPersistProviderCounters(store);
  const providers = store.providers
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map(toPublicProvider);

  res.json({
    providers,
    dailyLimit: store.dailyLimit,
    storageMode: getStorageMode()
  });
});

adminRouter.post('/admin/providers', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const name = cleanInputString(body?.name, 60);
  const baseUrl = validateProviderBaseUrl(body?.baseUrl);
  const model = validateModelName(body?.model);
  const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  const isActive = body?.isActive === undefined ? true : Boolean(body.isActive);
  const dailyLimitRaw = Number(body?.dailyLimit ?? 100);

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama provider minimal 2 karakter.' });
    return;
  }
  if (!baseUrl) {
    res.status(400).json({ error: 'Base URL harus berupa alamat https:// yang valid.' });
    return;
  }
  if (!model) {
    res.status(400).json({ error: 'Nama model tidak valid.' });
    return;
  }
  if (apiKey.length < 4 || apiKey.length > 300) {
    res.status(400).json({ error: 'API key wajib diisi (4 sampai 300 karakter).' });
    return;
  }
  if (!Number.isInteger(dailyLimitRaw) || dailyLimitRaw < 1 || dailyLimitRaw > 100000) {
    res.status(400).json({ error: 'Batas harian provider harus angka bulat 1 sampai 100000.' });
    return;
  }

  const store = await readStore({ forceRefresh: true });
  const maxPriority = store.providers.reduce((max, p) => Math.max(max, p.priority), 0);
  const priorityRaw = body?.priority !== undefined ? Number(body.priority) : maxPriority + 1;
  const priority =
    Number.isInteger(priorityRaw) && priorityRaw >= 1 && priorityRaw <= 1000
      ? priorityRaw
      : maxPriority + 1;

  const now = new Date().toISOString();
  const record: ProviderRecord = {
    id: `prov-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    name,
    baseUrl,
    apiKeyEncrypted: encryptSecret(apiKey),
    keyMask: maskApiKey(apiKey),
    model,
    priority,
    isActive,
    dailyLimit: dailyLimitRaw,
    usedToday: 0,
    usageDate: todayKey(),
    cooldownUntil: 0,
    createdAt: now,
    updatedAt: now
  };

  store.providers.push(record);
  store.providers.sort((a, b) => a.priority - b.priority);
  store.providers.forEach((p, idx) => {
    p.priority = idx + 1;
  });
  await saveAllProviders(store.providers);

  res.status(201).json({
    provider: toPublicProvider(record),
    storageMode: getStorageMode()
  });
});

adminRouter.post('/admin/providers/models', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const baseUrl = validateProviderBaseUrl(body?.baseUrl);
  if (!baseUrl) {
    res.status(400).json({
      error: 'Base URL harus berupa alamat https:// publik yang valid (localhost dan IP privat ditolak).'
    });
    return;
  }

  let apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
  const providerId = typeof body?.providerId === 'string' ? body.providerId.trim() : '';

  if (!apiKey && providerId) {
    const store = await readStore({ forceRefresh: true });
    const existing = store.providers.find((p) => p.id === providerId);
    if (!existing) {
      res.status(404).json({ error: 'Provider tidak ditemukan.' });
      return;
    }
    try {
      apiKey = decryptSecret(existing.apiKeyEncrypted);
    } catch {
      res.status(500).json({
        error: 'API key tersimpan tidak dapat didekripsi. Masukkan API key secara manual.'
      });
      return;
    }
  }

  if (apiKey.length < 4 || apiKey.length > 300) {
    res.status(400).json({
      error: 'API key wajib diisi (4 sampai 300 karakter) untuk mengambil daftar model.'
    });
    return;
  }

  const result = await fetchOpenAICompatibleModels({
    baseUrl,
    apiKey,
    timeoutMs: 15_000
  });

  if (!result.ok) {
    res.status(result.statusCode).json({
      error: result.error || `Gagal mengambil daftar model (HTTP ${result.statusCode}).`,
      statusCode: result.statusCode
    });
    return;
  }

  res.json({
    models: result.models,
    total: result.models.length
  });
});

adminRouter.patch('/admin/providers/reorder', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const orderedIds = Array.isArray(body?.orderedIds)
    ? body.orderedIds.filter((id): id is string => typeof id === 'string')
    : null;

  if (!orderedIds || orderedIds.length === 0) {
    res.status(400).json({ error: 'Daftar orderedIds wajib diisi.' });
    return;
  }

  const store = await readStore({ forceRefresh: true });
  const orderMap = new Map<string, number>();
  orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));

  let nextTail = orderedIds.length + 1;
  store.providers.forEach((p) => {
    const assigned = orderMap.get(p.id);
    if (assigned !== undefined) {
      p.priority = assigned;
    } else {
      p.priority = nextTail++;
    }
    p.updatedAt = new Date().toISOString();
  });

  store.providers.sort((a, b) => a.priority - b.priority);
  store.providers.forEach((p, idx) => {
    p.priority = idx + 1;
  });
  await saveAllProviders(store.providers);

  res.json({
    providers: store.providers.map(toPublicProvider),
    storageMode: getStorageMode()
  });
});

adminRouter.patch('/admin/providers/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id;
  const store = await readStore({ forceRefresh: true });
  const provider = store.providers.find((p) => p.id === id);
  if (!provider) {
    res.status(404).json({ error: 'Provider tidak ditemukan.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  if (body?.name !== undefined) {
    const name = cleanInputString(body.name, 60);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nama provider minimal 2 karakter.' });
      return;
    }
    provider.name = name;
  }

  if (body?.baseUrl !== undefined) {
    const baseUrl = validateProviderBaseUrl(body.baseUrl);
    if (!baseUrl) {
      res.status(400).json({ error: 'Base URL harus berupa alamat https:// yang valid.' });
      return;
    }
    provider.baseUrl = baseUrl;
  }

  if (body?.model !== undefined) {
    const model = validateModelName(body.model);
    if (!model) {
      res.status(400).json({ error: 'Nama model tidak valid.' });
      return;
    }
    provider.model = model;
  }

  if (typeof body?.apiKey === 'string' && body.apiKey.trim().length > 0) {
    const apiKey = body.apiKey.trim();
    if (apiKey.length < 4 || apiKey.length > 300) {
      res.status(400).json({ error: 'API key harus 4 sampai 300 karakter.' });
      return;
    }
    provider.apiKeyEncrypted = encryptSecret(apiKey);
    provider.keyMask = maskApiKey(apiKey);
  }

  if (body?.isActive !== undefined) {
    provider.isActive = Boolean(body.isActive);
  }

  if (body?.dailyLimit !== undefined) {
    const dailyLimit = Number(body.dailyLimit);
    if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100000) {
      res.status(400).json({ error: 'Batas harian provider harus angka bulat 1 sampai 100000.' });
      return;
    }
    provider.dailyLimit = dailyLimit;
  }

  if (body?.priority !== undefined) {
    const priority = Number(body.priority);
    if (!Number.isInteger(priority) || priority < 1 || priority > 1000) {
      res.status(400).json({ error: 'Prioritas harus angka bulat minimal 1.' });
      return;
    }
    provider.priority = priority;
  }

  if (body?.resetCooldown === true) {
    provider.cooldownUntil = 0;
  }

  provider.updatedAt = new Date().toISOString();
  if (body?.priority !== undefined) {
    store.providers.sort((a, b) => a.priority - b.priority);
    store.providers.forEach((p, idx) => {
      p.priority = idx + 1;
    });
    await saveAllProviders(store.providers);
  } else {
    await saveProvider(provider);
  }

  res.json({
    provider: toPublicProvider(provider),
    storageMode: getStorageMode()
  });
});

adminRouter.delete('/admin/providers/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  const deleted = await deleteProviderById(id);
  if (!deleted) {
    res.status(404).json({ error: 'Provider tidak ditemukan.' });
    return;
  }

  res.json({ deleted: true, id, storageMode: getStorageMode() });
});

adminRouter.post('/admin/providers/:id/test', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  const store = await readStore({ forceRefresh: true });
  const provider = store.providers.find((p) => p.id === id);
  if (!provider) {
    res.status(404).json({ error: 'Provider tidak ditemukan.' });
    return;
  }

  const result = await testStoredProvider(provider);
  res.status(result.ok ? 200 : 502).json(result);
});

adminRouter.get('/admin/logs', async (_req: AuthenticatedRequest, res: Response) => {
  const store = await readStore({ forceRefresh: true });
  const logs = store.usageLogs.slice(0, 200);
  const errorCount = logs.filter((l) => l.statusCode >= 400).length;
  const avgLatencyMs = logs.length
    ? Math.round(logs.reduce((sum, l) => sum + l.latencyMs, 0) / logs.length)
    : 0;
  const totalTokens = logs.reduce((sum, l) => sum + (Number(l.tokens) || 0), 0);
  const successRate = logs.length
    ? Math.round(((logs.length - errorCount) / logs.length) * 1000) / 10
    : 100;
  const usedProviders = new Set(logs.map((l) => l.providerId)).size;

  const today = todayKey();
  const uidEntriesToday = Object.values(store.quotasByUid).filter(
    (entry) => entry && entry.date === today && entry.count > 0
  );
  const totalGeneratesToday = uidEntriesToday.reduce((sum, entry) => sum + entry.count, 0);

  res.json({
    logs,
    summary: {
      totalRequests: logs.length,
      errorCount,
      avgLatencyMs,
      usedProviders,
      totalTokens,
      successRate
    },
    quotaOverview: {
      date: today,
      activeUsersToday: uidEntriesToday.length,
      totalGeneratesToday
    },
    storageMode: getStorageMode()
  });
});

adminRouter.get('/admin/settings', async (_req: AuthenticatedRequest, res: Response) => {
  const store = await readStore({ forceRefresh: true });
  res.json({
    dailyLimit: store.dailyLimit,
    storageMode: getStorageMode()
  });
});

adminRouter.patch('/admin/settings', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const dailyLimit = Number(body?.dailyLimit);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 20) {
    res.status(400).json({ error: 'Batas generate harian harus angka bulat 1 sampai 20.' });
    return;
  }

  const saved = await saveDailyLimit(dailyLimit);

  res.json({
    dailyLimit: saved,
    storageMode: getStorageMode()
  });
});
