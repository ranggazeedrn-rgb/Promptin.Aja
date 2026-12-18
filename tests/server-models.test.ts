import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeModelList, resolveModelsUrl } from '../server/gateway/openai-client.js';
import { validateProviderBaseUrl } from '../server/middleware/validate.js';

test('resolveModelsUrl normalizes trailing slashes and /chat/completions suffixes', () => {
  assert.equal(
    resolveModelsUrl('https://api.openai.com/v1'),
    'https://api.openai.com/v1/models'
  );
  assert.equal(
    resolveModelsUrl('https://api.openai.com/v1/'),
    'https://api.openai.com/v1/models'
  );
  assert.equal(
    resolveModelsUrl('https://api.openai.com/v1/chat/completions'),
    'https://api.openai.com/v1/models'
  );
  assert.equal(
    resolveModelsUrl('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions/'),
    'https://generativelanguage.googleapis.com/v1beta/openai/models'
  );
  assert.equal(
    resolveModelsUrl('https://integrate.api.nvidia.com/v1/models'),
    'https://integrate.api.nvidia.com/v1/models'
  );
});

test('normalizeModelList strips Gemini models/ prefix, deduplicates, filters invalid ids, and sorts alphabetically', () => {
  const models = normalizeModelList([
    { id: 'models/gemini-2.5-pro' },
    { id: 'gemini-2.5-flash' },
    { id: 'models/gemini-2.5-flash' },
    { id: 'meta/llama-3.3-70b-instruct' },
    { id: '   ' },
    { id: 'invalid model with spaces' },
    null,
    { id: 'deepseek-ai/deepseek-r1' }
  ]);

  assert.deepEqual(models, [
    'deepseek-ai/deepseek-r1',
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'meta/llama-3.3-70b-instruct'
  ]);
});

test('validateProviderBaseUrl blocks localhost, private IPs, non-HTTPS, and embedded credentials', () => {
  assert.equal(validateProviderBaseUrl('http://localhost:11434/v1'), null);
  assert.equal(validateProviderBaseUrl('https://127.0.0.1/v1'), null);
  assert.equal(validateProviderBaseUrl('https://10.0.0.12/v1'), null);
  assert.equal(validateProviderBaseUrl('https://192.168.1.10/v1'), null);
  assert.equal(validateProviderBaseUrl('https://169.254.169.254/latest'), null);
  assert.equal(validateProviderBaseUrl('https://user:pass@api.openai.com/v1'), null);
  assert.equal(validateProviderBaseUrl('http://api.openai.com/v1'), null);
  assert.equal(
    validateProviderBaseUrl('https://integrate.api.nvidia.com/v1/'),
    'https://integrate.api.nvidia.com/v1'
  );
});
