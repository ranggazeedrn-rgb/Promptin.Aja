import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRIDGE_TOKEN_PREFIX,
  MAX_HARNESS_FRAME_HTML_BYTES,
  createBridgeTokenForUser,
  generateBridgeToken,
  hashBridgeToken,
  listBridgeTokensForUser,
  revokeBridgeTokenForUser,
  synthesizeBridgeProjectDocs,
  timingSafeHashMatch,
  toPublicBridgeToken,
  toPublicCanvasFrame,
  validateCanvasFrameInput,
  validateTokenName,
  verifyBridgeToken
} from '../server/lib/bridge-store.js';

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
  assert.ok(docs.designMarkdown.includes('# DESIGN.md · Kasir Warung Pintar'));

  const customDocs = synthesizeBridgeProjectDocs(
    { title: 'Kasir Warung Pintar', projectType: 'mobile-app', sections: [] },
    '# DESIGN.md Custom\nPalet #4338CA'
  );
  assert.equal(customDocs.designMarkdown, '# DESIGN.md Custom\nPalet #4338CA');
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

    const listA = await listBridgeTokensForUser(uidA);
    assert.equal(listA.length, 1);
    assert.equal('tokenHash' in listA[0], false);

    const verified = await verifyBridgeToken(created.data.token);
    assert.ok(verified);
    assert.equal(verified?.uid, uidA);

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
