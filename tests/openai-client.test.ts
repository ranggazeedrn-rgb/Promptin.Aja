import assert from 'node:assert/strict';
import test from 'node:test';
import { extractPingConnectionContent } from '../server/gateway/openai-client';

test('extractPingConnectionContent accepts content, reasoning_content, finish_reason, and usage on HTTP 200', () => {
  assert.equal(
    extractPingConnectionContent({
      choices: [{ message: { content: 'OK' } }]
    }),
    'OK'
  );

  assert.equal(
    extractPingConnectionContent({
      choices: [
        {
          finish_reason: 'length',
          message: {
            content: '',
            reasoning_content: 'The user wants me to reply with OK.'
          }
        }
      ]
    }),
    'The user wants me to reply with OK.'
  );

  assert.equal(
    extractPingConnectionContent({
      choices: [{ finish_reason: 'stop', message: { content: '' } }]
    }),
    'OK'
  );

  assert.equal(
    extractPingConnectionContent({
      choices: [{ message: { content: '' } }],
      usage: { prompt_tokens: 10, completion_tokens: 12, total_tokens: 22 }
    }),
    'OK'
  );

  assert.equal(extractPingConnectionContent({}), '');
});
