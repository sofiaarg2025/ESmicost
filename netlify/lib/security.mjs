import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
export const hashToken = value => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export const validUsername = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(value);
export const validPin = value => typeof value === 'string' && /^\d{6}$/.test(value);
export async function hashPin(pin) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(pin, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `${salt}:${derived.toString('hex')}`;
}
export async function checkPin(pin, saved) {
  const [salt, hex] = (saved || '00000000000000000000000000000000:' + '00'.repeat(64)).split(':');
  const derived = await scrypt(pin, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const expected = Buffer.from(hex, 'hex');
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}
export function validateSnapshot(input) {
  if (!input || !Array.isArray(input.transactions) || input.transactions.length > 10000 || !input.settings || Array.isArray(input.settings) || typeof input.settings !== 'object') return false;
  const ids = new Set();
  for (const tx of input.transactions) {
    if (!tx || typeof tx.id !== 'string' || tx.id.length > 120 || ids.has(tx.id) || !['income', 'expense'].includes(tx.type) || !Number.isFinite(tx.amount) || tx.amount <= 0 || tx.amount > 1e14 || typeof tx.description !== 'string' || tx.description.length > 500 || typeof tx.category !== 'string' || tx.category.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) return false;
    ids.add(tx.id);
  }
  const settings = input.settings;
  for (const key of ['types', 'budgets', 'goals', 'recurring']) {
    if (settings[key] !== undefined && (!Array.isArray(settings[key]) || settings[key].length > 1000 || settings[key].some(x => !x || typeof x !== 'object' || Array.isArray(x)))) return false;
  }
  for (const key of ['expenseCategories', 'incomeCategories']) {
    if (settings[key] !== undefined && (!Array.isArray(settings[key]) || settings[key].length > 1000 || settings[key].some(x => typeof x !== 'string' || x.length > 100))) return false;
  }
  if (settings.descriptions !== undefined && (!settings.descriptions || Array.isArray(settings.descriptions) || typeof settings.descriptions !== 'object' || Object.values(settings.descriptions).some(x => !Array.isArray(x) || x.some(v => typeof v !== 'string')))) return false;
  if (settings.cardLedger !== undefined && !validateCardLedger(settings.cardLedger, input.transactions)) return false;
  return JSON.stringify(input).length <= 1000000;
}

function validateCardLedger(ledger, transactions) {
  if (!ledger || !['cards','purchases','payments'].every(key=>Array.isArray(ledger[key])&&ledger[key].length<=1000) || !Number.isInteger(ledger.reminderDays) || ledger.reminderDays<0 || ledger.reminderDays>90) return false;
  const unique = values => values.every(value=>value&&typeof value.id==='string'&&value.id.length>0&&value.id.length<=120)&&new Set(values.map(value=>value.id)).size===values.length;
  if (![ledger.cards,ledger.purchases,ledger.payments].every(unique)) return false;
  const day = value => Number.isInteger(value)&&value>=1&&value<=31;
  const date = value => typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
  const amount = value => Number.isSafeInteger(value)&&value>0&&value<=1000000000000;
  const cards = new Set(ledger.cards.map(card=>card.id));
  for (const card of ledger.cards) if (typeof card.name!=='string'||!card.name.trim()||card.name.length>60||!/^\d{4}$/.test(card.last4)||!['credit','virtual'].includes(card.kind)||!day(card.closeDay)||!day(card.dueDay)||typeof card.archived!=='boolean') return false;
  const bought=new Map(),paid=new Map();
  for (const purchase of ledger.purchases) {
    if (!cards.has(purchase.cardId)||typeof purchase.description!=='string'||!purchase.description.trim()||purchase.description.length>120||!date(purchase.date)||!date(purchase.firstDue)||purchase.firstDue<purchase.date||!amount(purchase.amountCents)||!Number.isInteger(purchase.installments)||purchase.installments<1||purchase.installments>120||purchase.amountCents<purchase.installments||!day(purchase.billingDay)) return false;
    bought.set(purchase.cardId,(bought.get(purchase.cardId)||0)+purchase.amountCents);
  }
  for (const payment of ledger.payments) {
    if (!cards.has(payment.cardId)||!date(payment.date)||!amount(payment.amountCents)) return false;
    paid.set(payment.cardId,(paid.get(payment.cardId)||0)+payment.amountCents);
    const matches=transactions.filter(tx=>tx.cardPaymentId===payment.id);
    if(matches.length!==1||matches[0].type!=='expense'||matches[0].cardId!==payment.cardId||matches[0].date!==payment.date||Math.round(matches[0].amount*100)!==payment.amountCents) return false;
  }
  if(transactions.some(tx=>tx.cardPaymentId&&!ledger.payments.some(payment=>payment.id===tx.cardPaymentId))) return false;
  for(const [cardId,total] of paid)if(total>(bought.get(cardId)||0))return false;
  return true;
}
