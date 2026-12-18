import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deriveChatTitle,
  mergeChatSessions,
  mergePrdDocuments,
  sanitizeChatSession
} from './chat-storage.ts';
import type { ChatSessionRecord, PrdDocument } from '../types/index.ts';

function makePrd(overrides: Partial<PrdDocument> = {}): PrdDocument {
  return {
    id: overrides.id || 'prd_1',
    ownerAnonId: overrides.ownerAnonId || 'anon_1',
    title: overrides.title || 'Aplikasi Kasir',
    projectType: overrides.projectType || 'web-crud',
    idea: overrides.idea || 'Aplikasi kasir sederhana untuk warung kopi.',
    answers: {},
    skipped: {},
    sections: [{ id: 'ringkasan', title: 'Ringkasan', content: 'Ringkasan produk' }],
    currentVersion: overrides.currentVersion ?? 1,
    versions: [],
    createdAt: overrides.createdAt || '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-01-01T00:00:00.000Z'
  };
}

function makeSession(overrides: Partial<ChatSessionRecord> = {}): ChatSessionRecord {
  return {
    id: overrides.id || 'chat_1',
    title: overrides.title || 'Chat Baru',
    roleId: overrides.roleId || 'general',
    attachedPrdId: overrides.attachedPrdId ?? '',
    messages: overrides.messages || [],
    createdAt: overrides.createdAt || '2026-01-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-01-01T00:00:00.000Z'
  };
}

test('deriveChatTitle prefers first user message, then PRD title, then fallback', () => {
  assert.equal(deriveChatTitle([], 'Kasir Pintar'), 'Diskusi Kasir Pintar');
  assert.equal(deriveChatTitle([], null), 'Chat Baru');
  assert.equal(
    deriveChatTitle(
      [
        {
          id: 'u1',
          role: 'user',
          text: 'Tolong review MVP saya sebelum mulai ngoding hari ini',
          createdAt: '2026-01-01T00:00:00.000Z'
        }
      ],
      'Kasir Pintar'
    ),
    'Tolong review MVP saya sebelum mulai ngoding hari ini'
  );
});

test('sanitizeChatSession rejects invalid IDs and normalizes valid records', () => {
  assert.equal(sanitizeChatSession({ id: '../bad', messages: [] }), null);
  const valid = sanitizeChatSession({
    id: 'chat_abc123',
    roleId: 'unknown-role',
    attachedPrdId: 'prd_1',
    messages: [
      { id: 'u1', role: 'user', text: 'Halo', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'bad', role: 'system', text: 'Ignored' }
    ]
  });
  assert.ok(valid);
  assert.equal(valid.roleId, 'general');
  assert.equal(valid.messages.length, 1);
  assert.equal(valid.title, 'Halo');
});

test('mergeChatSessions preserves guest sessions and keeps richest/newest thread per ID', () => {
  const cloud = [
    makeSession({
      id: 'shared_1',
      messages: [{ id: 'u1', role: 'user', text: 'Hi', createdAt: '2026-01-01T00:00:00.000Z' }],
      updatedAt: '2026-01-01T00:00:00.000Z'
    })
  ];
  const local = [
    makeSession({
      id: 'shared_1',
      messages: [
        { id: 'u1', role: 'user', text: 'Hi', createdAt: '2026-01-01T00:00:00.000Z' },
        { id: 'm1', role: 'model', text: 'Halo!', createdAt: '2026-01-01T00:01:00.000Z' }
      ],
      updatedAt: '2026-01-01T00:01:00.000Z'
    }),
    makeSession({
      id: 'guest_only',
      title: 'Sesi tamu lokal',
      updatedAt: '2026-01-02T00:00:00.000Z'
    })
  ];

  const merged = mergeChatSessions(cloud, local);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'guest_only');
  assert.equal(merged[1].messages.length, 2);
});

test('mergePrdDocuments combines cloud and guest local PRDs without losing either', () => {
  const cloud = [makePrd({ id: 'prd_cloud', currentVersion: 1, updatedAt: '2026-01-01T00:00:00.000Z' })];
  const local = [
    makePrd({ id: 'prd_cloud', currentVersion: 2, updatedAt: '2026-01-02T00:00:00.000Z' }),
    makePrd({ id: 'prd_guest', currentVersion: 1, updatedAt: '2026-01-03T00:00:00.000Z' })
  ];
  const merged = mergePrdDocuments(cloud, local);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'prd_guest');
  assert.equal(merged[1].currentVersion, 2);
});
