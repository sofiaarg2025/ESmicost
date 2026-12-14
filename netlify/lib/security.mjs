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
  return JSON.stringify(input).length <= 1000000;
}
