import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { testStoredProvider } from '../gateway/index.js';
import { fetchOpenAICompatibleModels } from '../gateway/openai-client.js';
import { decryptSecret, encryptSecret, maskApiKey } from '../lib/crypto.js';
import {
  DEFAULT_AI_SLOTS,
  DEFAULT_OUTPUT_CONFIG,
  deleteProviderById,
  deleteSkillById,
  getOutputConfig,
  getStorageMode,
  listSkills,
  readStore,
  saveAiSlots,
  saveAllProviders,
  saveDailyLimit,
  saveOutputConfig,
  saveProvider,
  saveSkill,
  syncAndPersistProviderCounters,
  todayKey,
  toPublicProvider,
  validateOutputConfigInput
} from '../lib/store.js';
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest
} from '../middleware/auth.js';
import {
  cleanInputString,
  isAllowedGitHubSkillHost,
  isSkillCategory,
  MAX_SKILL_BYTES,
  parseAndValidateGitHubSkillUrl,
  validateModelName,
  validateProviderBaseUrl,
  validateSkillTextBuffer
} from '../middleware/validate.js';
import type { AiSlotRecord, AiSlotTier, ProviderRecord, SkillCategory, SkillRecord } from '../types.js';

export const adminRouter = Router();

const ADMIN_RESOURCE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

function isValidAdminResourceId(id: string): boolean {
  return ADMIN_RESOURCE_ID_RE.test(id);
}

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

  const rawAvailableModels = Array.isArray(body?.availableModels)
    ? body.availableModels
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .map((m) => m.trim())
        .slice(0, 200)
    : undefined;

  const now = new Date().toISOString();
  const record: ProviderRecord = {
    id: `prov-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    name,
    baseUrl,
    apiKeyEncrypted: encryptSecret(apiKey),
    keyMask: maskApiKey(apiKey),
    model,
    ...(rawAvailableModels && rawAvailableModels.length > 0 ? { availableModels: rawAvailableModels } : {}),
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

  if (providerId) {
    const store = await readStore({ forceRefresh: true });
    const existing = store.providers.find((p) => p.id === providerId);
    if (existing) {
      existing.availableModels = result.models.slice(0, 200);
      existing.updatedAt = new Date().toISOString();
      await saveProvider(existing);
    }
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
  const id = String(req.params.id ?? '');
  if (!isValidAdminResourceId(id)) {
    res.status(400).json({ error: 'ID provider tidak valid.' });
    return;
  }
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

  if (Array.isArray(body?.availableModels)) {
    provider.availableModels = body.availableModels
      .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      .map((m) => m.trim())
      .slice(0, 200);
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
  if (!isValidAdminResourceId(id)) {
    res.status(400).json({ error: 'ID provider tidak valid.' });
    return;
  }
  const deleted = await deleteProviderById(id);
  if (!deleted) {
    res.status(404).json({ error: 'Provider tidak ditemukan.' });
    return;
  }

  res.json({ deleted: true, id, storageMode: getStorageMode() });
});

adminRouter.post('/admin/providers/:id/test', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  if (!isValidAdminResourceId(id)) {
    res.status(400).json({ error: 'ID provider tidak valid.' });
    return;
  }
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

adminRouter.get('/admin/skills', async (_req: AuthenticatedRequest, res: Response) => {
  const skills = await listSkills({ forceRefresh: true });
  res.json({
    skills,
    storageMode: getStorageMode()
  });
});

adminRouter.post('/admin/skills', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const name = cleanInputString(body?.name, 120);
  const categoryRaw = body?.category ?? 'general';
  const rawContent = typeof body?.content === 'string' ? body.content : '';
  const sourceUrl = cleanInputString(body?.sourceUrl, 500);
  const active = body?.active === undefined ? true : Boolean(body.active);

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama skill minimal 2 karakter.' });
    return;
  }
  if (!isSkillCategory(categoryRaw)) {
    res.status(400).json({ error: 'Kategori skill tidak valid.' });
    return;
  }

  const contentCheck = validateSkillTextBuffer(Buffer.from(rawContent, 'utf8'), 'text/markdown');
  if (!contentCheck.ok) {
    res.status(400).json({ error: contentCheck.error });
    return;
  }

  if (sourceUrl) {
    try {
      const parsed = new URL(sourceUrl);
      if (parsed.protocol !== 'https:' || !isAllowedGitHubSkillHost(parsed.hostname)) {
        res.status(400).json({
          error: 'Source URL hanya boleh menggunakan https://github.com atau https://raw.githubusercontent.com.'
        });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Format sourceUrl tidak valid.' });
      return;
    }
  }

  const skill: SkillRecord = {
    id: `skill-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    name,
    ...(sourceUrl ? { sourceUrl } : {}),
    category: categoryRaw as SkillCategory,
    content: contentCheck.text,
    active,
    updatedAt: new Date().toISOString()
  };

  await saveSkill(skill);

  res.status(201).json({
    skill,
    storageMode: getStorageMode()
  });
});

async function fetchGitHubSkillContent(rawUrl: string): Promise<
  { ok: true; text: string } | { ok: false; statusCode: number; error: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    let targetUrl = rawUrl;
    let response = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'text/plain, text/markdown, */*;q=0.1',
        'User-Agent': 'PromptinAja-SkillImporter/1.0'
      }
    });

    if (
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 308
    ) {
      const location = response.headers.get('location');
      if (!location) {
        return { ok: false, statusCode: 400, error: 'Redirect dari GitHub tidak memiliki tujuan valid.' };
      }
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, targetUrl);
      } catch {
        return { ok: false, statusCode: 400, error: 'URL redirect dari GitHub tidak valid.' };
      }
      if (nextUrl.protocol !== 'https:' || !isAllowedGitHubSkillHost(nextUrl.hostname)) {
        return {
          ok: false,
          statusCode: 400,
          error: 'Redirect ke host di luar github.com / raw.githubusercontent.com ditolak.'
        };
      }
      targetUrl = nextUrl.toString();
      response = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'text/plain, text/markdown, */*;q=0.1',
          'User-Agent': 'PromptinAja-SkillImporter/1.0'
        }
      });
    }

    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status === 404 ? 404 : 502,
        error:
          response.status === 404
            ? 'File tidak ditemukan di GitHub (404). Pastikan repo bersifat publik dan path benar.'
            : `Gagal mengambil file dari GitHub (HTTP ${response.status}).`
      };
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredLength = Number(contentLengthHeader);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_SKILL_BYTES) {
        return {
          ok: false,
          statusCode: 400,
          error: `Ukuran file melebihi batas maksimal ${Math.round(MAX_SKILL_BYTES / 1024)} KB.`
        };
      }
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    if (response.body) {
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_SKILL_BYTES) {
          await reader.cancel();
          return {
            ok: false,
            statusCode: 400,
            error: `Ukuran file melebihi batas maksimal ${Math.round(MAX_SKILL_BYTES / 1024)} KB.`
          };
        }
        chunks.push(value);
      }
    } else {
      const ab = await response.arrayBuffer();
      if (ab.byteLength > MAX_SKILL_BYTES) {
        return {
          ok: false,
          statusCode: 400,
          error: `Ukuran file melebihi batas maksimal ${Math.round(MAX_SKILL_BYTES / 1024)} KB.`
        };
      }
      chunks.push(new Uint8Array(ab));
    }

    const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    const checked = validateSkillTextBuffer(buffer, response.headers.get('content-type'));
    if (!checked.ok) {
      return { ok: false, statusCode: 400, error: checked.error };
    }

    return { ok: true, text: checked.text };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false, statusCode: 504, error: 'Permintaan ke GitHub timeout. Coba lagi.' };
    }
    return { ok: false, statusCode: 502, error: 'Gagal menghubungi GitHub untuk mengimpor skill.' };
  } finally {
    clearTimeout(timer);
  }
}

adminRouter.post('/admin/skills/import-github', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const parsedUrl = parseAndValidateGitHubSkillUrl(body?.url);
  if (!parsedUrl.ok) {
    res.status(400).json({ error: parsedUrl.error });
    return;
  }

  const categoryRaw = body?.category ?? 'general';
  if (!isSkillCategory(categoryRaw)) {
    res.status(400).json({ error: 'Kategori skill tidak valid.' });
    return;
  }

  const customName = cleanInputString(body?.name, 120);
  const active = body?.active === undefined ? true : Boolean(body.active);

  let textContent = '';
  if (parsedUrl.value.rawUrl) {
    const fetched = await fetchGitHubSkillContent(parsedUrl.value.rawUrl);
    if (!fetched.ok) {
      res.status(fetched.statusCode).json({ error: fetched.error });
      return;
    }
    textContent = fetched.text;
  } else if (parsedUrl.value.isRepoRoot && parsedUrl.value.owner && parsedUrl.value.repo) {
    const owner = parsedUrl.value.owner;
    const repo = parsedUrl.value.repo;
    const branch = parsedUrl.value.branch || 'main';
    const altBranch = branch === 'main' ? 'master' : 'main';
    const candidates = [
      `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/SKILL.md`,
      `https://raw.githubusercontent.com/${owner}/${repo}/${altBranch}/SKILL.md`,
      `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/README.md`,
      `https://raw.githubusercontent.com/${owner}/${repo}/${altBranch}/README.md`
    ];
    let foundText: string | null = null;
    let lastStatus = 404;
    let lastError = 'SKILL.md atau README.md tidak ditemukan di root repository.';
    for (const c of candidates) {
      const resTry = await fetchGitHubSkillContent(c);
      if (resTry.ok) {
        foundText = resTry.text;
        break;
      } else {
        lastStatus = resTry.statusCode;
        lastError = resTry.error;
      }
    }
    if (!foundText) {
      res.status(lastStatus).json({ error: `Gagal menemukan SKILL.md / README.md di repository root: ${lastError}` });
      return;
    }
    textContent = foundText;
  } else {
    res.status(400).json({ error: 'URL GitHub tidak menyediakan path file skill yang valid.' });
    return;
  }

  const skill: SkillRecord = {
    id: `skill-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    name: (customName && customName.length >= 2) ? customName : parsedUrl.value.suggestedName,
    sourceUrl: parsedUrl.value.sourceUrl,
    category: categoryRaw,
    content: textContent,
    active,
    updatedAt: new Date().toISOString()
  };

  await saveSkill(skill);

  res.status(201).json({
    skill,
    storageMode: getStorageMode()
  });
});

adminRouter.patch('/admin/skills/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  if (!isValidAdminResourceId(id)) {
    res.status(400).json({ error: 'ID skill tidak valid.' });
    return;
  }
  const skills = await listSkills({ forceRefresh: true });
  const existing = skills.find((s) => s.id === id);
  if (!existing) {
    res.status(404).json({ error: 'Skill tidak ditemukan.' });
    return;
  }

  const body = req.body as Record<string, unknown> | undefined;
  const updated: SkillRecord = { ...existing };

  if (body?.name !== undefined) {
    const name = cleanInputString(body.name, 120);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nama skill minimal 2 karakter.' });
      return;
    }
    updated.name = name;
  }

  if (body?.category !== undefined) {
    if (!isSkillCategory(body.category)) {
      res.status(400).json({ error: 'Kategori skill tidak valid.' });
      return;
    }
    updated.category = body.category;
  }

  if (body?.content !== undefined) {
    const rawContent = typeof body.content === 'string' ? body.content : '';
    const checked = validateSkillTextBuffer(Buffer.from(rawContent, 'utf8'), 'text/markdown');
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    updated.content = checked.text;
  }

  if (body?.active !== undefined) {
    updated.active = Boolean(body.active);
  }

  updated.updatedAt = new Date().toISOString();
  await saveSkill(updated);

  res.json({
    skill: updated,
    storageMode: getStorageMode()
  });
});

adminRouter.delete('/admin/skills/:id', async (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id ?? '');
  if (!isValidAdminResourceId(id)) {
    res.status(400).json({ error: 'ID skill tidak valid.' });
    return;
  }
  const deleted = await deleteSkillById(id);
  if (!deleted) {
    res.status(404).json({ error: 'Skill tidak ditemukan.' });
    return;
  }

  res.json({
    deleted: true,
    id,
    storageMode: getStorageMode()
  });
});

adminRouter.get('/admin/ai-slots', async (_req: AuthenticatedRequest, res: Response) => {
  const store = await readStore({ forceRefresh: true });
  res.json({ slots: store.aiSlots || DEFAULT_AI_SLOTS });
});

adminRouter.put('/admin/ai-slots', async (req: AuthenticatedRequest, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const rawSlots = body?.slots;
  if (!Array.isArray(rawSlots)) {
    res.status(400).json({ error: 'Data slots harus berupa array.' });
    return;
  }
  const slots: AiSlotRecord[] = rawSlots.map((item: any, idx: number) => ({
    id: String(item.id || `slot-${idx}`),
    label: cleanInputString(item.label, 80),
    description: cleanInputString(item.description, 200),
    tier: (item.tier === 'pro' ? 'pro' : 'free') as AiSlotTier,
    providerId: String(item.providerId || ''),
    modelId: String(item.modelId || ''),
    enabled: item.enabled !== false,
    order: Number.isInteger(Number(item.order)) ? Number(item.order) : idx + 1,
    ...(typeof item.supportsThinking === 'boolean'
      ? { supportsThinking: item.supportsThinking }
      : {})
  }));

  await saveAiSlots(slots);
  res.json({ slots, ok: true, storageMode: getStorageMode() });
});

adminRouter.get('/admin/output-config', async (_req: AuthenticatedRequest, res: Response) => {
  const outputConfig = await getOutputConfig({ forceRefresh: true });
  res.json({
    outputConfig,
    defaultConfig: DEFAULT_OUTPUT_CONFIG,
    storageMode: getStorageMode()
  });
});

adminRouter.put('/admin/output-config', async (req: AuthenticatedRequest, res: Response) => {
  const checked = validateOutputConfigInput(req.body);
  if (!checked.ok) {
    res.status(400).json({ error: checked.error });
    return;
  }

  const saved = await saveOutputConfig(checked.value);
  res.json({
    outputConfig: saved,
    ok: true,
    storageMode: getStorageMode()
  });
});

