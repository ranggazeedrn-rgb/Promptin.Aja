import { config } from '../config.js';
import { decryptSecret } from '../lib/crypto.js';
import { generateGeminiNativeJson } from '../lib/gemini-client.js';
import {
  appendUsageLog,
  readStore,
  saveProvider,
  syncAndPersistProviderCounters
} from '../lib/store.js';
import type { PrdSection, ProjectTypeId, ProviderRecord, UsageLogRecord } from '../types.js';
import {
  callOpenAICompatible,
  isGeminiOpenAIEndpoint,
  type ChatMessage,
  type OpenAICompatibleResult
} from './openai-client.js';
import {
  buildGeneratePrdBatchMessages,
  buildPrdBatchJsonSchema,
  mergePrdBatches,
  parseGeneratePrdBatchResponse,
  PRD_BATCH_MAX_TOKENS,
  type PrdBatchKey,
  type PrdBatchResult
} from './prompts.js';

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

async function buildCandidates(): Promise<CandidateProvider[]> {
  const store = await readStore();
  await syncAndPersistProviderCounters(store);

  if (store.providers.length === 0) {
    if (!config.geminiApiKey) return [];
    return [
      {
        id: 'env-gemini-default',
        name: 'Gemini (Default Env)',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: config.geminiModel,
        apiKey: config.geminiApiKey,
        isEnvDefault: true
      }
    ];
  }

  const now = Date.now();
  const activeProviders = store.providers
    .filter(
      (p) =>
        p.isActive &&
        p.cooldownUntil <= now &&
        p.usedToday < p.dailyLimit
    )
    .sort((a, b) => a.priority - b.priority);

  const candidates: CandidateProvider[] = [];
  for (const provider of activeProviders) {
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
      // Skip providers whose encrypted key cannot be decrypted with current ENCRYPTION_KEY
    }
  }

  if (config.geminiApiKey) {
    candidates.push({
      id: 'env-gemini-default',
      name: 'Gemini (Default Env)',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: config.geminiModel,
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
  messages: ChatMessage[];
  jsonMode?: boolean;
  jsonSchema?: Record<string, unknown>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  fastThinking?: boolean;
  preferNativeGemini?: boolean;
  parse: (rawContent: string) => T | null;
}

export interface GatewayCallResult<T> {
  data: T;
  providerId: string;
  providerName: string;
  tokens: number;
  latencyMs: number;
}

async function executeCandidateRequest(
  candidate: CandidateProvider,
  options: Pick<
    GatewayCallOptions<unknown>,
    | 'messages'
    | 'jsonMode'
    | 'jsonSchema'
    | 'temperature'
    | 'maxTokens'
    | 'timeoutMs'
    | 'fastThinking'
    | 'preferNativeGemini'
  >
): Promise<OpenAICompatibleResult> {
  const timeoutMs = options.timeoutMs ?? config.gatewayTimeoutMs;

  if (options.preferNativeGemini && options.jsonMode && isGeminiOpenAIEndpoint(candidate.baseUrl)) {
    const systemMsg = options.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    const userMsg = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => m.content)
      .join('\n\n');

    const nativeResult = await generateGeminiNativeJson({
      apiKey: candidate.apiKey,
      model: candidate.model,
      systemInstruction: systemMsg,
      userPrompt: userMsg,
      schema: options.jsonSchema,
      maxOutputTokens: options.maxTokens,
      timeoutMs
    });

    if (nativeResult.ok) {
      return nativeResult;
    }

    // If native Interactions API rejects this specific model name/shape (400/404), retry via OpenAI-compat endpoint
    if (nativeResult.statusCode !== 400 && nativeResult.statusCode !== 404) {
      return nativeResult;
    }
  }

  return callOpenAICompatible({
    baseUrl: candidate.baseUrl,
    apiKey: candidate.apiKey,
    model: candidate.model,
    messages: options.messages,
    timeoutMs,
    jsonMode: options.jsonMode,
    temperature: options.temperature,
    maxTokens: options.maxTokens,
    fastThinking: options.fastThinking
  });
}

async function runWithCandidates<T>(
  candidates: CandidateProvider[],
  options: GatewayCallOptions<T>
): Promise<GatewayCallResult<T>> {
  if (candidates.length === 0) {
    throw new GatewayUnavailableError();
  }

  let lastErrorReason: string | undefined;

  for (const candidate of candidates) {
    const result = await executeCandidateRequest(candidate, options);

    if (result.ok) {
      const parsed = options.parse(result.content);
      if (parsed !== null) {
        await appendUsageLog({
          providerId: candidate.id,
          providerName: candidate.name,
          kind: options.kind,
          statusCode: result.statusCode,
          tokens: result.tokens,
          latencyMs: result.latencyMs
        });
        if (!candidate.isEnvDefault) {
          await markProviderSuccess(candidate.id);
        }
        return {
          data: parsed,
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
        latencyMs: result.latencyMs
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
      latencyMs: result.latencyMs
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

export async function runGatewayWithFallback<T>(
  options: GatewayCallOptions<T>
): Promise<GatewayCallResult<T>> {
  const candidates = await buildCandidates();
  return runWithCandidates(candidates, options);
}

export interface ParallelPrdBatchOutput {
  data: { title: string; sections: PrdSection[] };
  tokens: number;
  latencyMs: number;
  batchA: { providerId: string; providerName: string; latencyMs: number; tokens: number };
  batchB: { providerId: string; providerName: string; latencyMs: number; tokens: number };
}

export async function executeParallelPrdBatches(params: {
  runBatch: (batch: PrdBatchKey) => Promise<GatewayCallResult<PrdBatchResult>>;
  fallbackTitle?: string;
}): Promise<ParallelPrdBatchOutput> {
  const startedAt = Date.now();
  const [resA, resB] = await Promise.all([
    params.runBatch('A'),
    params.runBatch('B')
  ]);

  const merged = mergePrdBatches(resA.data, resB.data, params.fallbackTitle);
  if (!merged) {
    throw new GatewayUnavailableError('Hasil PRD belum lengkap. Silakan coba lagi.');
  }

  const wallLatencyMs = Date.now() - startedAt;

  return {
    data: merged,
    tokens: resA.tokens + resB.tokens,
    latencyMs: Math.max(wallLatencyMs, resA.latencyMs, resB.latencyMs),
    batchA: {
      providerId: resA.providerId,
      providerName: resA.providerName,
      latencyMs: resA.latencyMs,
      tokens: resA.tokens
    },
    batchB: {
      providerId: resB.providerId,
      providerName: resB.providerName,
      latencyMs: resB.latencyMs,
      tokens: resB.tokens
    }
  };
}

export async function runParallelPrdBatchesWithFallback(params: {
  idea: string;
  projectType: ProjectTypeId;
  answers: Record<string, string>;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<ParallelPrdBatchOutput> {
  const candidates = await buildCandidates();
  if (candidates.length === 0) {
    throw new GatewayUnavailableError();
  }

  const maxTokens = params.maxTokens ?? PRD_BATCH_MAX_TOKENS;
  const timeoutMs = params.timeoutMs ?? 24_000;

  return executeParallelPrdBatches({
    runBatch: (batch) =>
      runWithCandidates(candidates, {
        kind: 'generate',
        messages: buildGeneratePrdBatchMessages(batch, params.idea, params.projectType, params.answers),
        jsonMode: true,
        jsonSchema: buildPrdBatchJsonSchema(batch),
        temperature: 0.3,
        maxTokens,
        timeoutMs,
        fastThinking: true,
        preferNativeGemini: true,
        parse: (raw) => parseGeneratePrdBatchResponse(batch, raw)
      })
  });
}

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
    messages: [
      { role: 'system', content: 'Jawab sangat singkat.' },
      { role: 'user', content: 'Balas hanya dengan: OK' }
    ],
    timeoutMs: config.gatewayTimeoutMs,
    jsonMode: false,
    temperature: 0,
    maxTokens: 16
  });

  await appendUsageLog({
    providerId: provider.id,
    providerName: provider.name,
    kind: 'test',
    statusCode: result.statusCode,
    tokens: result.tokens,
    latencyMs: result.latencyMs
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
      ? `Uji koneksi gagal: timeout setelah ${result.latencyMs} ms.`
      : `Uji koneksi gagal dengan status HTTP ${result.statusCode} (${result.latencyMs} ms).`
  };
}
