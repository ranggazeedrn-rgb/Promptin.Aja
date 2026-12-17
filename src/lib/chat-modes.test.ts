import assert from 'node:assert/strict';
import test from 'node:test';
import { getChatModeLabel } from './chat-modes';

test('getChatModeLabel maps thinking levels to user-facing Indonesian modes without model names', () => {
  assert.equal(getChatModeLabel('minimal'), 'Mode Ringkas');
  assert.equal(getChatModeLabel('low'), 'Mode Standar');
  assert.equal(getChatModeLabel('medium'), 'Mode Seimbang');
  assert.equal(getChatModeLabel('high'), 'Mode Mendalam');
  assert.equal(getChatModeLabel('HIGH'), 'Mode Mendalam');
});

test('getChatModeLabel falls back cleanly to role mode when thinkingLevel is missing or unknown', () => {
  assert.equal(getChatModeLabel(undefined, 'fast'), 'Mode Ringkas');
  assert.equal(getChatModeLabel('', 'reasoning'), 'Mode Mendalam');
  assert.equal(getChatModeLabel('unknown', 'interactive'), 'Mode Seimbang');
  assert.equal(getChatModeLabel(null, 'general'), 'Mode Standar');
  assert.equal(getChatModeLabel(null, 'custom'), 'Mode Standar');
});
