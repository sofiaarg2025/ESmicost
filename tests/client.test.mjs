import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { PGlite } from '@electric-sql/pglite';
import { createApi } from '../netlify/lib/api.mjs';
import { hashToken } from '../netlify/lib/security.mjs';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [await readFile(new URL('../theme.js', import.meta.url), 'utf8'), await readFile(new URL('../cloud.js', import.meta.url), 'utf8'), await readFile(new URL('../extras.js', import.meta.url), 'utf8'), await readFile(new URL('../cards-model.js', import.meta.url), 'utf8'), await readFile(new URL('../cards.js', import.meta.url), 'utf8'), ...[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])];
const origin = 'https://es-finanzas.test';
async function waitFor(condition) {
  for (let i = 0; i < 300; i++) { if (condition()) return; await new Promise(resolve => setTimeout(resolve, 10)); }
  throw new Error('La interfaz no alcanzó el estado esperado.');
}
async function fixture(t) {
  const db = new PGlite();
  await db.exec(await readFile(new URL('../netlify/database/migrations/20261214020000_private_profiles.sql', import.meta.url), 'utf8'));
  const handler = createApi((text, values) => db.query(text, values), { setupHash: hashToken('local-test') });
  const setup = await handler(new Request(origin + '/.netlify/functions/finance?action=setup', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ token: 'local-test', pin: '901827' }) }), { ip: 'local' });
  const initialCookie = setup.headers.get('set-cookie').split(';')[0];
  t.after(() => db.close());
  const windows = [];
  t.after(async () => { for (const window of windows) await window.happyDOM.close(); });
  async function browser({ storage = {}, offline = false } = {}) {
    const window = new Window({ url: origin, settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableIframePageLoading: true, enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true } });
    windows.push(window);
    window.document.write(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ''));
    for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
    let cookie = initialCookie;
    const control = { offline, requests: [], errors: [] };
    window.addEventListener('error', event => { control.errors.push(event.error || event.message); });
    window.confirm = () => true;
    window.alert = message => control.errors.push(message);
    window.scrollTo = () => {};
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; };
    window.fetch = async (url, options = {}) => {
      if (control.offline) throw new TypeError('Test offline');
      control.requests.push({ url, options });
      const response = await handler(new Request(new URL(url, origin).href, { ...options, signal: undefined, headers: { ...options.headers, cookie, ...(options.method === 'POST' ? { origin } : {}) } }), { ip: 'local' });
      const updated = response.headers.get('set-cookie'); if (updated) cookie = updated.split(';')[0];
      return response;
    };
    for (const code of scripts) window.eval(code);
    try { await waitFor(() => !window.document.querySelector('.app').hidden); } catch (error) { throw new Error(JSON.stringify({access:window.document.querySelector('#accessError').textContent,errors:control.errors.map(String),requests:control.requests.map(x=>x.url),html:window.document.querySelector('#accessHelp').textContent})); }
    await new Promise(resolve => setTimeout(resolve, 10));
    return { window, document: window.document, control };
  }
  return { db, browser };
}
function movement(page, description, amount = '125') {
  const { document, window } = page;
  document.querySelector('#addButton').click();
  document.querySelector('#description').value = description;
  document.querySelector('#amount').value = amount;
  document.querySelector('#category').value = 'Otros';
  document.querySelector('#date').value = '2026-12-14';
  const form = document.querySelector('#movementForm');
  form.dispatchEvent(new window.SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: form.querySelector('[type=submit]') }));
}

test('a movement is confirmed in the cloud and appears in another fresh session', async t => {
  const { db, browser } = await fixture(t);
  const first = await browser();
  movement(first, 'Compra desde celular');
  await waitFor(() => first.document.querySelector('#cloudStatus').textContent === 'Guardado en la nube');
  assert.match(first.document.querySelector('#movementRows').textContent, /Compra desde celular/);
  const row = await db.query('SELECT snapshot FROM finance_users WHERE username=$1', ['saeri27']);
  assert.equal(row.rows[0].snapshot.transactions[0].description, 'Compra desde celular');
  const second = await browser();
  assert.match(second.document.querySelector('#movementRows').textContent, /Compra desde celular/);
  assert.equal(second.document.querySelector('#profileName').textContent, 'saeri27');
  assert.deepEqual(first.control.errors, []);
  assert.deepEqual(second.control.errors, []);
});

test('stale device shows both versions and preserves the winning cloud record', async t => {
  const { db, browser } = await fixture(t);
  const first = await browser(), second = await browser();
  movement(first, 'Versión del celular');
  await waitFor(() => first.document.querySelector('#cloudStatus').textContent === 'Guardado en la nube');
  movement(second, 'Borrador de computadora');
  await waitFor(() => second.document.querySelector('#conflictDialog').open);
  assert.match(second.document.querySelector('#draftSummary').textContent, /Borrador de computadora/);
  assert.match(second.document.querySelector('#remoteSummary').textContent, /Versión del celular/);
  assert.equal(second.document.querySelector('#addButton').disabled, true);
  const row = await db.query('SELECT snapshot,version FROM finance_users WHERE username=$1', ['saeri27']);
  assert.equal(row.rows[0].version, 1);
  assert.equal(row.rows[0].snapshot.transactions[0].description, 'Versión del celular');
});

test('offline reload reads the profile cache, blocks edits and leaves legacy originals untouched', async t => {
  const { browser } = await fixture(t);
  const first = await browser();
  movement(first, 'Movimiento persistido');
  await waitFor(() => first.document.querySelector('#cloudStatus').textContent === 'Guardado en la nube');
  const storage = {};
  for (let i = 0; i < first.window.localStorage.length; i++) { const key = first.window.localStorage.key(i); storage[key] = first.window.localStorage.getItem(key); }
  storage['claro-finanzas-v1'] = JSON.stringify([{ id: 'legacy', description: 'Datos originales' }]);
  const offline = await browser({ storage, offline: true });
  assert.match(offline.document.querySelector('#movementRows').textContent, /Movimiento persistido/);
  assert.match(offline.document.querySelector('#cloudStatus').textContent, /Sin conexión/);
  assert.equal(offline.document.querySelector('#addButton').disabled, true);
  assert.equal(offline.document.querySelector('#exportJson').disabled, false);
  assert.equal(offline.control.requests.length, 0);
  assert.equal(offline.window.localStorage.getItem('claro-finanzas-v1'), storage['claro-finanzas-v1']);
});

test('legacy import requires confirmation and does not delete original browser data', async t => {
  const { db, browser } = await fixture(t);
  const legacy = JSON.stringify([{ id: 'legacy', description: 'Movimiento anterior', amount: 50, type: 'expense', category: 'Otros', date: '2026-12-13' }]);
  const page = await browser({ storage: { 'claro-finanzas-v1': legacy } });
  assert.equal(page.document.querySelector('#migrationDialog').open, true);
  let row = await db.query('SELECT snapshot FROM finance_users WHERE username=$1', ['saeri27']);
  assert.equal(row.rows[0].snapshot.transactions.length, 0);
  page.document.querySelector('#confirmMigration').click();
  await waitFor(() => page.document.querySelector('#cloudStatus').textContent === 'Guardado en la nube');
  row = await db.query('SELECT snapshot FROM finance_users WHERE username=$1', ['saeri27']);
  assert.equal(row.rows[0].snapshot.transactions[0].description, 'Movimiento anterior');
  assert.equal(page.window.localStorage.getItem('claro-finanzas-v1'), legacy);
});

test('card purchases do not duplicate expenses; partial payments persist and can be reversed', async t => {
  const { db, browser } = await fixture(t);
  const page=await browser(),d=page.document,w=page.window;
  const submit=selector=>{const form=d.querySelector(selector);form.dispatchEvent(new w.SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:form.querySelector('[type=submit]')}));};
  const saved=()=>waitFor(()=>d.querySelector('#cloudStatus').textContent==='Guardado en la nube');
  d.querySelector('#creditCardName').value='Virtual personal';d.querySelector('#creditCardKind').value='virtual';d.querySelector('#creditCardLast4').value='1234';d.querySelector('#creditCardClose').value='25';d.querySelector('#creditCardDue').value='5';
  submit('#creditCardForm');await saved();
  d.querySelector('#cardPurchaseDescription').value='Compra en tres cuotas';d.querySelector('#cardPurchaseDate').value='2026-12-10';d.querySelector('#cardPurchaseAmount').value='100';d.querySelector('#cardInstallments').value='3';d.querySelector('#cardFirstDue').value='2027-01-05';
  submit('#cardPurchaseForm');await saved();
  let row=(await db.query('SELECT snapshot FROM finance_users WHERE username=$1',['saeri27'])).rows[0].snapshot;
  assert.equal(row.transactions.length,0);assert.equal(row.settings.cardLedger.purchases.length,1);
  d.querySelector('#cardPaymentDate').value='2026-12-14';d.querySelector('#cardPaymentAmount').value='40';
  submit('#cardPaymentForm');await saved();
  row=(await db.query('SELECT snapshot FROM finance_users WHERE username=$1',['saeri27'])).rows[0].snapshot;
  assert.equal(row.transactions.length,1);assert.equal(row.transactions[0].amount,40);assert.equal(row.settings.cardLedger.payments.length,1);
  assert.match(d.querySelector('#expenseValue').textContent,/40/);
  // Saving another feature must not overwrite the card ledger with its older settings object.
  d.querySelector('#budgetAmount').value='500';submit('#budgetForm');await saved();
  const reopened=await browser();
  assert.match(reopened.document.querySelector('#creditCardList').textContent,/Virtual personal/);
  assert.match(reopened.document.querySelector('#cardPendingTotal').textContent,/60/);
  assert.match(reopened.document.querySelector('#expenseValue').textContent,/40/);
  const button=d.querySelector('[data-card-action="remove-payment"]');button.click();await saved();
  row=(await db.query('SELECT snapshot FROM finance_users WHERE username=$1',['saeri27'])).rows[0].snapshot;
  assert.equal(row.transactions.length,0);assert.equal(row.settings.cardLedger.payments.length,0);
  assert.match(d.querySelector('#cardPendingTotal').textContent,/100/);
  assert.deepEqual(page.control.errors,[]);
});
