import assert from 'node:assert/strict';
import test from 'node:test';
import { parseServiceAccountKey } from '../server/config.js';
import { clampDailyLimit, sanitizeStore } from '../server/lib/store.js';

test('parseServiceAccountKey parses raw JSON and normalizes escaped newlines', () => {
  const raw = JSON.stringify({
    project_id: 'promptin-aja',
    client_email: 'firebase-adminsdk@promptin-aja.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n'
  });

  const parsed = parseServiceAccountKey(raw);
  assert.ok(parsed);
  assert.equal(parsed.projectId, 'promptin-aja');
  assert.equal(parsed.clientEmail, 'firebase-adminsdk@promptin-aja.iam.gserviceaccount.com');
  assert.equal(parsed.privateKey, '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----');
});

test('parseServiceAccountKey parses base64-encoded service account JSON', () => {
  const raw = JSON.stringify({
    project_id: 'promptin-aja',
    client_email: 'admin@promptin-aja.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\nxyz\n-----END PRIVATE KEY-----\n'
  });
  const encoded = Buffer.from(raw, 'utf8').toString('base64');

  const parsed = parseServiceAccountKey(encoded);
  assert.ok(parsed);
  assert.equal(parsed.projectId, 'promptin-aja');
  assert.equal(parsed.clientEmail, 'admin@promptin-aja.iam.gserviceaccount.com');
});

test('parseServiceAccountKey returns null for empty or invalid payloads', () => {
  assert.equal(parseServiceAccountKey(undefined), null);
  assert.equal(parseServiceAccountKey(''), null);
  assert.equal(parseServiceAccountKey('not-json-or-base64'), null);
  assert.equal(parseServiceAccountKey('{"project_id":"promptin-aja"}'), null);
});

test('clampDailyLimit clamps settings cleanly between 1 and 20', () => {
  assert.equal(clampDailyLimit(0, 5), 1);
  assert.equal(clampDailyLimit(25, 5), 20);
  assert.equal(clampDailyLimit(7.6, 5), 8);
  assert.equal(clampDailyLimit('invalid', 5), 5);
});

test('sanitizeStore caps usageLogs at 200 and sorts providers by priority', () => {
  const logs = Array.from({ length: 240 }, (_, i) => ({
    id: `log-${i}`,
    providerId: 'p1',
    providerName: 'Gemini',
    kind: 'generate' as const,
    statusCode: 200,
    tokens: 100,
    latencyMs: 500,
    createdAt: new Date(2026, 0, 1, 0, i).toISOString()
  }));

  const store = sanitizeStore({
    dailyLimit: 99,
    providers: [
      {
        id: 'p2',
        name: 'Second',
        baseUrl: 'https://example.com',
        apiKeyEncrypted: 'enc',
        keyMask: '...1234',
        model: 'm2',
        priority: 2,
        isActive: true,
        dailyLimit: 100,
        usedToday: 0,
        usageDate: '2026-12-17',
        cooldownUntil: 0,
        createdAt: '2026-12-17T00:00:00.000Z',
        updatedAt: '2026-12-17T00:00:00.000Z'
      },
      {
        id: 'p1',
        name: 'First',
        baseUrl: 'https://example.com',
        apiKeyEncrypted: 'enc',
        keyMask: '...5678',
        model: 'm1',
        priority: 1,
        isActive: true,
        dailyLimit: 100,
        usedToday: 0,
        usageDate: '2026-12-17',
        cooldownUntil: 0,
        createdAt: '2026-12-17T00:00:00.000Z',
        updatedAt: '2026-12-17T00:00:00.000Z'
      }
    ],
    usageLogs: logs
  });

  assert.equal(store.dailyLimit, 20);
  assert.equal(store.usageLogs.length, 200);
  assert.equal(store.providers[0].id, 'p1');
  assert.equal(store.providers[1].id, 'p2');
});
