import { config } from '../config.js';
import { decryptSecret } from '../lib/crypto.js';
import {
  prependIdentitySystemMessage,
  sanitizeStructuredOutput
} from '../lib/identityGuard.js';
import {
  appendUsageLog,
  readStore,
  saveProvider,
  syncAndPersistProviderCounters
} from '../lib/store.js';
import type { ProviderRecord, UsageLogRecord } from '../types.js';
import { callOpenAICompatible, type ChatMessage } from './openai-client.js';

export class GatewayUnavailableError extends Error {
  constructor(message = 'Server sedang sibuk, coba lagi sebentar.') {
    super(message);
    this.name = 'GatewayUnavailableError';
  }
}

interface CandidateProvider {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  isEnvDefault: boolean;
}

async function buildCandidates(slotId?: string): Promise<CandidateProvider[]> {
  const store = await readStore();
  await syncAndPersistProviderCounters(store);

  const selectedSlot = slotId ? (store.aiSlots || []).find((s) => s.id === slotId && s.enabled) : undefined;
  const isFreeSlot = !selectedSlot || selectedSlot.tier === 'free';

  // Identify providers explicitly assigned to PRO slots to protect free users
  const proSlotProviderIds = new Set(
    (store.aiSlots || [])
      .filter((s) => s.tier === 'pro' && s.providerId)
      .map((s) => s.providerId)
  );

  const now = Date.now();
  const activeProviders = store.providers
    .filter(
      (p) =>
        p.isActive &&
        p.cooldownUntil <= now &&
        p.usedToday < p.dailyLimit
    )
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return (a.cooldownUntil || 0) - (b.cooldownUntil || 0);
    });

  const candidates: CandidateProvider[] = [];

  // If a slot is chosen with a specific provider mapped, attempt to prioritize that provider
  if (selectedSlot?.providerId) {
    const slotProvider = store.providers.find(
      (p) => p.id === selectedSlot.providerId && p.isActive && p.cooldownUntil <= now && p.usedToday < p.dailyLimit
    );
    if (slotProvider) {
      try {
        const apiKey = decryptSecret(slotProvider.apiKeyEncrypted);
        if (apiKey) {
          candidates.push({
            id: slotProvider.id,
            name: `${slotProvider.name} (${selectedSlot.label})`,
            baseUrl: slotProvider.baseUrl,
            model: selectedSlot.modelId ? selectedSlot.modelId : slotProvider.model,
            apiKey,
            isEnvDefault: false
          });
        }
      } catch {
        // Fall back if decrypt fails
      }
    }
  }

  // Next, add active providers that are safe for this tier
  for (const provider of activeProviders) {
    if (candidates.some((c) => c.id === provider.id)) continue;
    // Guardrail: if request is for a free slot, do NOT call providers designated for Pro slots
    if (isFreeSlot && proSlotProviderIds.has(provider.id)) continue;

    try {
      const apiKey = decryptSecret(provider.apiKeyEncrypted);
      if (!apiKey) continue;
      candidates.push({
        id: provider.id,
        name: provider.name,
        baseUrl: provider.baseUrl,
        model: provider.model,
        apiKey,
        isEnvDefault: false
      });
    } catch {
      // Skip providers whose encrypted key cannot be decrypted
    }
  }

  if (config.geminiApiKey) {
    candidates.push({
      id: 'env-gemini-default',
      name: 'Gemini (Default Env)',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: selectedSlot?.modelId && !selectedSlot.providerId ? selectedSlot.modelId : config.geminiModel,
      apiKey: config.geminiApiKey,
      isEnvDefault: true
    });
  }

  return candidates;
}

export async function getGatewayHealthStatus(): Promise<{
  active: boolean;
  providerCount: number;
  readyCount: number;
  mode: 'store' | 'env-gemini' | 'unconfigured';
}> {
  const store = await readStore();
  await syncAndPersistProviderCounters(store);

  if (store.providers.length === 0) {
    const active = Boolean(config.geminiApiKey);
    return {
      active,
      providerCount: active ? 1 : 0,
      readyCount: active ? 1 : 0,
      mode: active ? 'env-gemini' : 'unconfigured'
    };
  }

  const now = Date.now();
  const ready = store.providers.filter(
    (p) => p.isActive && p.cooldownUntil <= now && p.usedToday < p.dailyLimit
  );
  return {
    active: ready.length > 0,
    providerCount: store.providers.length,
    readyCount: ready.length,
    mode: 'store'
  };
}

function shouldCooldown(statusCode: number, timedOut: boolean): boolean {
  return timedOut || statusCode === 429 || statusCode >= 500;
}

async function markProviderSuccess(providerId: string): Promise<void> {
  const store = await readStore();
  const target = store.providers.find((p) => p.id === providerId);
  if (!target) return;
  target.usedToday += 1;
  target.cooldownUntil = 0;
  await saveProvider(target);
}

async function markProviderCooldown(providerId: string): Promise<void> {
  const store = await readStore();
  const target = store.providers.find((p) => p.id === providerId);
  if (!target) return;
  target.cooldownUntil = Date.now() + config.cooldownMs;
  await saveProvider(target);
}

export interface GatewayCallOptions<T> {
  kind: UsageLogRecord['kind'];
  slotId?: string;
  messages: ChatMessage[];
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  parse: (rawContent: string) => T | null;
}

export async function runGatewayWithFallback<T>(
  options: GatewayCallOptions<T>
): Promise<{
  data: T;
  providerId: string;
  providerName: string;
  tokens: number;
  latencyMs: number;
}> {
  const candidates = await buildCandidates(options.slotId);
  if (candidates.length === 0) {
    throw new GatewayUnavailableError();
  }

  let lastErrorReason: string | undefined;

  const protectedMessages = prependIdentitySystemMessage(options.messages);

  for (const candidate of candidates) {
    const result = await callOpenAICompatible({
      baseUrl: candidate.baseUrl,
      apiKey: candidate.apiKey,
      model: candidate.model,
      messages: protectedMessages,
      timeoutMs: config.gatewayTimeoutMs,
      jsonMode: options.jsonMode,
      temperature: options.temperature,
      maxTokens: options.maxTokens
    });

    if (result.ok) {
      const parsed = options.parse(result.content);
      if (parsed !== null) {
        const sanitizedData =
          options.kind === 'design' ? parsed : sanitizeStructuredOutput(parsed);
        await appendUsageLog({
          providerId: candidate.id,
          providerName: candidate.name,
          kind: options.kind,
          statusCode: result.statusCode,
          tokens: result.tokens,
          latencyMs: result.latencyMs,
          ...(options.slotId ? { slotId: options.slotId } : {}),
          modelId: candidate.model
        });
        if (!candidate.isEnvDefault) {
          await markProviderSuccess(candidate.id);
        }
        return {
          data: sanitizedData,
          providerId: candidate.id,
          providerName: candidate.name,
          tokens: result.tokens,
          latencyMs: result.latencyMs
        };
      }

      // Provider returned HTTP 200 but malformed/invalid JSON schema
      lastErrorReason = 'server_error';
      await appendUsageLog({
        providerId: candidate.id,
        providerName: candidate.name,
        kind: options.kind,
        statusCode: 502,
        tokens: result.tokens,
        latencyMs: result.latencyMs,
        ...(options.slotId ? { slotId: options.slotId } : {}),
        modelId: candidate.model,
        errorMessage: 'Output AI tidak sesuai format JSON/skema yang diharapkan.'
      });
      if (!candidate.isEnvDefault) {
        await markProviderCooldown(candidate.id);
      }
      continue;
    }

    lastErrorReason = result.errorReason;
    await appendUsageLog({
      providerId: candidate.id,
      providerName: candidate.name,
      kind: options.kind,
      statusCode: result.statusCode,
      tokens: result.tokens,
      latencyMs: result.latencyMs,
      ...(options.slotId ? { slotId: options.slotId } : {}),
      modelId: candidate.model,
      ...(result.errorMessage ? { errorMessage: result.errorMessage } : {})
    });

    if (!candidate.isEnvDefault && shouldCooldown(result.statusCode, result.timedOut)) {
      await markProviderCooldown(candidate.id);
    }
  }

  if (lastErrorReason === 'api_key_invalid') {
    throw new GatewayUnavailableError(
      'Layanan AI belum siap memproses permintaan saat ini. Periksa konfigurasi layanan di halaman Admin atau coba lagi sebentar.'
    );
  }

  throw new GatewayUnavailableError();
}

const TEST_CONNECTION_TIMEOUT_MS = 25_000;

export async function testStoredProvider(provider: ProviderRecord): Promise<{
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  tokens: number;
  message: string;
}> {
  let apiKey: string;
  try {
    apiKey = decryptSecret(provider.apiKeyEncrypted);
  } catch {
    return {
      ok: false,
      statusCode: 500,
      latencyMs: 0,
      tokens: 0,
      message: 'API key tidak dapat didekripsi. Periksa ENCRYPTION_KEY atau simpan ulang API key.'
    };
  }

  const result = await callOpenAICompatible({
    baseUrl: provider.baseUrl,
    apiKey,
    model: provider.model,
    messages: [{ role: 'user', content: 'Reply with OK' }],
    timeoutMs: TEST_CONNECTION_TIMEOUT_MS,
    jsonMode: false,
    temperature: 0,
    maxTokens: 128,
    allowReasoningFallback: true
  });

  await appendUsageLog({
    providerId: provider.id,
    providerName: provider.name,
    kind: 'test',
    statusCode: result.statusCode,
    tokens: result.tokens,
    latencyMs: result.latencyMs,
    modelId: provider.model,
    ...(result.errorMessage ? { errorMessage: result.errorMessage } : {})
  });

  if (result.ok) {
    const store = await readStore();
    const target = store.providers.find((p) => p.id === provider.id);
    if (target) {
      target.cooldownUntil = 0;
      await saveProvider(target);
    }
    return {
      ok: true,
      statusCode: result.statusCode,
      latencyMs: result.latencyMs,
      tokens: result.tokens,
      message: `Uji koneksi: ${result.statusCode} OK dalam ${result.latencyMs} ms untuk model ${provider.model}.`
    };
  }

  return {
    ok: false,
    statusCode: result.statusCode,
    latencyMs: result.latencyMs,
    tokens: result.latencyMs ? result.tokens : 0,
    message: result.timedOut
      ? 'Timeout setelah 25 detik — coba ulang atau gunakan model yang lebih cepat.'
      : result.errorMessage
        ? `HTTP ${result.statusCode}: ${result.errorMessage}`
        : `Uji koneksi gagal dengan status HTTP ${result.statusCode} (${result.latencyMs} ms).`
  };
}
