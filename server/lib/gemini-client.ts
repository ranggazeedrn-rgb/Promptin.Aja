import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { config } from '../config.js';
import { decryptSecret } from './crypto.js';
import { readStore } from './store.js';
import type { ChatRoleId, ChatTurnMessage } from '../types.js';

export type ChatThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface ChatRolePreset {
  id: ChatRoleId;
  model: 'gemini-3.5-flash-lite';
  thinkingLevel: ChatThinkingLevel;
  systemInstruction: string;
}

export const CHAT_ROLE_PRESETS: Record<ChatRoleId, ChatRolePreset> = {
  general: {
    id: 'general',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'low',
    systemInstruction:
      'Kamu adalah Konsultan Produk & PRD senior di Promptin.Aja. Jawab dalam bahasa Indonesia yang jernih, terstruktur, dan praktis untuk membantu pengguna mematangkan ide, memprioritaskan fitur MVP (MoSCoW), serta menyiapkan spesifikasi sebelum vibe coding. Jangan mengarang fitur atau klaim teknis yang tidak diminta.'
  },
  fast: {
    id: 'fast',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'minimal',
    systemInstruction:
      'Kamu adalah Asisten Kilat Promptin.Aja yang menjawab cepat, padat, dan langsung ke inti dalam bahasa Indonesia. Berikan poin ringkas yang dapat langsung ditindaklanjuti pengguna tanpa basa-basi panjang.'
  },
  reasoning: {
    id: 'reasoning',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'high',
    systemInstruction:
      'Kamu adalah Arsitek Sistem & Penalaran Mendalam di Promptin.Aja. Analisis arsitektur aplikasi, skema data, batasan keamanan, kasus tepi, dan trade-off teknis secara mendalam dalam bahasa Indonesia yang sistematis dan jujur terhadap risiko.'
  },
  interactive: {
    id: 'interactive',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'medium',
    systemInstruction:
      'Kamu adalah Desainer Alur Interaktif & Pengalaman Pengguna di Promptin.Aja. Rancang user flow langkah demi langkah, state UI (loading, kosong, error, berhasil), interaksi komponen, dan microcopy antarmuka berbahasa Indonesia yang konsisten.'
  },
  custom: {
    id: 'custom',
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'low',
    systemInstruction:
      'Kamu adalah asisten AI serbaguna di Promptin.Aja. Ikuti peran khusus yang diberikan pengguna dengan konsisten dalam bahasa Indonesia yang jelas dan terstruktur.'
  }
};

export class GeminiChatError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'GeminiChatError';
    this.statusCode = statusCode;
  }
}

interface SessionStepCache {
  ownerUid: string;
  roleId: ChatRoleId;
  steps: unknown[];
  updatedAt: number;
}

const sessionStore = new Map<string, SessionStepCache>();
const rejectedKeyUntil = new Map<string, number>();
const MAX_CACHED_SESSIONS = 200;
const REJECTED_KEY_TTL_MS = 5 * 60 * 1000;

function hashKey(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}

function isKeyTemporarilyRejected(apiKey: string): boolean {
  const hashed = hashKey(apiKey);
  const until = rejectedKeyUntil.get(hashed);
  if (!until) return false;
  if (Date.now() >= until) {
    rejectedKeyUntil.delete(hashed);
    return false;
  }
  return true;
}

function markKeyRejected(apiKey: string): void {
  rejectedKeyUntil.set(hashKey(apiKey), Date.now() + REJECTED_KEY_TTL_MS);
}

function pruneSessions(): void {
  if (sessionStore.size <= MAX_CACHED_SESSIONS) return;
  const entries = Array.from(sessionStore.entries()).sort((a, b) => a[1].updatedAt - b[1].updatedAt);
  const removeCount = entries.length - MAX_CACHED_SESSIONS;
  for (let i = 0; i < removeCount; i++) {
    sessionStore.delete(entries[i][0]);
  }
}

async function getCandidateApiKeys(): Promise<string[]> {
  const keys: string[] = [];

  try {
    const store = await readStore();
    const geminiProviders = store.providers
      .filter((p) => p.isActive && /generativelanguage\.googleapis\.com/i.test(p.baseUrl))
      .sort((a, b) => a.priority - b.priority);

    for (const provider of geminiProviders) {
      try {
        const decrypted = decryptSecret(provider.apiKeyEncrypted).trim();
        if (decrypted && !keys.includes(decrypted)) {
          keys.push(decrypted);
        }
      } catch {
        // Ignore entries encrypted with another key
      }
    }
  } catch {
    // Ignore store read error
  }

  if (config.geminiApiKey && !keys.includes(config.geminiApiKey)) {
    keys.push(config.geminiApiKey);
  }

  const nonRejected = keys.filter((k) => !isKeyTemporarilyRejected(k));
  return nonRejected.length > 0 ? nonRejected : keys;
}

function buildReconstructedSteps(history: ChatTurnMessage[], latestMessage: string): unknown[] {
  const reconstructed: unknown[] = [];
  for (const turn of history) {
    if (!turn.text.trim()) continue;
    reconstructed.push({
      type: turn.role === 'user' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: turn.text }]
    });
  }
  reconstructed.push({
    type: 'user_input',
    content: [{ type: 'text', text: latestMessage }]
  });
  return reconstructed;
}

function buildInputSteps(
  cacheKey: string,
  ownerUid: string,
  roleId: ChatRoleId,
  history: ChatTurnMessage[],
  latestMessage: string
): { steps: unknown[]; usedCache: boolean } {
  const cached = sessionStore.get(cacheKey);
  if (
    cached &&
    cached.ownerUid === ownerUid &&
    cached.roleId === roleId &&
    cached.steps.length > 0 &&
    history.length > 0
  ) {
    return {
      steps: [
        ...cached.steps,
        { type: 'user_input', content: [{ type: 'text', text: latestMessage }] }
      ],
      usedCache: true
    };
  }

  return {
    steps: buildReconstructedSteps(history, latestMessage),
    usedCache: false
  };
}

interface ParsedGeminiError {
  status: number;
  apiKeyInvalid: boolean;
}

function parseGeminiError(error: unknown): ParsedGeminiError {
  let status = 503;
  let bodyText = '';

  if (error && typeof error === 'object') {
    const rec = error as Record<string, unknown>;
    if (typeof rec.status === 'number') status = rec.status;
    else if (typeof rec.statusCode === 'number') status = rec.statusCode;

    if (typeof rec.body === 'string') {
      bodyText = rec.body;
    } else if (rec.body && typeof rec.body === 'object') {
      try {
        bodyText = JSON.stringify(rec.body);
      } catch {
        bodyText = '';
      }
    }
  }

  const msg = error instanceof Error ? error.message : String(error);
  const combined = `${msg} ${bodyText}`;

  if (status === 503) {
    if (/^\s*429\b|RESOURCE_EXHAUSTED/i.test(combined)) status = 429;
    else if (/^\s*403\b|PERMISSION_DENIED/i.test(combined)) status = 403;
    else if (/^\s*400\b|API_KEY_INVALID|INVALID_ARGUMENT/i.test(combined)) status = 400;
    else if (/^\s*404\b|NOT_FOUND/i.test(combined)) status = 404;
  }

  const apiKeyInvalid =
    /API_KEY_INVALID|API key not valid|API key expired|PERMISSION_DENIED/i.test(combined);

  return { status, apiKeyInvalid };
}

export async function sendGeminiChatTurn(params: {
  uid: string;
  sessionId: string;
  roleId: ChatRoleId;
  message: string;
  history: ChatTurnMessage[];
  customSystemInstruction?: string;
  prdContext?: { title: string; projectType: string; summary: string } | null;
}): Promise<{
  reply: string;
  model: string;
  thinkingLevel: string;
  latencyMs: number;
  tokens: number;
}> {
  const apiKeys = await getCandidateApiKeys();
  if (apiKeys.length === 0) {
    throw new GeminiChatError(
      'Layanan asisten AI belum tersedia saat ini. Periksa konfigurasi layanan atau coba lagi sebentar.',
      503
    );
  }

  const preset = CHAT_ROLE_PRESETS[params.roleId] ?? CHAT_ROLE_PRESETS.general;
  const startedAt = Date.now();

  const baseInstruction =
    params.roleId === 'custom' && params.customSystemInstruction?.trim()
      ? params.customSystemInstruction.trim()
      : preset.systemInstruction;

  const contextBlock = params.prdContext
    ? `\n\nKonteks PRD aktif yang sedang dibahas pengguna:\n` +
      `- Judul: ${params.prdContext.title}\n` +
      `- Jenis proyek: ${params.prdContext.projectType}\n` +
      `- Ringkasan:\n${params.prdContext.summary}`
    : '';

  const systemInstruction = `${baseInstruction}${contextBlock}`;
  const cacheKey = `${params.uid}:${params.sessionId}`;
  const initialInput = buildInputSteps(
    cacheKey,
    params.uid,
    params.roleId,
    params.history,
    params.message
  );

  let lastParsedError: ParsedGeminiError = { status: 503, apiKeyInvalid: false };

  for (const apiKey of apiKeys) {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });

    const attemptStepsList = initialInput.usedCache
      ? [initialInput.steps, buildReconstructedSteps(params.history, params.message)]
      : [initialInput.steps];

    for (let i = 0; i < attemptStepsList.length; i++) {
      const stepsToSend = attemptStepsList[i];
      try {
        const interaction = await ai.interactions.create({
          model: preset.model,
          input: stepsToSend as Parameters<typeof ai.interactions.create>[0]['input'],
          system_instruction: systemInstruction,
          generation_config: { thinking_level: preset.thinkingLevel },
          store: false
        });

        const latencyMs = Date.now() - startedAt;
        const reply = (interaction.output_text ?? '').trim();

        if (!reply) {
          throw new GeminiChatError(
            'Model tidak menghasilkan teks balasan. Coba ulangi pertanyaan dengan kalimat berbeda.',
            502
          );
        }

        const updatedSteps = Array.isArray(interaction.steps)
          ? [...stepsToSend, ...interaction.steps].slice(-60)
          : stepsToSend;

        sessionStore.set(cacheKey, {
          ownerUid: params.uid,
          roleId: params.roleId,
          steps: updatedSteps,
          updatedAt: Date.now()
        });
        pruneSessions();

        return {
          reply,
          model: preset.model,
          thinkingLevel: preset.thinkingLevel,
          latencyMs,
          tokens: 0
        };
      } catch (error) {
        if (error instanceof GeminiChatError) throw error;
        const parsed = parseGeminiError(error);
        lastParsedError = parsed;

        if (parsed.apiKeyInvalid) {
          markKeyRejected(apiKey);
          break;
        }

        // If cached thought/step state caused a 400, drop cache and retry once with clean text history
        if (parsed.status === 400 && i === 0 && attemptStepsList.length > 1) {
          sessionStore.delete(cacheKey);
          continue;
        }

        break;
      }
    }
  }

  if (lastParsedError.apiKeyInvalid || lastParsedError.status === 403) {
    throw new GeminiChatError(
      'Koneksi asisten AI ditolak saat ini. Periksa konfigurasi di halaman Admin atau coba lagi sebentar.',
      lastParsedError.status === 403 ? 403 : 400
    );
  }
  if (lastParsedError.status === 429) {
    throw new GeminiChatError(
      'Batas pemakaian asisten AI sedang penuh. Tunggu sebentar lalu coba lagi.',
      429
    );
  }
  if (lastParsedError.status === 400) {
    throw new GeminiChatError(
      'Permintaan chat tidak dapat diproses saat ini. Coba mulai percakapan baru atau ubah pesanmu.',
      400
    );
  }
  if (lastParsedError.status === 404) {
    throw new GeminiChatError(
      'Layanan asisten AI tidak tersedia saat ini. Coba lagi sebentar.',
      502
    );
  }
  throw new GeminiChatError(
    'Asisten AI sedang sibuk atau tidak merespons. Coba lagi sebentar.',
    503
  );
}

export function resolveFastThinkingLevel(model: string): 'minimal' | 'low' {
  const lower = model.trim().toLowerCase();
  if (/3\.5-flash-lite|helium/i.test(lower)) {
    return 'minimal';
  }
  return 'low';
}

export interface NativeGeminiJsonResult {
  ok: boolean;
  statusCode: number;
  content: string;
  tokens: number;
  latencyMs: number;
  timedOut: boolean;
  errorReason?: 'api_key_invalid' | 'quota' | 'model_not_found' | 'bad_request' | 'server_error';
}

function classifyNativeGeminiError(parsed: ParsedGeminiError): NativeGeminiJsonResult['errorReason'] {
  if (parsed.apiKeyInvalid || parsed.status === 401 || parsed.status === 403) {
    return 'api_key_invalid';
  }
  if (parsed.status === 429) return 'quota';
  if (parsed.status === 404) return 'model_not_found';
  if (parsed.status >= 400 && parsed.status < 500) return 'bad_request';
  return 'server_error';
}

export async function generateGeminiNativeJson(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  schema?: Record<string, unknown>;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<NativeGeminiJsonResult> {
  const timeoutMs = params.timeoutMs ?? 28_000;
  const startedAt = Date.now();
  const model = params.model.trim();
  const thinkingLevel = resolveFastThinkingLevel(model);

  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });

  const generationConfig: {
    thinking_level: 'minimal' | 'low';
    max_output_tokens?: number;
  } = {
    thinking_level: thinkingLevel
  };
  if (typeof params.maxOutputTokens === 'number' && params.maxOutputTokens > 0) {
    generationConfig.max_output_tokens = params.maxOutputTokens;
  }

  const responseFormat: Record<string, unknown> = {
    type: 'text',
    mime_type: 'application/json'
  };
  if (params.schema) {
    responseFormat.schema = params.schema;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Native Gemini request timed out');
      err.name = 'AbortError';
      reject(err);
    }, timeoutMs);
  });

  try {
    const requestPromise = ai.interactions.create({
      model,
      input: params.userPrompt,
      system_instruction: params.systemInstruction,
      response_format: responseFormat as Parameters<typeof ai.interactions.create>[0]['response_format'],
      generation_config: generationConfig,
      store: false
    });
    // Prevent unhandled rejection if the underlying SDK call rejects after timeoutPromise settles
    requestPromise.catch(() => undefined);

    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    const latencyMs = Date.now() - startedAt;
    const content = (interaction.output_text ?? '').trim();

    if (!content) {
      return {
        ok: false,
        statusCode: 502,
        content: '',
        tokens: 0,
        latencyMs,
        timedOut: false,
        errorReason: 'server_error'
      };
    }

    const usageRec = (interaction as unknown as { usage?: { total_tokens?: number } }).usage;
    const tokens = typeof usageRec?.total_tokens === 'number' ? usageRec.total_tokens : 0;

    return {
      ok: true,
      statusCode: 200,
      content,
      tokens,
      latencyMs,
      timedOut: false
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = error instanceof Error && error.name === 'AbortError';
    if (isAbort) {
      return {
        ok: false,
        statusCode: 504,
        content: '',
        tokens: 0,
        latencyMs,
        timedOut: true,
        errorReason: 'server_error'
      };
    }
    const parsed = parseGeminiError(error);
    return {
      ok: false,
      statusCode: parsed.status,
      content: '',
      tokens: 0,
      latencyMs,
      timedOut: false,
      errorReason: classifyNativeGeminiError(parsed)
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

