import { resolveProviderUrlWithDns, type DnsLookupFn } from '../middleware/validate.js';

export class UnsafeProviderUrlError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeProviderUrlError';
  }
}

const SENSITIVE_HEADERS = [
  'authorization',
  'proxy-authorization',
  'x-goog-api-key',
  'x-api-key',
  'api-key',
  'cookie'
];

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export interface SafeProviderFetchOptions {
  maxRedirects?: number;
  lookup?: DnsLookupFn;
  allowLocal?: boolean;
  fetchImpl?: typeof fetch;
}

function stripSensitiveHeaders(headers: Headers): void {
  for (const name of SENSITIVE_HEADERS) {
    headers.delete(name);
  }
}

export async function safeProviderFetch(
  rawUrl: string,
  init: RequestInit = {},
  options: SafeProviderFetchOptions = {}
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const maxRedirects = Math.max(0, options.maxRedirects ?? 5);
  let currentUrl = rawUrl;
  let currentMethod = (init.method ?? 'GET').toUpperCase();
  let currentBody = init.body;
  let headers = new Headers(init.headers);
  let redirects = 0;

  while (true) {
    const checked = await resolveProviderUrlWithDns(currentUrl, {
      lookup: options.lookup,
      allowLocal: options.allowLocal
    });
    if (!checked.ok) {
      throw new UnsafeProviderUrlError(checked.error);
    }

    const response = await fetchImpl(checked.url, {
      ...init,
      method: currentMethod,
      headers,
      body: currentBody,
      redirect: 'manual'
    });

    if (!REDIRECT_STATUSES.has(response.status)) {
      return response;
    }

    const location = response.headers.get('location');
    if (!location) {
      throw new UnsafeProviderUrlError(
        'Endpoint provider mengembalikan redirect tanpa tujuan yang valid.'
      );
    }
    if (redirects >= maxRedirects) {
      throw new UnsafeProviderUrlError('Terlalu banyak redirect dari endpoint provider.');
    }

    const nextUrl = new URL(location, checked.url).toString();
    const nextOrigin = new URL(nextUrl).origin.toLowerCase();
    const currentOrigin = new URL(checked.url).origin.toLowerCase();
    if (nextOrigin !== currentOrigin) {
      // Never forward credentials to a different origin on redirect.
      stripSensitiveHeaders(headers);
    }

    if (
      response.status === 303 ||
      ((response.status === 301 || response.status === 302) && currentMethod === 'POST')
    ) {
      currentMethod = 'GET';
      currentBody = undefined;
      headers.delete('content-type');
      headers.delete('content-length');
    }

    currentUrl = nextUrl;
    redirects += 1;
  }
}
