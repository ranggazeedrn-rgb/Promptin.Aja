import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { createApiApp } from '../server/app.js';
import { config } from '../server/config.js';
import {
  BRIDGE_LAST_USED_THROTTLE_MS,
  shouldUpdateBridgeLastUsedAt
} from '../server/lib/bridge-store.js';
import { setAdminFirestoreForTest } from '../server/lib/firebase-auth.js';
import {
  resolveProviderModelsTarget,
  validateProviderBaseUrlPatch
} from '../server/lib/provider-origin.js';
import {
  getGlobalDailyAiCountForTest,
  resetRateLimitStoreForTest
} from '../server/lib/rate-limit-store.js';
import { safeProviderFetch, UnsafeProviderUrlError } from '../server/lib/safe-fetch.js';
import {
  getSystemConfig,
  resetStoreForTest,
  todayKey
} from '../server/lib/store.js';
import { setBearerTokenVerifierForTest } from '../server/middleware/auth.js';
import {
  isPrivateOrLoopbackHost,
  isPrivateOrReservedIp,
  resolveProviderUrlWithDns,
  validateProviderBaseUrl
} from '../server/middleware/validate.js';
import type { AuthUser, ProviderRecord } from '../server/types.js';

const TEST_UID = 'security-test-user';
const TEST_TOKEN = 'valid-user-token';
const TEST_ADMIN_TOKEN = 'valid-admin-token';
const TEST_USER: AuthUser = {
  uid: TEST_UID,
  email: 'security@example.com',
  emailVerified: true,
  isAnonymous: false,
  isAdmin: false,
  provider: 'password'
};
const TEST_ADMIN: AuthUser = {
  uid: 'security-test-admin',
  email: 'admin@example.com',
  emailVerified: true,
  isAnonymous: false,
  isAdmin: true,
  provider: 'password'
};

async function defaultTestBearerVerifier(token: string): Promise<AuthUser> {
  if (token === TEST_TOKEN) return TEST_USER;
  if (token === TEST_ADMIN_TOKEN) return TEST_ADMIN;
  const error = Object.assign(new Error('Invalid Firebase ID token'), {
    code: 'auth/argument-error'
  });
  throw error;
}

const tempDir = '/tmp/opencode';
const tempStorePath = path.join(tempDir, `promptin-security-test-${process.pid}.json`);
fs.mkdirSync(tempDir, { recursive: true });

const originalStoreFilePath = config.storeFilePath;
const originalGeminiApiKey = config.geminiApiKey;
Object.assign(config, {
  storeFilePath: tempStorePath,
  isProduction: false,
  isVercel: false,
  geminiApiKey: ''
});

let server: ReturnType<ReturnType<typeof createApiApp>['listen']>;
let baseUrl = '';

function writeStoreFile(data: Record<string, unknown>): void {
  resetStoreForTest();
  fs.writeFileSync(tempStorePath, JSON.stringify(data, null, 2));
}

function resetTestState(storeData: Record<string, unknown> = {}): void {
  writeStoreFile(storeData);
  resetRateLimitStoreForTest();
  setAdminFirestoreForTest(null);
}

async function apiRequest(
  pathname: string,
  options: { method?: string; token?: string | null; body?: unknown } = {}
): Promise<{ status: number; body: any; headers: Headers }> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${baseUrl}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body, headers: response.headers };
}

const LATE_AI_ENDPOINTS: Array<{
  path: string;
  invalidBody: Record<string, unknown>;
  validBody?: Record<string, unknown>;
}> = [
  {
    path: '/api/prd/regenerate-section',
    invalidBody: {}
  },
  {
    path: '/api/prd/tasks',
    invalidBody: {}
  },
  {
    path: '/api/clarify',
    invalidBody: { idea: 'terlalu pendek', projectType: 'web-crud' },
    validBody: {
      idea: 'Aplikasi kasir warung pintar dengan pencatatan stok dan laporan harian',
      projectType: 'web-crud'
    }
  },
  {
    path: '/api/export/agents',
    invalidBody: {}
  },
  {
    path: '/api/export/design',
    invalidBody: {}
  }
];

before(async () => {
  setBearerTokenVerifierForTest(defaultTestBearerVerifier);
  const app = createApiApp();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  setBearerTokenVerifierForTest(null);
  setAdminFirestoreForTest(null);
  resetStoreForTest();
  Object.assign(config, {
    storeFilePath: originalStoreFilePath,
    geminiApiKey: originalGeminiApiKey
  });
  fs.rmSync(tempStorePath, { force: true });
});

test('PATCH provider origin change is rejected without a new API key and models lookup rejects cross-origin requests', async () => {
  const currentBaseUrl = 'https://api.openai.com/v1';

  const blocked = validateProviderBaseUrlPatch({
    currentBaseUrl,
    nextBaseUrl: 'https://attacker.example/v1',
    hasNewApiKey: false
  });
  assert.ok(blocked && /API key baru/i.test(blocked));

  assert.equal(
    validateProviderBaseUrlPatch({
      currentBaseUrl,
      nextBaseUrl: 'https://attacker.example/v1',
      hasNewApiKey: true
    }),
    null
  );
  assert.equal(
    validateProviderBaseUrlPatch({
      currentBaseUrl,
      nextBaseUrl: 'https://api.openai.com/v2',
      hasNewApiKey: false
    }),
    null
  );

  const provider: ProviderRecord = {
    id: 'prov-1',
    name: 'OpenAI',
    baseUrl: currentBaseUrl,
    apiKeyEncrypted: 'enc',
    keyMask: '...1234',
    model: 'gpt-4o-mini',
    priority: 1,
    isActive: true,
    dailyLimit: 100,
    usedToday: 0,
    usageDate: todayKey(),
    cooldownUntil: 0,
    createdAt: '2026-12-27T00:00:00.000Z',
    updatedAt: '2026-12-27T00:00:00.000Z'
  };

  const crossOrigin = resolveProviderModelsTarget({
    providerId: provider.id,
    requestBaseUrl: 'https://attacker.example/v1',
    requestApiKey: '',
    providers: [provider]
  });
  assert.equal(crossOrigin.ok, false);
  if (!crossOrigin.ok) {
    assert.equal(crossOrigin.status, 400);
    assert.match(crossOrigin.error, /origin/i);
  }

  const sameOriginStoredKey = resolveProviderModelsTarget({
    providerId: provider.id,
    requestBaseUrl: 'https://api.openai.com/different-path',
    requestApiKey: '',
    providers: [provider]
  });
  assert.equal(sameOriginStoredKey.ok, true);
  if (sameOriginStoredKey.ok) {
    assert.equal(sameOriginStoredKey.useStoredApiKey, true);
    assert.equal(sameOriginStoredKey.targetBaseUrl, provider.baseUrl);
  }

  const sameOriginRequestKey = resolveProviderModelsTarget({
    providerId: provider.id,
    requestBaseUrl: 'https://api.openai.com/v2',
    requestApiKey: 'sk-request-key',
    providers: [provider]
  });
  assert.equal(sameOriginRequestKey.ok, true);
  if (sameOriginRequestKey.ok) {
    assert.equal(sameOriginRequestKey.useStoredApiKey, false);
    assert.equal(sameOriginRequestKey.targetBaseUrl, 'https://api.openai.com/v2');
  }

  resetTestState({ providers: [provider] });
  const patchWithoutKey = await apiRequest(`/api/admin/providers/${provider.id}`, {
    method: 'PATCH',
    token: TEST_ADMIN_TOKEN,
    body: { baseUrl: 'https://attacker.example/v1' }
  });
  assert.equal(patchWithoutKey.status, 400);
  assert.match(String(patchWithoutKey.body?.error || ''), /API key baru/i);

  const crossOriginModels = await apiRequest('/api/admin/providers/models', {
    method: 'POST',
    token: TEST_ADMIN_TOKEN,
    body: { providerId: provider.id, baseUrl: 'https://attacker.example/v1' }
  });
  assert.equal(crossOriginModels.status, 400);
  assert.match(String(crossOriginModels.body?.error || ''), /origin/i);
});

test('provider URL validation rejects loopback, private, metadata, reserved, and multicast IPs plus DNS rebinding targets', async () => {
  const blockedIps = [
    '127.0.0.1',
    '10.0.0.5',
    '172.16.0.1',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '239.255.255.250',
    '255.255.255.255',
    '::1',
    '::',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254'
  ];
  for (const ip of blockedIps) {
    assert.equal(isPrivateOrReservedIp(ip), true, `expected blocked IP: ${ip}`);
  }
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);

  assert.equal(isPrivateOrLoopbackHost('localhost'), true);
  assert.equal(isPrivateOrLoopbackHost('metadata.google.internal'), true);
  assert.equal(validateProviderBaseUrl('https://169.254.169.254/latest/meta-data'), null);
  assert.equal(validateProviderBaseUrl('https://127.0.0.1/v1'), null);

  const dnsToLoopback = await resolveProviderUrlWithDns('https://public-looking.example/v1', {
    allowLocal: false,
    lookup: async () => [{ address: '127.0.0.1', family: 4 }]
  });
  assert.equal(dnsToLoopback.ok, false);

  const dnsToMetadata = await resolveProviderUrlWithDns('https://metadata.example/v1', {
    allowLocal: false,
    lookup: async () => [{ address: '169.254.169.254', family: 4 }]
  });
  assert.equal(dnsToMetadata.ok, false);

  const dnsToMulticast = await resolveProviderUrlWithDns('https://multicast.example/v1', {
    allowLocal: false,
    lookup: async () => [{ address: '224.0.0.1', family: 4 }]
  });
  assert.equal(dnsToMulticast.ok, false);

  const dnsToPublic = await resolveProviderUrlWithDns('https://api.openai.com/v1', {
    allowLocal: false,
    lookup: async () => [{ address: '93.184.216.34', family: 4 }]
  });
  assert.equal(dnsToPublic.ok, true);
});

test('safeProviderFetch strips Authorization and API key headers on cross-origin redirects and blocks redirects to private DNS', async () => {
  const seen: Array<{ url: string; authorization: string | null; apiKey: string | null }> = [];
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    seen.push({
      url,
      authorization: headers.get('authorization'),
      apiKey: headers.get('x-goog-api-key')
    });
    if (url.startsWith('https://provider-a.example/')) {
      return new Response(null, {
        status: 302,
        headers: { location: 'https://provider-b.example/v1/models' }
      });
    }
    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  }) as typeof fetch;

  const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
  const response = await safeProviderFetch(
    'https://provider-a.example/v1/models',
    {
      headers: {
        Authorization: 'Bearer super-secret-key',
        'x-goog-api-key': 'gemini-secret-key'
      }
    },
    { fetchImpl: fakeFetch, lookup: publicLookup }
  );

  assert.equal(response.status, 200);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].authorization, 'Bearer super-secret-key');
  assert.equal(seen[0].apiKey, 'gemini-secret-key');
  assert.equal(seen[1].authorization, null);
  assert.equal(seen[1].apiKey, null);

  let privateRedirectFetchCalls = 0;
  const privateRedirectFetch = (async () => {
    privateRedirectFetchCalls += 1;
    return new Response(null, {
      status: 302,
      headers: { location: 'https://rebind.example/v1' }
    });
  }) as typeof fetch;

  await assert.rejects(
    () =>
      safeProviderFetch(
        'https://provider-a.example/start',
        { headers: { Authorization: 'Bearer super-secret-key' } },
        {
          fetchImpl: privateRedirectFetch,
          lookup: async (hostname) =>
            hostname === 'rebind.example'
              ? [{ address: '169.254.169.254', family: 4 }]
              : [{ address: '93.184.216.34', family: 4 }]
        }
      ),
    (error: unknown) => error instanceof UnsafeProviderUrlError
  );
  assert.equal(privateRedirectFetchCalls, 1);
});

test('maintenanceMode blocks all five previously bypassing AI endpoints with 503 and does not touch global quota', async () => {
  resetTestState({
    systemConfig: {
      maintenanceMode: true,
      maintenanceMessage: 'Maintenance keamanan aktif'
    }
  });

  for (const endpoint of LATE_AI_ENDPOINTS) {
    const response = await apiRequest(endpoint.path, {
      method: 'POST',
      token: TEST_TOKEN,
      body: endpoint.invalidBody
    });
    assert.equal(response.status, 503, `${endpoint.path} should be blocked by maintenanceMode`);
    assert.match(String(response.body?.error || ''), /Maintenance keamanan aktif/i);
  }

  assert.equal(getGlobalDailyAiCountForTest(todayKey()), 0);
});

test('daily quota gate blocks all five previously bypassing AI endpoints with 429', async () => {
  const today = todayKey();
  resetTestState({
    quotasByUid: {
      [TEST_UID]: { date: today, count: 999 }
    }
  });

  for (const endpoint of LATE_AI_ENDPOINTS) {
    const response = await apiRequest(endpoint.path, {
      method: 'POST',
      token: TEST_TOKEN,
      body: endpoint.invalidBody
    });
    assert.equal(response.status, 429, `${endpoint.path} should be blocked by daily quota`);
    assert.ok(response.body?.quota, `${endpoint.path} should include quota status`);
  }

  assert.equal(getGlobalDailyAiCountForTest(today), 0);
});

test('invalid 400 requests on all five AI endpoints do not increment the global daily AI counter', async () => {
  resetTestState({});
  const today = todayKey();

  for (const endpoint of LATE_AI_ENDPOINTS) {
    const response = await apiRequest(endpoint.path, {
      method: 'POST',
      token: TEST_TOKEN,
      body: endpoint.invalidBody
    });
    assert.equal(response.status, 400, `${endpoint.path} should reject invalid input with 400`);
    assert.equal(
      getGlobalDailyAiCountForTest(today),
      0,
      `${endpoint.path} must not burn global AI quota on 400`
    );
  }

  // A valid request that passes all validation reaches reserveAiUsage before hitting the empty gateway.
  const validEndpoint = LATE_AI_ENDPOINTS.find((endpoint) => endpoint.path === '/api/clarify');
  assert.ok(validEndpoint?.validBody);
  const validResponse = await apiRequest(validEndpoint.path, {
    method: 'POST',
    token: TEST_TOKEN,
    body: validEndpoint.validBody
  });
  assert.equal(validResponse.status, 503);
  assert.equal(getGlobalDailyAiCountForTest(today), 1);
});

test('bridge routes enforce a per-token+IP limiter, stricter MCP write limit, and throttled lastUsedAt updates', async () => {
  resetTestState({});
  const token = `pa_live_${'a'.repeat(32)}`;

  for (let i = 0; i < 60; i += 1) {
    const response = await apiRequest('/api/bridge/tokens', { token });
    assert.equal(response.status, 401, `bridge request ${i + 1} should reach auth`);
  }
  const limited = await apiRequest('/api/bridge/tokens', { token });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);

  resetRateLimitStoreForTest();
  const writeBody = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'delete_canvas_frame', arguments: { prdId: 'prd-x', frameId: 'frame-x' } }
  };
  for (let i = 0; i < 15; i += 1) {
    const response = await apiRequest('/api/bridge/mcp', {
      method: 'POST',
      token,
      body: writeBody
    });
    assert.equal(response.status, 401, `write request ${i + 1} should reach auth`);
  }
  const writeLimited = await apiRequest('/api/bridge/mcp', {
    method: 'POST',
    token,
    body: writeBody
  });
  assert.equal(writeLimited.status, 429);
  assert.match(String(writeLimited.body?.error || ''), /tool tulis/i);

  const now = Date.parse('2026-12-27T10:00:00.000Z');
  assert.equal(shouldUpdateBridgeLastUsedAt(null, now), true);
  assert.equal(
    shouldUpdateBridgeLastUsedAt(new Date(now - 60_000).toISOString(), now),
    false
  );
  assert.equal(
    shouldUpdateBridgeLastUsedAt(
      new Date(now - BRIDGE_LAST_USED_THROTTLE_MS).toISOString(),
      now
    ),
    true
  );
});

test('production storage fails closed with 503 instead of falling back to /tmp or local files', async () => {
  resetTestState({});
  Object.assign(config, { isProduction: true });
  try {
    await assert.rejects(
      () => getSystemConfig({ forceRefresh: true }),
      (error: unknown) =>
        Boolean(
          error &&
            typeof error === 'object' &&
            'statusCode' in error &&
            (error as { statusCode?: number }).statusCode === 503
        )
    );
  } finally {
    Object.assign(config, { isProduction: false });
  }
});

test('auth backend failures return 503 while invalid tokens still return 401', async () => {
  resetTestState({});
  try {
    const invalidToken = await apiRequest('/api/quota', {
      token: 'definitely-invalid-token'
    });
    assert.equal(invalidToken.status, 401);

    setBearerTokenVerifierForTest(async () => {
      throw new Error('Firebase Admin SDK unavailable');
    });
    const backendError = await apiRequest('/api/quota', { token: TEST_TOKEN });
    assert.equal(backendError.status, 503);
  } finally {
    setBearerTokenVerifierForTest(defaultTestBearerVerifier);
  }
});
