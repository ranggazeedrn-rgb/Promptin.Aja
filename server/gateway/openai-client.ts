import { validateProviderBaseUrl } from '../middleware/validate.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenAICompatibleRequest {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  timeoutMs: number;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  allowReasoningFallback?: boolean;
}

export type GatewayErrorReason =
  | 'api_key_invalid'
  | 'quota'
  | 'model_not_found'
  | 'bad_request'
  | 'server_error';

export interface OpenAICompatibleResult {
  ok: boolean;
  statusCode: number;
  content: string;
  tokens: number;
  latencyMs: number;
  timedOut: boolean;
  errorReason?: GatewayErrorReason;
  errorMessage?: string;
}

export interface OpenAICompatibleModelsResult {
  ok: boolean;
  statusCode: number;
  models: string[];
  error?: string;
}

export interface OpenAICompatibleResponseJson {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
      reasoning_content?: string | Array<{ type?: string; text?: string }> | null;
      reasoning?: string | null;
    };
  }>;
  usage?: {
    total_tokens?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
  };
}

function resolveCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) {
    return clean;
  }
  return `${clean}/chat/completions`;
}

export function resolveModelsUrl(baseUrl: string): string {
  let clean = baseUrl.trim().replace(/\/+$/, '');
  clean = clean.replace(/\/chat\/completions$/i, '').replace(/\/+$/, '');
  if (/\/models$/i.test(clean)) {
    return clean;
  }
  return `${clean}/models`;
}

export function normalizeModelList(rawData: unknown): string[] {
  if (!Array.isArray(rawData)) return [];
  const unique = new Set<string>();
  for (const item of rawData) {
    if (!item || typeof item !== 'object') continue;
    const rawId = (item as { id?: unknown }).id;
    if (typeof rawId !== 'string') continue;
    let cleaned = rawId.trim();
    if (!cleaned) continue;
    if (cleaned.startsWith('models/') && cleaned.length > 'models/'.length) {
      cleaned = cleaned.slice('models/'.length);
    }
    if (cleaned.length < 1 || cleaned.length > 120) continue;
    if (!/^[a-zA-Z0-9._:/-]+$/.test(cleaned)) continue;
    unique.add(cleaned);
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b, 'en'));
}

function formatModelFetchError(statusCode: number): string {
  if (statusCode === 401 || statusCode === 403) {
    return `API key ditolak oleh endpoint provider (HTTP ${statusCode}). Periksa API key dan izin akses.`;
  }
  if (statusCode === 404) {
    return 'Endpoint /models tidak ditemukan pada Base URL ini (HTTP 404). Periksa kembali Base URL.';
  }
  if (statusCode === 429) {
    return 'Batas permintaan endpoint /models tercapai (HTTP 429). Coba lagi sebentar.';
  }
  if (statusCode >= 500) {
    return `Server provider sedang bermasalah saat mengambil daftar model (HTTP ${statusCode}).`;
  }
  return `Gagal mengambil daftar model dari provider (HTTP ${statusCode}).`;
}

function classifyUpstreamError(statusCode: number, rawText: string): GatewayErrorReason {
  if (
    /API_KEY_INVALID|invalid_api_key|API key not valid|Please pass a valid API key|invalid API key|API key expired|PERMISSION_DENIED|UNAUTHENTICATED/i.test(
      rawText
    )
  ) {
    return 'api_key_invalid';
  }
  if (statusCode === 401 || statusCode === 403) {
    return 'api_key_invalid';
  }
  if (statusCode === 429 || /RESOURCE_EXHAUSTED|rate limit/i.test(rawText)) {
    return 'quota';
  }
  if (statusCode === 404 || /NOT_FOUND|no longer available/i.test(rawText)) {
    return 'model_not_found';
  }
  if (statusCode >= 400 && statusCode < 500) {
    return 'bad_request';
  }
  return 'server_error';
}

function flattenTextParts(
  raw: string | Array<{ type?: string; text?: string }> | null | undefined
): string {
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    return raw
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function extractMessageContent(data: OpenAICompatibleResponseJson): string {
  return flattenTextParts(data.choices?.[0]?.message?.content);
}

export function extractPingConnectionContent(data: OpenAICompatibleResponseJson): string {
  const content = extractMessageContent(data).trim();
  if (content) return content;

  const choice = data.choices?.[0];
  const reasoningContent = flattenTextParts(choice?.message?.reasoning_content).trim();
  if (reasoningContent) return reasoningContent;

  const reasoning = typeof choice?.message?.reasoning === 'string' ? choice.message.reasoning.trim() : '';
  if (reasoning) return reasoning;

  if (typeof choice?.finish_reason === 'string' && choice.finish_reason.trim()) {
    return 'OK';
  }

  const usage = data.usage;
  if (
    usage &&
    ((typeof usage.total_tokens === 'number' && usage.total_tokens > 0) ||
      (typeof usage.completion_tokens === 'number' && usage.completion_tokens > 0) ||
      (typeof usage.prompt_tokens === 'number' && usage.prompt_tokens > 0))
  ) {
    return 'OK';
  }

  return '';
}

async function executeOnce(
  url: string,
  params: OpenAICompatibleRequest,
  useResponseFormat: boolean
): Promise<OpenAICompatibleResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const startedAt = Date.now();

  try {
    const body: Record<string, unknown> = {
      model: params.model,
      messages: params.messages,
      temperature: params.temperature ?? 0.4
    };
    if (typeof params.maxTokens === 'number') {
      body.max_tokens = params.maxTokens;
    }
    if (useResponseFormat) {
      body.response_format = { type: 'json_object' };
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    const latencyMs = Date.now() - startedAt;
    const rawText = await response.text();

    if (!response.ok) {
      let errSnippet = `HTTP ${response.status}`;
      try {
        const parsedErr = JSON.parse(rawText) as { error?: { message?: unknown }; message?: unknown };
        const msg =
          typeof parsedErr?.error?.message === 'string'
            ? parsedErr.error.message
            : typeof parsedErr?.message === 'string'
              ? parsedErr.message
              : rawText;
        if (typeof msg === 'string' && msg.trim()) {
          errSnippet = msg.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]').trim().slice(0, 320);
        }
      } catch {
        if (rawText.trim()) {
          errSnippet = rawText.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]').trim().slice(0, 320);
        }
      }
      return {
        ok: false,
        statusCode: response.status,
        content: '',
        tokens: 0,
        latencyMs,
        timedOut: false,
        errorReason: classifyUpstreamError(response.status, rawText),
        errorMessage: errSnippet
      };
    }

    let parsed: OpenAICompatibleResponseJson;
    try {
      parsed = JSON.parse(rawText) as OpenAICompatibleResponseJson;
    } catch {
      return {
        ok: false,
        statusCode: 502,
        content: '',
        tokens: 0,
        latencyMs,
        timedOut: false,
        errorMessage: 'Respons provider bukan JSON yang valid.'
      };
    }

    const content = params.allowReasoningFallback
      ? extractPingConnectionContent(parsed)
      : extractMessageContent(parsed);
    const totalTokens =
      typeof parsed.usage?.total_tokens === 'number'
        ? parsed.usage.total_tokens
        : (parsed.usage?.prompt_tokens ?? 0) + (parsed.usage?.completion_tokens ?? 0);

    if (!content) {
      return {
        ok: false,
        statusCode: 502,
        content: '',
        tokens: totalTokens,
        latencyMs,
        timedOut: false,
        errorMessage: 'Respons provider kosong (choices[0].message.content tidak ada).'
      };
    }

    return {
      ok: true,
      statusCode: response.status,
      content,
      tokens: totalTokens,
      latencyMs,
      timedOut: false
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = error instanceof Error && error.name === 'AbortError';
    return {
      ok: false,
      statusCode: isAbort ? 504 : 503,
      content: '',
      tokens: 0,
      latencyMs,
      timedOut: isAbort,
      errorMessage: isAbort
        ? `Timeout setelah ${latencyMs} ms.`
        : error instanceof Error
          ? error.message.slice(0, 320)
          : 'Gagal menghubungi endpoint provider.'
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callOpenAICompatible(
  params: OpenAICompatibleRequest
): Promise<OpenAICompatibleResult> {
  const url = resolveCompletionsUrl(params.baseUrl);
  const first = await executeOnce(url, params, Boolean(params.jsonMode));
  if (!first.ok && params.jsonMode && first.statusCode === 400) {
    return executeOnce(url, params, false);
  }
  return first;
}

export async function fetchOpenAICompatibleModels(params: {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
}): Promise<OpenAICompatibleModelsResult> {
  const timeoutMs = params.timeoutMs ?? 15_000;
  let targetUrl = resolveModelsUrl(params.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${params.apiKey}`
      },
      redirect: 'manual',
      signal: controller.signal
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return {
          ok: false,
          statusCode: 502,
          models: [],
          error: 'Endpoint provider mengembalikan redirect tanpa tujuan yang valid.'
        };
      }
      const nextRaw = new URL(location, targetUrl).toString();
      const validatedRedirect = validateProviderBaseUrl(nextRaw);
      if (!validatedRedirect) {
        return {
          ok: false,
          statusCode: 400,
          models: [],
          error: 'Redirect ke alamat URL yang tidak diizinkan ditolak demi keamanan.'
        };
      }
      targetUrl = validatedRedirect;
      response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${params.apiKey}`
        },
        redirect: 'error',
        signal: controller.signal
      });
    }

    const rawText = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        models: [],
        error: formatModelFetchError(response.status)
      };
    }

    let parsed: { data?: unknown } | null = null;
    try {
      parsed = JSON.parse(rawText) as { data?: unknown };
    } catch {
      return {
        ok: false,
        statusCode: 502,
        models: [],
        error: 'Respons /models dari provider bukan JSON yang valid.'
      };
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.data)) {
      return {
        ok: false,
        statusCode: 502,
        models: [],
        error: 'Format respons /models tidak sesuai standar OpenAI-compatible (field data tidak ditemukan).'
      };
    }

    return {
      ok: true,
      statusCode: response.status,
      models: normalizeModelList(parsed.data)
    };
  } catch (error) {
    const isAbort = error instanceof Error && error.name === 'AbortError';
    return {
      ok: false,
      statusCode: isAbort ? 504 : 502,
      models: [],
      error: isAbort
        ? 'Waktu tunggu habis (15 detik) saat mengambil daftar model dari provider.'
        : 'Gagal menghubungi endpoint /models provider. Periksa Base URL dan koneksi jaringan.'
    };
  } finally {
    clearTimeout(timer);
  }
}
