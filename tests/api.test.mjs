import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createApi } from '../netlify/lib/api.mjs';
import { hashToken, hashPin, checkPin } from '../netlify/lib/security.mjs';

const origin = 'https://es-finanzas.test';
const setupToken = 'test-only-installation-token-not-used-in-production';
const state = label => ({ transactions: [{ id: 'same-record', description: label, category: 'Otros', date: '2026-12-13', type: 'expense', amount: 100 }], settings: {} });

async function fixture() {
  const db = new PGlite();
  await db.exec(await readFile(new URL('../netlify/database/migrations/20261214020000_private_profiles.sql', import.meta.url), 'utf8'));
  const handler = createApi((text, values) => db.query(text, values), { setupHash: hashToken(setupToken) });
  async function call(action, body, cookie, extra = {}) {
    const req = new Request(`${origin}/.netlify/functions/finance?action=${action}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { origin, 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}), ...extra },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const res = await handler(req, { ip: '127.0.0.1' });
    return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0], headers: res.headers };
  }
  const admin = await call('setup', { token: setupToken, pin: '901827' });
  assert.equal(admin.status, 200);
  return { db, call, admin };
}

test('PINs use salted hashes and invalid credentials fail', async () => {
  const hash = await hashPin('123456');
  assert.equal(await checkPin('123456', hash), true);
  assert.equal(await checkPin('123455', hash), false);
  assert.equal(await checkPin('123456', undefined), false);
  assert.notEqual(hash, await hashPin('123456'));
});

test('setup is single-use, sessions are private, cookie and origin controls apply', async t => {
  const { db, call, admin } = await fixture(); t.after(() => db.close());
  assert.equal((await call('setup', { token: setupToken, pin: '111111' })).status, 409);
  assert.equal((await call('setup', { token: 'bad', pin: '111111' })).status, 403);
  assert.equal((await call('state')).status, 401);
  assert.equal((await call('state', { snapshot: state('bad'), version: 0 }, admin.cookie, { origin: 'https://attacker.test' })).status, 403);
  assert.equal((await call('login', { username: 'saeri27', pin: '000000' })).status, 401);
  assert.match(admin.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  assert.equal(admin.headers.get('cache-control'), 'no-store');
});

test('only admin creates profiles; users cannot read or overwrite another profile', async t => {
  const { db, call, admin } = await fixture(); t.after(() => db.close());
  assert.equal((await call('users', { username: 'persona1', pin: '123456' }, admin.cookie)).status, 201);
  let person = await call('login', { username: 'persona1', pin: '123456' });
  assert.equal(person.data.user.mustChangePin, true);
  assert.equal((await call('state', undefined, person.cookie)).status, 403);
  person = await call('pin', { currentPin: '123456', pin: '654321' }, person.cookie);
  assert.equal(person.status, 200);
  assert.equal((await call('users', undefined, person.cookie)).status, 403);
  assert.equal((await call('users', { username: 'persona2', pin: '123456' }, person.cookie)).status, 403);
  const save = await call('state', { version: 0, snapshot: state('privado de persona1'), userId: admin.data.user.id }, person.cookie);
  assert.equal(save.status, 200);
  const adminsData = await call('state', undefined, admin.cookie);
  assert.deepEqual(adminsData.data.snapshot.transactions, []);
  const personData = await call('state', undefined, person.cookie);
  assert.equal(personData.data.snapshot.transactions[0].description, 'privado de persona1');
  assert.equal((await call('state', { version: 1, snapshot: { transactions: [{ id: 'bad' }], settings: {} } }, person.cookie)).status, 400);
});

test('two devices cannot overwrite a stale revision, even with simultaneous requests', async t => {
  const { db, call, admin } = await fixture(); t.after(() => db.close());
  const secondDevice = await call('login', { username: 'saeri27', pin: '901827' });
  const initial = await call('state', undefined, admin.cookie);
  const results = await Promise.all([
    call('state', { version: initial.data.version, snapshot: state('celular') }, admin.cookie),
    call('state', { version: initial.data.version, snapshot: state('computadora') }, secondDevice.cookie)
  ]);
  assert.deepEqual(results.map(x => x.status).sort(), [200, 409]);
  const winner = results.find(x => x.status === 200);
  const conflict = results.find(x => x.status === 409);
  assert.deepEqual(conflict.data.current.snapshot, winner.data.snapshot);
  const current = await call('state', undefined, secondDevice.cookie);
  assert.equal(current.data.version, 1);
  assert.deepEqual(current.data.snapshot, winner.data.snapshot);
  assert.equal((await call('state', { version: 1, snapshot: state('edición resuelta') }, secondDevice.cookie)).status, 200);
});

test('admin reset revokes all old sessions and requires a personal PIN', async t => {
  const { db, call, admin } = await fixture(); t.after(() => db.close());
  await call('users', { username: 'persona1', pin: '123456' }, admin.cookie);
  const first = await call('login', { username: 'persona1', pin: '123456' });
  const chosen = await call('pin', { currentPin: '123456', pin: '654321' }, first.cookie);
  const second = await call('login', { username: 'persona1', pin: '654321' });
  assert.equal((await call('session', undefined, first.cookie)).status, 401);
  assert.equal((await call('users', { username: 'persona1', pin: '222222', reset: true }, admin.cookie)).status, 200);
  assert.equal((await call('state', undefined, chosen.cookie)).status, 401);
  assert.equal((await call('state', undefined, second.cookie)).status, 401);
  assert.equal((await call('login', { username: 'persona1', pin: '654321' })).status, 401);
  const reset = await call('login', { username: 'persona1', pin: '222222' });
  assert.equal(reset.data.user.mustChangePin, true);
  assert.equal((await call('state', undefined, reset.cookie)).status, 403);
});

test('wrong PIN attempts are rate-limited and logout invalidates the session', async t => {
  const { db, call, admin } = await fixture(); t.after(() => db.close());
  for (let i = 0; i < 5; i++) assert.equal((await call('login', { username: 'saeri27', pin: '000000' })).status, 401);
  assert.equal((await call('login', { username: 'saeri27', pin: '901827' })).status, 429);
  assert.equal((await call('logout', {}, admin.cookie)).status, 200);
  assert.equal((await call('session', undefined, admin.cookie)).status, 401);
});
