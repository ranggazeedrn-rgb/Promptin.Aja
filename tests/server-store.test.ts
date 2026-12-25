import assert from 'node:assert/strict';
import test from 'node:test';
import { parseServiceAccountKey } from '../server/config.js';
import { parseDesignCanvasHtmlResponse, parseTasksResponse } from '../server/gateway/prompts.js';
import { clampDailyLimit, sanitizeStore } from '../server/lib/store.js';
import {
  parseAndValidateGitHubSkillUrl,
  validateSkillTextBuffer
} from '../server/middleware/validate.js';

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
  assert.deepEqual(store.skills, []);
});

test('parseAndValidateGitHubSkillUrl converts blob URLs to raw and blocks non-GitHub hosts', () => {
  const valid = parseAndValidateGitHubSkillUrl(
    'https://github.com/acme/design-skills/blob/main/skills/frontend_design.md'
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(
      valid.value.rawUrl,
      'https://raw.githubusercontent.com/acme/design-skills/main/skills/frontend_design.md'
    );
    assert.equal(valid.value.suggestedName, 'frontend design');
  }

  const badHost = parseAndValidateGitHubSkillUrl('https://evil.example.com/SKILL.md');
  assert.equal(badHost.ok, false);

  const traversal = parseAndValidateGitHubSkillUrl(
    'https://github.com/acme/repo/blob/main/../secret.md'
  );
  assert.equal(traversal.ok, false);
});

test('validateSkillTextBuffer rejects binary data, HTML documents, and >20KB files', () => {
  const ok = validateSkillTextBuffer(
    Buffer.from('# Anti-Slop Skill\nGunakan grid rapi.', 'utf8'),
    'text/plain; charset=utf-8'
  );
  assert.equal(ok.ok, true);

  const binary = validateSkillTextBuffer(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]),
    'application/octet-stream'
  );
  assert.equal(binary.ok, false);

  const html = validateSkillTextBuffer(
    Buffer.from('<!DOCTYPE html><html><body>404</body></html>'),
    'text/plain'
  );
  assert.equal(html.ok, false);

  const tooBig = validateSkillTextBuffer(Buffer.alloc(21 * 1024, 'a'), 'text/plain');
  assert.equal(tooBig.ok, false);
});

test('parseTasksResponse parses granular subtasks on generated tasks', () => {
  const parsed = parseTasksResponse(
    JSON.stringify({
      tasks: [
        {
          n: 1,
          tag: 'SETUP',
          title: 'Inisialisasi proyek',
          text: 'Buat struktur folder aplikasi sesuai PRD.',
          subtasks: [
            { id: '1a', title: 'Setup Vite & TypeScript' },
            { id: '1b', title: 'Konfigurasi token CSS & font' }
          ]
        },
        { n: 2, tag: 'UI', title: 'Layout utama', text: 'Bangun halaman utama.', subtasks: ['Buat header'] },
        { n: 3, tag: 'API', title: 'Endpoint data', text: 'Buat endpoint API.' },
        { n: 4, tag: 'UJI', title: 'Verifikasi', text: 'Uji semua alur.' }
      ]
    })
  );

  assert.ok(parsed);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].subtasks?.length, 2);
  assert.equal(parsed[0].subtasks?.[0].title, 'Setup Vite & TypeScript');
  assert.equal(parsed[1].subtasks?.[0].title, 'Buat header');
});

test('parseDesignCanvasHtmlResponse extracts HTML from JSON or markdown code fence', () => {
  const sampleHtml =
    '<!DOCTYPE html><html lang="id"><head><title>Preview</title></head><body><main><h1>Halo Dunia Canvas</h1><p>Antarmuka responsif.</p></main></body></html>';
  const fromJson = parseDesignCanvasHtmlResponse(JSON.stringify({ html: sampleHtml }));
  assert.equal(fromJson, sampleHtml);

  const fromFence = parseDesignCanvasHtmlResponse(`Berikut preview:\n\`\`\`html\n${sampleHtml}\n\`\`\``);
  assert.equal(fromFence, sampleHtml);

  assert.equal(parseDesignCanvasHtmlResponse('terlalu pendek'), null);
});
