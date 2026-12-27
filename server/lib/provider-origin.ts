import type { ProviderRecord } from '../types.js';

export function getUrlOrigin(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (!parsed.origin || parsed.origin === 'null') return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isSameProviderOrigin(a: string, b: string): boolean {
  const originA = getUrlOrigin(a);
  const originB = getUrlOrigin(b);
  return Boolean(originA && originB && originA === originB);
}

export function validateProviderBaseUrlPatch(input: {
  currentBaseUrl: string;
  nextBaseUrl: string;
  hasNewApiKey: boolean;
}): string | null {
  if (input.nextBaseUrl === input.currentBaseUrl) return null;
  if (!isSameProviderOrigin(input.currentBaseUrl, input.nextBaseUrl) && !input.hasNewApiKey) {
    return 'Origin Base URL provider berubah. Sertakan API key baru untuk mengikat key ke origin yang baru.';
  }
  return null;
}

export type ProviderModelsTargetResolution =
  | {
      ok: true;
      provider: ProviderRecord | null;
      targetBaseUrl: string;
      useStoredApiKey: boolean;
    }
  | { ok: false; status: number; error: string };

export function resolveProviderModelsTarget(input: {
  providerId: string;
  requestBaseUrl: string;
  requestApiKey: string;
  providers: ProviderRecord[];
}): ProviderModelsTargetResolution {
  if (!input.providerId) {
    return {
      ok: true,
      provider: null,
      targetBaseUrl: input.requestBaseUrl,
      useStoredApiKey: false
    };
  }

  const existing = input.providers.find((provider) => provider.id === input.providerId);
  if (!existing) {
    return { ok: false, status: 404, error: 'Provider tidak ditemukan.' };
  }

  if (!isSameProviderOrigin(input.requestBaseUrl, existing.baseUrl)) {
    return {
      ok: false,
      status: 400,
      error:
        'Base URL origin harus sama dengan Base URL provider tersimpan. Key tersimpan tidak boleh dikirim ke origin lain.'
    };
  }

  if (input.requestApiKey) {
    return {
      ok: true,
      provider: existing,
      targetBaseUrl: input.requestBaseUrl,
      useStoredApiKey: false
    };
  }

  return {
    ok: true,
    provider: existing,
    targetBaseUrl: existing.baseUrl,
    useStoredApiKey: true
  };
}
