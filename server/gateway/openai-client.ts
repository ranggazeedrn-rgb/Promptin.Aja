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
}

interface OpenAICompatibleResponseJson {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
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

function extractMessageContent(data: OpenAICompatibleResponseJson): string {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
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
      return {
        ok: false,
        statusCode: response.status,
        content: '',
        tokens: 0,
        latencyMs,
        timedOut: false,
        errorReason: classifyUpstreamError(response.status, rawText)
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
        timedOut: false
      };
    }

    const content = extractMessageContent(parsed);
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
        timedOut: false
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
      timedOut: isAbort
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
