import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProviderNameForModel, filterModelIds } from './model-import';

test('filterModelIds matches case-insensitively and preserves order', () => {
  const models = [
    'deepseek-ai/deepseek-r1',
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'meta/llama-3.3-70b-instruct'
  ];

  assert.deepEqual(filterModelIds(models, ''), models);
  assert.deepEqual(filterModelIds(models, 'GEMINI'), ['gemini-2.5-flash', 'gemini-2.5-pro']);
  assert.deepEqual(filterModelIds(models, 'llama'), ['meta/llama-3.3-70b-instruct']);
  assert.deepEqual(filterModelIds(models, 'nonexistent'), []);
});

test('buildProviderNameForModel generates clean <=60 char names with custom or derived prefix', () => {
  assert.equal(
    buildProviderNameForModel('Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-2.5-flash'),
    'Gemini · gemini-2.5-flash'
  );
  assert.equal(
    buildProviderNameForModel('', 'https://integrate.api.nvidia.com/v1', 'meta/llama-3.3-70b-instruct'),
    'Integrate · llama-3.3-70b-instruct'
  );
  const longName = buildProviderNameForModel(
    'Custom Enterprise AI Gateway Endpoint',
    'https://api.example.com/v1',
    'very-long-organization/extremely-long-model-identifier-v1-instruct-fp8'
  );
  assert.ok(longName.length <= 60 && longName.length >= 2);
});
