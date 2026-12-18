import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_AI_SLOTS } from '../lib/store.js';
import { assertSlotAccess } from '../middleware/auth.js';

test('DEFAULT_AI_SLOTS contains 5 ordered slots with 3 free and 2 pro', () => {
  assert.equal(DEFAULT_AI_SLOTS.length, 5);

  const freeSlots = DEFAULT_AI_SLOTS.filter((s) => s.tier === 'free');
  const proSlots = DEFAULT_AI_SLOTS.filter((s) => s.tier === 'pro');

  assert.equal(freeSlots.length, 3);
  assert.equal(proSlots.length, 2);

  assert.deepEqual(
    freeSlots.map((s) => s.id),
    ['ringkas', 'cepat', 'standar']
  );
  assert.deepEqual(
    proSlots.map((s) => s.id),
    ['arsitek', 'frontier']
  );

  const orders = DEFAULT_AI_SLOTS.map((s) => s.order);
  assert.deepEqual(orders, [1, 2, 3, 4, 5]);
});

test('assertSlotAccess allows free slots for anonymous and unauthenticated users', async () => {
  const res1 = await assertSlotAccess('ringkas', undefined);
  assert.equal(res1.error, undefined);
  assert.equal(res1.slot?.id, 'ringkas');

  const res2 = await assertSlotAccess('cepat', {
    uid: 'anon_123',
    email: null,
    emailVerified: false,
    isAdmin: false,
    isAnonymous: true,
    provider: 'anonymous'
  });
  assert.equal(res2.error, undefined);
  assert.equal(res2.slot?.id, 'cepat');
});

test('assertSlotAccess blocks pro slots for unauthenticated users', async () => {
  const res = await assertSlotAccess('arsitek', undefined);
  assert.equal(
    res.error,
    'Model ini khusus pengguna Pro. Silakan upgrade paket untuk menggunakannya.'
  );

  const res2 = await assertSlotAccess('frontier', undefined);
  assert.equal(
    res2.error,
    'Model ini khusus pengguna Pro. Silakan upgrade paket untuk menggunakannya.'
  );
});

test('assertSlotAccess allows pro slots for admin users', async () => {
  const adminUser = {
    uid: 'admin_123',
    email: 'admin@promptin.aja',
    emailVerified: true,
    isAdmin: true,
    isAnonymous: false,
    provider: 'password'
  };

  const res = await assertSlotAccess('arsitek', adminUser);
  assert.equal(res.error, undefined);
  assert.equal(res.slot?.id, 'arsitek');

  const res2 = await assertSlotAccess('frontier', adminUser);
  assert.equal(res2.error, undefined);
  assert.equal(res2.slot?.id, 'frontier');
});
