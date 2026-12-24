import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRIDGE_TOKEN_PREFIX,
  MAX_COMBINED_FRAME_HTML_BYTES,
  MAX_FEEDBACK_MESSAGE_CHARS,
  MAX_HARNESS_FRAME_HTML_BYTES,
  MCP_TOOLS,
  assertBridgeTokenPrdScope,
  computePreviousHtmlForFrame,
  createBridgeFeedback,
  createBridgeTokenForUser,
  deleteBridgeFeedback,
  generateBridgeToken,
  handleBridgeMcpJsonRpc,
  hashBridgeToken,
  listBridgeFeedback,
  listBridgeTokensForUser,
  revokeBridgeTokenForUser,
  synthesizeBridgeProjectDocs,
  timingSafeHashMatch,
  toPublicBridgeToken,
  toPublicCanvasFrame,
  validateCanvasFeedbackInput,
  validateCanvasFrameInput,
  validateTokenName,
  verifyBridgeToken
} from '../server/lib/bridge-store.js';
import type { Firestore } from 'firebase-admin/firestore';
import { setAdminFirestoreForTest } from '../server/lib/firebase-auth.js';
import {
  computeHarnessFramePositions,
  formatFrameLiveStatus
} from '../src/lib/spatial-canvas.js';

test('generateBridgeToken creates pa_live_ token, masked prefix, and SHA-256 hash', () => {
  const generated = generateBridgeToken();
  assert.ok(generated.rawToken.startsWith(BRIDGE_TOKEN_PREFIX));
  assert.ok(generated.prefix.startsWith(BRIDGE_TOKEN_PREFIX));
  assert.ok(generated.prefix.endsWith('...'));
  assert.notEqual(generated.prefix, generated.rawToken);
  assert.equal(generated.tokenHash.length, 64);
  assert.equal(hashBridgeToken(generated.rawToken), generated.tokenHash);
  assert.equal(timingSafeHashMatch(generated.tokenHash, hashBridgeToken(generated.rawToken)), true);
  assert.equal(timingSafeHashMatch(generated.tokenHash, hashBridgeToken(`${generated.rawToken}x`)), false);
});

test('validateTokenName trims and enforces bounds', () => {
  const valid = validateTokenName('  OpenCode   HP  ');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value, 'OpenCode HP');
  }

  assert.equal(validateTokenName('').ok, false);
  assert.equal(validateTokenName('a').ok, false);
  assert.equal(validateTokenName('a'.repeat(61)).ok, false);
});

test('validateCanvasFrameInput enforces 150 KB HTML cap and dimension/id rules', () => {
  const okFrame = validateCanvasFrameInput({
    frameId: 'desktop-home',
    label: 'Desktop Home',
    kind: 'desktop',
    width: 1280,
    height: 800,
    html: '<!doctype html><html><body><h1>OK</h1></body></html>'
  });
  assert.equal(okFrame.ok, true);

  const exactLimitHtml = `<p>${'a'.repeat(MAX_HARNESS_FRAME_HTML_BYTES - 7)}</p>`;
  assert.equal(Buffer.byteLength(exactLimitHtml, 'utf8'), MAX_HARNESS_FRAME_HTML_BYTES);
  const atLimit = validateCanvasFrameInput({
    frameId: 'edge-limit',
    kind: 'mobile',
    html: exactLimitHtml
  });
  assert.equal(atLimit.ok, true);
  if (atLimit.ok) {
    assert.equal(atLimit.value.width, 390);
    assert.equal(atLimit.value.height, 844);
  }

  const overLimitHtml = 'x'.repeat(MAX_HARNESS_FRAME_HTML_BYTES + 1);
  const tooLarge = validateCanvasFrameInput({
    frameId: 'too-big',
    html: overLimitHtml
  });
  assert.equal(tooLarge.ok, false);
  if (!tooLarge.ok) {
    assert.equal(tooLarge.status, 413);
  }

  assert.equal(
    validateCanvasFrameInput({ frameId: '../bad', html: '<p>hi</p>' }).ok,
    false
  );
  assert.equal(
    validateCanvasFrameInput({ frameId: 'ok-id', html: '   ' }).ok,
    false
  );
  assert.equal(
    validateCanvasFrameInput({ frameId: 'ok-id', width: 50, html: '<p>hi</p>' }).ok,
    false
  );
});

test('toPublicBridgeToken and toPublicCanvasFrame strip internal fields', () => {
  const publicToken = toPublicBridgeToken({
    id: 'bt_1',
    uid: 'user-123',
    name: 'Claude Code',
    prefix: 'pa_live_abcdef...',
    tokenHash: 'secret-sha256-hash',
    createdAt: '2026-12-18T00:00:00.000Z',
    lastUsedAt: null
  });
  assert.equal('tokenHash' in publicToken, false);
  assert.equal('uid' in publicToken, false);
  assert.equal(publicToken.scope, 'account');
  assert.equal(publicToken.prdId, null);

  const legacyPublic = toPublicBridgeToken({
    id: 'bt_legacy',
    uid: 'user-123',
    name: 'Legacy Project Token',
    prefix: 'pa_live_legacy...',
    tokenHash: 'secret-sha256-hash',
    prdId: 'prd-old-1',
    createdAt: '2026-12-18T00:00:00.000Z',
    lastUsedAt: null
  });
  assert.equal(legacyPublic.scope, 'project');
  assert.equal(legacyPublic.prdId, 'prd-old-1');

  const accountScopeOk = assertBridgeTokenPrdScope(
    { tokenId: 'bt_1', uid: 'u1', scope: 'account', prdId: null },
    'prd-any'
  );
  assert.equal(accountScopeOk.ok, true);

  const projectScopeOk = assertBridgeTokenPrdScope(
    { tokenId: 'bt_2', uid: 'u1', scope: 'project', prdId: 'prd-allowed' },
    'prd-allowed'
  );
  assert.equal(projectScopeOk.ok, true);

  const projectScopeDenied = assertBridgeTokenPrdScope(
    { tokenId: 'bt_2', uid: 'u1', scope: 'project', prdId: 'prd-allowed' },
    'prd-other'
  );
  assert.equal(projectScopeDenied.ok, false);
  if (!projectScopeDenied.ok) {
    assert.equal(projectScopeDenied.status, 403);
  }

  const publicFrame = toPublicCanvasFrame({
    id: 'mobile-home',
    prdId: 'prd-1',
    ownerUid: 'user-123',
    label: 'Mobile Home',
    kind: 'mobile',
    width: 390,
    height: 844,
    html: '<h1>Mobile</h1>',
    source: 'harness',
    createdAt: '2026-12-18T00:00:00.000Z',
    updatedAt: '2026-12-18T00:01:00.000Z'
  });
  assert.equal('ownerUid' in publicFrame, false);
  assert.equal(publicFrame.frameId, 'mobile-home');
});

test('synthesizeBridgeProjectDocs generates PRD & DESIGN markdown cleanly', () => {
  const docs = synthesizeBridgeProjectDocs(
    {
      title: 'Kasir Warung Pintar',
      projectType: 'mobile-app',
      idea: 'Aplikasi kasir offline-first untuk warung.',
      currentVersion: 2,
      updatedAt: '2026-12-18T01:00:00.000Z',
      sections: [
        { id: 'ringkasan', title: 'Ringkasan dan tujuan', content: 'Mencatat penjualan harian.' },
        { id: 'alur', title: 'Alur pengguna', content: '1. Pilih barang\n2. Bayar' }
      ]
    },
    null
  );
  assert.ok(docs.prdMarkdown.includes('# Kasir Warung Pintar'));
  assert.ok(docs.designMarkdown.includes('DESIGN-FIRST GATE'));
  assert.ok(docs.designMarkdown.includes('get_project'));
  assert.ok(docs.designMarkdown.includes('push_canvas_frame'));
  assert.ok(docs.designMarkdown.includes('# DESIGN.md · Kasir Warung Pintar'));
  assert.ok(
    docs.designMarkdown.indexOf('DESIGN-FIRST GATE') <
      docs.designMarkdown.indexOf('# DESIGN.md · Kasir Warung Pintar')
  );

  const customDocs = synthesizeBridgeProjectDocs(
    { id: 'prd-warung-1', title: 'Kasir Warung Pintar', projectType: 'mobile-app', sections: [] },
    '# DESIGN.md Custom\nPalet #4338CA'
  );
  assert.ok(customDocs.designMarkdown.includes('DESIGN-FIRST GATE'));
  assert.ok(customDocs.designMarkdown.includes('prd-warung-1'));
  assert.ok(customDocs.designMarkdown.endsWith('# DESIGN.md Custom\nPalet #4338CA'));
});

test('bridge token create, list, verify, ownership, and revoke lifecycle works end-to-end', async () => {
  const uidA = `test-user-a-${Date.now()}`;
  const uidB = `test-user-b-${Date.now()}`;

  const created = await createBridgeTokenForUser(uidA, 'OpenCode Test');
  assert.equal(created.ok, true);
  if (!created.ok) return;

  try {
    assert.ok(created.data.token.startsWith(BRIDGE_TOKEN_PREFIX));
    assert.equal(created.data.record.name, 'OpenCode Test');
    assert.equal(created.data.record.scope, 'account');
    assert.equal(created.data.record.prdId, null);

    const listA = await listBridgeTokensForUser(uidA);
    assert.equal(listA.length, 1);
    assert.equal('tokenHash' in listA[0], false);

    const verified = await verifyBridgeToken(created.data.token);
    assert.ok(verified);
    assert.equal(verified?.uid, uidA);
    assert.equal(verified?.scope, 'account');

    const badVerify = await verifyBridgeToken('pa_live_invalid_token_value_12345');
    assert.equal(badVerify, null);

    const forbiddenRevoke = await revokeBridgeTokenForUser(uidB, created.data.record.id);
    assert.equal(forbiddenRevoke.ok, false);
    if (!forbiddenRevoke.ok) {
      assert.equal(forbiddenRevoke.status, 403);
    }

    const revoked = await revokeBridgeTokenForUser(uidA, created.data.record.id);
    assert.equal(revoked.ok, true);

    const afterRevoke = await verifyBridgeToken(created.data.token);
    assert.equal(afterRevoke, null);
  } finally {
    await revokeBridgeTokenForUser(uidA, created.data.record.id).catch(() => {});
  }
});

test('validateCanvasFeedbackInput validates message bounds, targetScope, and targetFrameId/Name', () => {
  const valid = validateCanvasFeedbackInput({
    message: '  Perbaiki   kontras tombol CTA  ',
    targetScope: 'frame',
    targetFrameId: 'desktop-home',
    targetFrameName: 'Desktop Home'
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.message, 'Perbaiki kontras tombol CTA');
    assert.equal(valid.value.targetScope, 'frame');
    assert.equal(valid.value.targetFrameId, 'desktop-home');
    assert.equal(valid.value.targetFrameName, 'Desktop Home');
  }

  const legacyFrame = validateCanvasFeedbackInput({
    message: 'Revisi tombol header',
    frameId: 'mobile-home'
  });
  assert.equal(legacyFrame.ok, true);
  if (legacyFrame.ok) {
    assert.equal(legacyFrame.value.targetScope, 'frame');
    assert.equal(legacyFrame.value.targetFrameId, 'mobile-home');
  }

  const noFrame = validateCanvasFeedbackInput({ message: 'Rapikan spasi header' });
  assert.equal(noFrame.ok, true);
  if (noFrame.ok) {
    assert.equal(noFrame.value.targetScope, 'all');
    assert.equal(noFrame.value.targetFrameId, null);
    assert.equal(noFrame.value.targetFrameName, null);
  }

  const explicitAll = validateCanvasFeedbackInput({
    message: 'Selaraskan spacing semua frame',
    targetScope: 'all',
    targetFrameId: 'desktop-home'
  });
  assert.equal(explicitAll.ok, true);
  if (explicitAll.ok) {
    assert.equal(explicitAll.value.targetScope, 'all');
    assert.equal(explicitAll.value.targetFrameId, null);
  }

  assert.equal(validateCanvasFeedbackInput({ message: '   ' }).ok, false);
  assert.equal(
    validateCanvasFeedbackInput({ message: 'Valid', targetScope: 'frame' }).ok,
    false
  );
  assert.equal(
    validateCanvasFeedbackInput({ message: 'x'.repeat(MAX_FEEDBACK_MESSAGE_CHARS + 1) }).ok,
    false
  );
  assert.equal(
    validateCanvasFeedbackInput({ message: 'Valid', frameId: '../invalid' }).ok,
    false
  );
});

test('computePreviousHtmlForFrame stores previous version only when within safe size limit', () => {
  const saved = computePreviousHtmlForFrame(
    '<h1>v1</h1>',
    '2026-12-18T00:00:00.000Z',
    null,
    null,
    '<h1>v2</h1>'
  );
  assert.equal(saved.previousHtml, '<h1>v1</h1>');
  assert.equal(saved.previousUpdatedAt, '2026-12-18T00:00:00.000Z');

  const unchanged = computePreviousHtmlForFrame(
    '<h1>v2</h1>',
    '2026-12-18T00:01:00.000Z',
    '<h1>v1</h1>',
    '2026-12-18T00:00:00.000Z',
    '<h1>v2</h1>'
  );
  assert.equal(unchanged.previousHtml, '<h1>v1</h1>');

  // If old + new would exceed MAX_COMBINED_FRAME_HTML_BYTES, skip storing previousHtml
  const hugeOld = 'a'.repeat(Math.floor(MAX_COMBINED_FRAME_HTML_BYTES * 0.6));
  const hugeNew = 'b'.repeat(Math.floor(MAX_COMBINED_FRAME_HTML_BYTES * 0.6));
  const capped = computePreviousHtmlForFrame(hugeOld, '2026-12-18T00:00:00.000Z', null, null, hugeNew);
  assert.equal(capped.previousHtml, null);
});

test('handleBridgeMcpJsonRpc exposes all 6 tools and dispatches tool calls safely', async () => {
  const initRes = await handleBridgeMcpJsonRpc('uid-1', {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize'
  });
  assert.equal(initRes.statusCode, 200);
  assert.ok(initRes.body && 'result' in initRes.body);

  const notifRes = await handleBridgeMcpJsonRpc('uid-1', {
    jsonrpc: '2.0',
    method: 'notifications/initialized'
  });
  assert.equal(notifRes.statusCode, 202);
  assert.equal(notifRes.body, null);

  const listRes = await handleBridgeMcpJsonRpc('uid-1', {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list'
  });
  assert.equal(listRes.statusCode, 200);
  const toolNames = MCP_TOOLS.map((t) => t.name);
  assert.deepEqual(toolNames, [
    'list_projects',
    'get_project',
    'list_frames',
    'get_project_blueprint',
    'list_canvas_feedback',
    'push_canvas_frame',
    'delete_canvas_frame',
    'resolve_canvas_feedback',
    'update_design_md'
  ]);

  let capturedCall: {
    uid: string;
    toolName: string;
    args: Record<string, unknown>;
    scope?: string;
  } | null = null;
  const listProjectsRes = await handleBridgeMcpJsonRpc(
    { tokenId: 'bt_acc', uid: 'uid-1', scope: 'account', prdId: null },
    {
      jsonrpc: '2.0',
      id: 22,
      method: 'tools/call',
      params: {
        name: 'list_projects',
        arguments: {}
      }
    },
    async (uid, toolName, args, auth) => {
      capturedCall = { uid, toolName, args, scope: auth?.scope };
      return { ok: true, data: { projects: [] } };
    }
  );
  assert.equal(listProjectsRes.statusCode, 200);
  assert.deepEqual(capturedCall, {
    uid: 'uid-1',
    toolName: 'list_projects',
    args: {},
    scope: 'account'
  });

  const callRes = await handleBridgeMcpJsonRpc(
    'uid-1',
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'resolve_canvas_feedback',
        arguments: { prdId: 'prd-1', feedbackId: 'fb_123' }
      }
    },
    async (uid, toolName, args, auth) => {
      capturedCall = { uid, toolName, args, scope: auth?.scope };
      return { ok: true, data: { id: 'fb_123', status: 'resolved' } };
    }
  );
  assert.equal(callRes.statusCode, 200);
  assert.deepEqual(capturedCall, {
    uid: 'uid-1',
    toolName: 'resolve_canvas_feedback',
    args: { prdId: 'prd-1', feedbackId: 'fb_123' },
    scope: 'account'
  });

  const unknownTool = await handleBridgeMcpJsonRpc('uid-1', {
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'non_existent_tool', arguments: {} }
  });
  assert.equal(unknownTool.statusCode, 200);
  assert.ok(unknownTool.body && 'error' in unknownTool.body);
});

test('computeHarnessFramePositions avoids overlapping existing/manual frames and formatFrameLiveStatus formats freshness', () => {
  const manual = new Set(['frame-a']);
  const positions = computeHarnessFramePositions(
    [
      { frameId: 'frame-a', width: 1280, height: 800 },
      { frameId: 'frame-b', width: 390, height: 844 },
      { frameId: 'frame-c', width: 720, height: 540 }
    ],
    { 'frame-a': { x: 100, y: 920 } },
    manual
  );

  assert.deepEqual(positions['frame-a'], { x: 100, y: 920 });
  assert.ok(positions['frame-b'].x >= 100 + 1280 + 70 || positions['frame-b'].x + 390 + 70 <= 100);
  assert.ok(positions['frame-c'].x !== positions['frame-b'].x);

  const now = new Date('2026-12-18T10:00:00.000Z').getTime();
  assert.equal(
    formatFrameLiveStatus('2026-12-18T09:59:10.000Z', now),
    'Live · Diperbarui baru saja'
  );
  assert.equal(formatFrameLiveStatus('2026-12-18T09:55:00.000Z', now), 'Live · 5m lalu');
});

function createInMemoryFirestore() {
  const docs = new Map<string, Record<string, unknown>>();

  function makeDocRef(path: string) {
    const id = path.split('/').pop()!;
    return {
      id,
      path,
      collection(name: string) {
        return makeCollectionRef(`${path}/${name}`);
      },
      async get() {
        const data = docs.get(path);
        return {
          id,
          exists: data !== undefined,
          data: () => (data ? { ...data } : undefined)
        };
      },
      async set(data: Record<string, unknown>) {
        docs.set(path, { ...data });
      },
      async delete() {
        docs.delete(path);
      }
    };
  }

  function makeCollectionRef(colPath: string) {
    const prefix = `${colPath}/`;
    return {
      doc(id: string) {
        return makeDocRef(`${colPath}/${id}`);
      },
      limit(_n: number) {
        return {
          async get() {
            const matched: Array<{ id: string; data: () => Record<string, unknown> }> = [];
            for (const [docPath, value] of docs.entries()) {
              if (!docPath.startsWith(prefix)) continue;
              const rest = docPath.slice(prefix.length);
              if (rest.includes('/')) continue;
              matched.push({ id: rest, data: () => ({ ...value }) });
            }
            return {
              size: matched.length,
              docs: matched
            };
          }
        };
      }
    };
  }

  return {
    docs,
    db: {
      collection(name: string) {
        return makeCollectionRef(name);
      }
    } as unknown as Firestore
  };
}

test('scope: account MCP token pushes, updates, lists, updates DESIGN.md, and deletes frames at exact PRD path with ownership enforcement', async () => {
  const { docs, db } = createInMemoryFirestore();
  docs.set('prds/prd-alpha', {
    id: 'prd-alpha',
    title: 'Proyek Alpha',
    ownerAnonId: 'uid-alice',
    projectType: 'web-crud',
    updatedAt: '2026-12-22T00:00:00.000Z'
  });

  setAdminFirestoreForTest(db);
  try {
    const aliceAccountAuth = {
      tokenId: 'tok-alice',
      uid: 'uid-alice',
      scope: 'account' as const,
      prdId: null
    };
    const bobAccountAuth = {
      tokenId: 'tok-bob',
      uid: 'uid-bob',
      scope: 'account' as const,
      prdId: null
    };

    // 1. Push new frame using args.prdId (token.prdId is null)
    const pushV1 = await handleBridgeMcpJsonRpc(aliceAccountAuth, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'push_canvas_frame',
        arguments: {
          prdId: 'prd-alpha',
          frameId: 'desktop-home',
          label: 'Desktop Home',
          kind: 'desktop',
          width: 1280,
          height: 800,
          html: '<html><body><h1>Alpha v1</h1></body></html>'
        }
      }
    });
    assert.equal(pushV1.statusCode, 200);
    const v1Payload = JSON.parse(
      ((pushV1.body?.result as { content: Array<{ text: string }> }).content[0]).text
    );
    assert.equal(v1Payload.frameId, 'desktop-home');
    assert.equal(v1Payload.version, 1);
    assert.ok(docs.has('prds/prd-alpha/canvasFrames/desktop-home'));
    assert.equal(docs.get('prds/prd-alpha/canvasFrames/desktop-home')?.ownerUid, 'uid-alice');
    assert.equal(docs.get('prds/prd-alpha/canvasFrames/desktop-home')?.prdId, 'prd-alpha');
    assert.equal(docs.get('prds/prd-alpha/canvasFrames/desktop-home')?.source, 'harness');
    assert.equal(docs.get('prds/prd-alpha/canvasFrames/desktop-home')?.version, 1);

    // 2. Push update to same frame — version increments and previousHtml preserved
    const pushV2 = await handleBridgeMcpJsonRpc(aliceAccountAuth, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'push_canvas_frame',
        arguments: {
          prdId: 'prd-alpha',
          frameId: 'desktop-home',
          label: 'Desktop Home Updated',
          kind: 'desktop',
          width: 1280,
          height: 840,
          html: '<html><body><h1>Alpha v2</h1></body></html>'
        }
      }
    });
    const v2Payload = JSON.parse(
      ((pushV2.body?.result as { content: Array<{ text: string }> }).content[0]).text
    );
    assert.equal(v2Payload.version, 2);
    assert.equal(v2Payload.hasPreviousVersion, true);
    assert.equal(
      docs.get('prds/prd-alpha/canvasFrames/desktop-home')?.previousHtml,
      '<html><body><h1>Alpha v1</h1></body></html>'
    );

    // 3. Read back via list_frames(prdId)
    const listRes = await handleBridgeMcpJsonRpc(aliceAccountAuth, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'list_frames',
        arguments: { prdId: 'prd-alpha' }
      }
    });
    const listPayload = JSON.parse(
      ((listRes.body?.result as { content: Array<{ text: string }> }).content[0]).text
    );
    assert.equal(listPayload.prdId, 'prd-alpha');
    assert.equal(listPayload.frames.length, 1);
    assert.equal(listPayload.frames[0].frameId, 'desktop-home');
    assert.equal(listPayload.frames[0].label, 'Desktop Home Updated');
    assert.equal(listPayload.frames[0].version, 2);

    // 4. Update DESIGN.md using args.prdId
    const designRes = await handleBridgeMcpJsonRpc(aliceAccountAuth, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'update_design_md',
        arguments: {
          prdId: 'prd-alpha',
          designMarkdown: '# DESIGN.md\n\nUpdated via account MCP.'
        }
      }
    });
    const designResult = designRes.body?.result as { isError?: boolean };
    assert.equal(designResult.isError, undefined);
    assert.equal(
      docs.get('prds/prd-alpha/bridgeMeta/design')?.designMarkdown,
      '# DESIGN.md\n\nUpdated via account MCP.'
    );

    // 5. Cross-account denial: Bob's scope: account token must be rejected
    const bobPush = await handleBridgeMcpJsonRpc(bobAccountAuth, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'push_canvas_frame',
        arguments: {
          prdId: 'prd-alpha',
          frameId: 'hacked',
          html: '<div>nope</div>'
        }
      }
    });
    assert.equal((bobPush.body?.result as { isError?: boolean }).isError, true);
    assert.equal(docs.has('prds/prd-alpha/canvasFrames/hacked'), false);

    const bobList = await handleBridgeMcpJsonRpc(bobAccountAuth, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'list_frames',
        arguments: { prdId: 'prd-alpha' }
      }
    });
    assert.equal((bobList.body?.result as { isError?: boolean }).isError, true);

    // 6. Delete frame using args.prdId
    const delRes = await handleBridgeMcpJsonRpc(aliceAccountAuth, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'delete_canvas_frame',
        arguments: { prdId: 'prd-alpha', frameId: 'desktop-home' }
      }
    });
    assert.equal((delRes.body?.result as { isError?: boolean }).isError, undefined);
    assert.equal(docs.has('prds/prd-alpha/canvasFrames/desktop-home'), false);

    const listAfterDel = await handleBridgeMcpJsonRpc(aliceAccountAuth, {
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'list_frames',
        arguments: { prdId: 'prd-alpha' }
      }
    });
    const afterPayload = JSON.parse(
      ((listAfterDel.body?.result as { content: Array<{ text: string }> }).content[0]).text
    );
    assert.equal(afterPayload.frames.length, 0);
  } finally {
    setAdminFirestoreForTest(null);
  }
});

test('canvasFeedback owner-only POST/GET/DELETE lifecycle and MCP list/resolve with targetScope', async () => {
  const { docs, db } = createInMemoryFirestore();
  docs.set('prds/prd-feedback', {
    id: 'prd-feedback',
    title: 'Proyek Revisi',
    ownerAnonId: 'uid-alice',
    projectType: 'web-crud',
    updatedAt: '2026-12-24T00:00:00.000Z'
  });

  setAdminFirestoreForTest(db);
  try {
    const aliceAuth = {
      tokenId: 'tok-alice',
      uid: 'uid-alice',
      scope: 'account' as const,
      prdId: null
    };
    const bobAuth = {
      tokenId: 'tok-bob',
      uid: 'uid-bob',
      scope: 'account' as const,
      prdId: null
    };

    // 1. Owner creates frame-scoped revision
    const frameFb = await createBridgeFeedback('prd-feedback', 'uid-alice', {
      message: 'Perbesar tombol CTA di hero',
      targetScope: 'frame',
      targetFrameId: 'desktop-home',
      targetFrameName: 'Desktop Home'
    });
    assert.equal(frameFb.ok, true);
    if (!frameFb.ok) return;
    assert.equal(frameFb.data.status, 'pending');
    assert.equal(frameFb.data.targetScope, 'frame');
    assert.equal(frameFb.data.targetFrameId, 'desktop-home');
    assert.equal(frameFb.data.targetFrameName, 'Desktop Home');
    assert.equal(frameFb.data.source, 'user_canvas');
    assert.equal(frameFb.data.resolvedAt, null);
    assert.equal(frameFb.data.resolvedBy, null);

    // Confirm stored Firestore document uses ownerAnonId
    const storedDoc = docs.get(`prds/prd-feedback/canvasFeedback/${frameFb.data.id}`);
    assert.equal(storedDoc?.ownerAnonId, 'uid-alice');
    assert.equal(storedDoc?.status, 'pending');

    // 2. Owner creates all-frames revision
    const allFb = await createBridgeFeedback('prd-feedback', 'uid-alice', {
      message: 'Perhalus kontras border kartu di semua frame',
      targetScope: 'all'
    });
    assert.equal(allFb.ok, true);
    if (!allFb.ok) return;
    assert.equal(allFb.data.targetScope, 'all');
    assert.equal(allFb.data.targetFrameId, null);
    assert.equal(allFb.data.targetFrameName, null);

    // 3. Cross-account denial on create / list / delete / MCP list
    const bobCreate = await createBridgeFeedback('prd-feedback', 'uid-bob', {
      message: 'Unauthorized note'
    });
    assert.equal(bobCreate.ok, false);
    if (!bobCreate.ok) assert.equal(bobCreate.status, 403);

    const bobList = await listBridgeFeedback('prd-feedback', 'uid-bob', 'all');
    assert.equal(bobList.ok, false);
    if (!bobList.ok) assert.equal(bobList.status, 403);

    const bobDelete = await deleteBridgeFeedback('prd-feedback', 'uid-bob', frameFb.data.id);
    assert.equal(bobDelete.ok, false);
    if (!bobDelete.ok) assert.equal(bobDelete.status, 403);

    const bobMcpList = await handleBridgeMcpJsonRpc(bobAuth, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'list_canvas_feedback', arguments: { prdId: 'prd-feedback' } }
    });
    assert.equal((bobMcpList.body?.result as { isError?: boolean }).isError, true);

    // 4. MCP list_canvas_feedback defaults to pending and returns targetScope/targetFrameId/targetFrameName
    const mcpListRes = await handleBridgeMcpJsonRpc(aliceAuth, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'list_canvas_feedback', arguments: { prdId: 'prd-feedback' } }
    });
    assert.equal(mcpListRes.statusCode, 200);
    const listedItems = JSON.parse(
      ((mcpListRes.body?.result as { content: Array<{ text: string }> }).content[0]).text
    ) as Array<Record<string, unknown>>;
    assert.equal(listedItems.length, 2);
    const listedFrame = listedItems.find((item) => item.id === frameFb.data.id);
    assert.ok(listedFrame);
    assert.equal(listedFrame.targetScope, 'frame');
    assert.equal(listedFrame.targetFrameId, 'desktop-home');
    assert.equal(listedFrame.targetFrameName, 'Desktop Home');
    assert.equal(listedFrame.status, 'pending');

    // 5. MCP resolve_canvas_feedback marks status resolved with resolvedAt and resolvedBy
    const resolveRes = await handleBridgeMcpJsonRpc(aliceAuth, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'resolve_canvas_feedback',
        arguments: {
          prdId: 'prd-feedback',
          feedbackId: frameFb.data.id
        }
      }
    });
    assert.equal(resolveRes.statusCode, 200);
    const resolvedItem = JSON.parse(
      ((resolveRes.body?.result as { content: Array<{ text: string }> }).content[0]).text
    ) as Record<string, unknown>;
    assert.equal(resolvedItem.status, 'resolved');
    assert.equal(typeof resolvedItem.resolvedAt, 'string');
    assert.equal(resolvedItem.resolvedBy, 'agent_mcp');

    // 6. Default pending list now contains only the remaining all-frames revision
    const afterResolveList = await listBridgeFeedback('prd-feedback', 'uid-alice', 'pending');
    assert.equal(afterResolveList.ok, true);
    if (afterResolveList.ok) {
      assert.equal(afterResolveList.data.length, 1);
      assert.equal(afterResolveList.data[0].id, allFb.data.id);
    }

    // 7. Owner deletes pending revision
    const ownerDelete = await deleteBridgeFeedback('prd-feedback', 'uid-alice', allFb.data.id);
    assert.equal(ownerDelete.ok, true);
    const finalAll = await listBridgeFeedback('prd-feedback', 'uid-alice', 'all');
    assert.equal(finalAll.ok, true);
    if (finalAll.ok) {
      assert.equal(finalAll.data.length, 1);
      assert.equal(finalAll.data[0].id, frameFb.data.id);
      assert.equal(finalAll.data[0].status, 'resolved');
    }
  } finally {
    setAdminFirestoreForTest(null);
  }
});
