import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeParallelPrdBatches,
  GatewayUnavailableError,
  type GatewayCallResult
} from '../server/gateway/index.js';
import {
  isGeminiOpenAIEndpoint,
  resolveGeminiReasoningEffort
} from '../server/gateway/openai-client.js';
import {
  buildGeneratePrdBatchMessages,
  buildPrdBatchJsonSchema,
  mergePrdBatches,
  parseGeneratePrdBatchResponse,
  PRD_BATCH_A_DEFS,
  PRD_BATCH_B_DEFS,
  PRD_BATCH_MAX_TOKENS,
  type PrdBatchKey,
  type PrdBatchResult
} from '../server/gateway/prompts.js';
import { resolveFastThinkingLevel } from '../server/lib/gemini-client.js';
import { PRD_SECTION_DEFS } from '../server/middleware/validate.js';

function makeBatchPayload(batch: PrdBatchKey, includeTitle = true): PrdBatchResult {
  const defs = batch === 'A' ? PRD_BATCH_A_DEFS : PRD_BATCH_B_DEFS;
  return {
    ...(includeTitle && batch === 'A' ? { title: 'Aplikasi Kasir Warung Cepat' } : {}),
    sections: defs.map((def) => ({
      id: def.id,
      title: def.title,
      content: `### ${def.title}\n- Poin konkret untuk ${def.id}.`
    }))
  };
}

test('PRD Batch A and Batch B partition all 10 PRD_SECTION_DEFS without overlap or gaps', () => {
  assert.equal(PRD_BATCH_A_DEFS.length, 5);
  assert.equal(PRD_BATCH_B_DEFS.length, 5);
  assert.deepEqual(
    [...PRD_BATCH_A_DEFS, ...PRD_BATCH_B_DEFS].map((s) => s.id),
    PRD_SECTION_DEFS.map((s) => s.id)
  );
  assert.ok(PRD_BATCH_MAX_TOKENS >= 3500 && PRD_BATCH_MAX_TOKENS <= 4096);
});

test('buildGeneratePrdBatchMessages creates compact batch-specific prompts and schemas', () => {
  const messagesA = buildGeneratePrdBatchMessages(
    'A',
    'Aplikasi kasir offline untuk warung kopi lokal dengan struk digital.',
    'web-crud',
    { pengguna: 'Kasir dan pemilik warung' }
  );
  assert.equal(messagesA.length, 2);
  assert.match(messagesA[0].content, /ringkasan/);
  assert.match(messagesA[0].content, /alur/);
  assert.doesNotMatch(messagesA[0].content, /id="teknis"/);
  assert.match(messagesA[0].content, /MoSCoW/);

  const messagesB = buildGeneratePrdBatchMessages(
    'B',
    'Aplikasi kasir offline untuk warung kopi lokal dengan struk digital.',
    'web-crud',
    { pengguna: 'Kasir dan pemilik warung' }
  );
  assert.equal(messagesB.length, 2);
  assert.match(messagesB[0].content, /teknis/);
  assert.match(messagesB[0].content, /asumsi/);
  assert.doesNotMatch(messagesB[0].content, /id="ringkasan"/);
  assert.match(messagesB[0].content, /outscope/);

  const schemaA = buildPrdBatchJsonSchema('A') as { required: string[] };
  const schemaB = buildPrdBatchJsonSchema('B') as { required: string[] };
  assert.deepEqual(schemaA.required, ['title', 'sections']);
  assert.deepEqual(schemaB.required, ['sections']);
});

test('parseGeneratePrdBatchResponse parses fenced JSON and rejects incomplete batches', () => {
  const rawA =
    '```json\n' +
    JSON.stringify({
      title: 'Kasir Warung Pintar',
      sections: PRD_BATCH_A_DEFS.map((d) => ({
        id: d.id,
        title: d.title,
        content: `Isi ${d.id}`
      }))
    }) +
    '\n```';

  const parsedA = parseGeneratePrdBatchResponse('A', rawA);
  assert.ok(parsedA);
  assert.equal(parsedA.title, 'Kasir Warung Pintar');
  assert.equal(parsedA.sections.length, 5);

  const missingOne = JSON.stringify({
    sections: PRD_BATCH_B_DEFS.slice(0, 4).map((d) => ({
      id: d.id,
      title: d.title,
      content: `Isi ${d.id}`
    }))
  });
  assert.equal(parseGeneratePrdBatchResponse('B', missingOne), null);
});

test('mergePrdBatches combines Batch A and Batch B in canonical 1-10 order and validates completeness', () => {
  const batchA = makeBatchPayload('A');
  const batchB = makeBatchPayload('B');

  // Shuffle order intentionally to confirm canonical ordering is enforced
  const merged = mergePrdBatches(
    { ...batchA, sections: [...batchA.sections].reverse() },
    { ...batchB, sections: [...batchB.sections].reverse() }
  );

  assert.ok(merged);
  assert.equal(merged.title, 'Aplikasi Kasir Warung Cepat');
  assert.equal(merged.sections.length, 10);
  assert.deepEqual(
    merged.sections.map((s) => s.id),
    PRD_SECTION_DEFS.map((s) => s.id)
  );

  // Fallback title when Batch A omits title
  const withoutTitle = mergePrdBatches(makeBatchPayload('A', false), batchB, 'Fallback PRD');
  assert.ok(withoutTitle);
  assert.equal(withoutTitle.title, 'Fallback PRD');

  // Rejects when any section is missing or blank
  const brokenB: PrdBatchResult = {
    sections: batchB.sections.map((s, idx) => (idx === 2 ? { ...s, content: '   ' } : s))
  };
  assert.equal(mergePrdBatches(batchA, brokenB), null);
});

test('executeParallelPrdBatches runs Batch A and Batch B concurrently and merges tokens', async () => {
  const events: string[] = [];

  const output = await executeParallelPrdBatches({
    runBatch: async (batch): Promise<GatewayCallResult<PrdBatchResult>> => {
      events.push(`start-${batch}`);
      await new Promise((resolve) => setTimeout(resolve, batch === 'A' ? 30 : 20));
      events.push(`end-${batch}`);
      return {
        data: makeBatchPayload(batch),
        providerId: 'p1',
        providerName: 'Gemini Fast',
        tokens: batch === 'A' ? 420 : 510,
        latencyMs: batch === 'A' ? 30 : 20
      };
    }
  });

  // Both started before either finished (true Promise.all parallelism)
  assert.deepEqual(events.slice(0, 2).sort(), ['start-A', 'start-B']);
  assert.equal(output.data.sections.length, 10);
  assert.equal(output.data.title, 'Aplikasi Kasir Warung Cepat');
  assert.equal(output.tokens, 930);
});

test('partial batch fallback retries ONLY the failed batch on secondary provider', async () => {
  const calls: Array<{ batch: PrdBatchKey; provider: string }> = [];

  const output = await executeParallelPrdBatches({
    runBatch: async (batch): Promise<GatewayCallResult<PrdBatchResult>> => {
      const providers = ['primary', 'backup'];
      for (const provider of providers) {
        calls.push({ batch, provider });
        // Simulate HTTP 504 timeout on primary for Batch A only; Batch B succeeds immediately
        if (batch === 'A' && provider === 'primary') {
          continue;
        }
        return {
          data: makeBatchPayload(batch),
          providerId: provider,
          providerName: provider === 'primary' ? 'Gemini Primary' : 'NVIDIA Backup',
          tokens: 300,
          latencyMs: provider === 'primary' ? 150 : 220
        };
      }
      throw new GatewayUnavailableError();
    }
  });

  assert.equal(output.data.sections.length, 10);
  assert.equal(output.batchA.providerId, 'backup');
  assert.equal(output.batchB.providerId, 'primary');
  // Verify backup was called ONLY for Batch A, never redundantly for Batch B
  assert.deepEqual(
    calls.filter((c) => c.provider === 'backup'),
    [{ batch: 'A', provider: 'backup' }]
  );
  assert.equal(calls.filter((c) => c.batch === 'B').length, 1);
});

test('Gemini fast-thinking helpers select minimal/none for Flash-Lite and low for Pro models', () => {
  assert.equal(resolveFastThinkingLevel('gemini-3.5-flash-lite'), 'minimal');
  assert.equal(resolveFastThinkingLevel('gemini-helium'), 'minimal');
  assert.equal(resolveFastThinkingLevel('gemini-4-neon'), 'low');
  assert.equal(resolveFastThinkingLevel('gemini-2.5-pro'), 'low');

  assert.equal(isGeminiOpenAIEndpoint('https://generativelanguage.googleapis.com/v1beta/openai'), true);
  assert.equal(isGeminiOpenAIEndpoint('https://integrate.api.nvidia.com/v1'), false);

  assert.equal(resolveGeminiReasoningEffort('gemini-3.5-flash-lite'), 'none');
  assert.equal(resolveGeminiReasoningEffort('gemini-2.5-pro'), 'low');
});
