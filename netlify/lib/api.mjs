import { randomUUID } from 'node:crypto';
import { hashPin, checkPin, newToken, hashToken, validPin, validUsername, validateSnapshot } from './security.mjs';

const COOKIE = '__Host-esfin_session';
const cookie = (token, age = 604800) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const cleanUser = user => ({ id: user.id, username: user.username, admin: user.is_admin, mustChangePin: user.must_change_pin });
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const problem = (message, status = 400) => Object.assign(new Error(message), { status });

export function createApi(query, { setupHash, now = () => Date.now() } = {}) {
  async function session(req) {
    const token = req.headers.get('cookie')?.split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const { rows } = await query(`SELECT u.*, s.token_hash FROM finance_sessions s JOIN finance_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at > now() AND s.auth_version=u.auth_version AND NOT u.disabled`, [hashToken(token)]);
    return rows[0] || null;
  }
  async function createSession(user) {
    const token = newToken();
    await query(`INSERT INTO finance_sessions(token_hash,user_id,auth_version,expires_at) VALUES($1,$2,$3,now()+interval '7 days')`, [hashToken(token), user.id, user.auth_version]);
    return json({ user: cleanUser(user) }, 200, { 'Set-Cookie': cookie(token) });
  }
  async function limit(key, max) {
    const window = Math.floor(now() / 900000);
    const { rows } = await query(`INSERT INTO finance_attempts(key,window_id,attempts) VALUES($1,$2,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN finance_attempts.window_id=excluded.window_id THEN finance_attempts.attempts+1 ELSE 1 END,window_id=excluded.window_id RETURNING attempts`, [key, window]);
    if (rows[0].attempts > max) throw problem('Demasiados intentos. Espera hasta 15 minutos y vuelve a intentar.', 429);
  }
  return async function handle(req, context = {}) {
    try {
      const url = new URL(req.url);
      const action = url.searchParams.get('action') || 'session';
      if (!['GET', 'POST'].includes(req.method)) throw problem('Método no permitido.', 405);
      let body = {};
      if (req.method === 'POST') {
        if (req.headers.get('origin') !== url.origin) throw problem('Origen no permitido.', 403);
        if (!req.headers.get('content-type')?.startsWith('application/json')) throw problem('Formato no permitido.', 415);
        const raw = await req.text();
        if (raw.length > 1100000) throw problem('El respaldo es demasiado grande.', 413);
        try { body = JSON.parse(raw); } catch { throw problem('No se pudo leer la solicitud.'); }
        if (!body || Array.isArray(body) || typeof body !== 'object') throw problem('Solicitud inválida.');
      }
      if (action === 'status' && req.method === 'GET') {
        const { rows } = await query('SELECT id FROM finance_users WHERE is_admin LIMIT 1');
        return json({ initialized: rows.length > 0, adminUsername: 'saeri27' });
      }
      if (action === 'setup' && req.method === 'POST') {
        await limit('setup:' + hashToken(context.ip || 'unknown'), 10);
        if (!setupHash || typeof body.token !== 'string' || hashToken(body.token) !== setupHash || !validPin(body.pin)) throw problem('Clave de instalación o PIN inválidos.', 403);
        const pinHash = await hashPin(body.pin);
        const id = randomUUID();
        const result = await query(`INSERT INTO finance_users(id,username,pin_hash,is_admin,must_change_pin) VALUES($1,'saeri27',$2,true,false) ON CONFLICT(username) DO NOTHING RETURNING *`, [id, pinHash]);
        if (!result.rows.length) throw problem('El administrador ya está configurado.', 409);
        return await createSession(result.rows[0]);
      }
      if (action === 'login' && req.method === 'POST') {
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        await limit('ip:' + hashToken(context.ip || 'unknown'), 30);
        await limit('user:' + hashToken(username), 5);
        const { rows } = await query('SELECT * FROM finance_users WHERE username=$1', [username]);
        const user = rows[0];
        const correct = await checkPin(validPin(body.pin) ? body.pin : '', user?.pin_hash);
        if (!user || !correct || user.disabled) throw problem('Usuario o PIN incorrectos.', 401);
        await query('DELETE FROM finance_attempts WHERE key=$1', ['user:' + hashToken(username)]);
        return await createSession(user);
      }
      const user = await session(req);
      if (!user) throw problem('Inicia sesión para continuar.', 401);
      if (action === 'session' && req.method === 'GET') return json({ user: cleanUser(user) });
      if (action === 'logout' && req.method === 'POST') {
        await query('DELETE FROM finance_sessions WHERE token_hash=$1', [user.token_hash]);
        return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
      }
      if (action === 'pin' && req.method === 'POST') {
        await limit('pin:' + user.id, 5);
        if (!validPin(body.pin) || !validPin(body.currentPin) || !await checkPin(body.currentPin, user.pin_hash)) throw problem('Revisa el PIN actual y el nuevo PIN de 6 dígitos.', 403);
        const changed = await query(`WITH changed AS (UPDATE finance_users SET pin_hash=$1,must_change_pin=false,auth_version=auth_version+1 WHERE id=$2 RETURNING *), revoked AS (DELETE FROM finance_sessions WHERE user_id IN (SELECT id FROM changed)) SELECT * FROM changed`, [await hashPin(body.pin), user.id]);
        return await createSession(changed.rows[0]);
      }
      if (user.must_change_pin) throw problem('Debes elegir un PIN personal antes de continuar.', 403);
      if (action === 'users') {
        if (!user.is_admin) throw problem('Solo el administrador puede gestionar perfiles.', 403);
        if (req.method === 'GET') {
          const { rows } = await query('SELECT id,username,is_admin,disabled,must_change_pin FROM finance_users ORDER BY username');
          return json({ users: rows });
        }
        const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
        if (!validUsername(username) || !validPin(body.pin)) throw problem('Usa un usuario de 3 a 32 caracteres y un PIN temporal de 6 dígitos.');
        if (body.reset) {
          if (username === user.username) throw problem('Para tu propio usuario usa Cambiar mi PIN.');
          await query(`WITH changed AS (UPDATE finance_users SET pin_hash=$1,must_change_pin=true,auth_version=auth_version+1 WHERE username=$2 AND NOT is_admin RETURNING id) DELETE FROM finance_sessions WHERE user_id IN (SELECT id FROM changed)`, [await hashPin(body.pin), username]);
          const found = await query('SELECT id FROM finance_users WHERE username=$1 AND NOT is_admin', [username]);
          if (!found.rows.length) throw problem('No se encontró el perfil.', 404);
          return json({ ok: true });
        }
        try {
          await query('INSERT INTO finance_users(id,username,pin_hash) VALUES($1,$2,$3)', [randomUUID(), username, await hashPin(body.pin)]);
        } catch (error) { if (error.code === '23505') throw problem('Ese usuario ya existe.', 409); throw error; }
        return json({ ok: true }, 201);
      }
      if (action === 'state') {
        // Only the authenticated owner is used here; a client cannot select another profile.
        if (req.method === 'GET') {
          const { rows } = await query('SELECT snapshot,version,updated_at FROM finance_users WHERE id=$1', [user.id]);
          return json(rows[0]);
        }
        if (!Number.isSafeInteger(body.version) || body.version < 0 || !validateSnapshot(body.snapshot)) throw problem('Los datos no tienen un formato válido.');
        // Atomic comparison and write: two sessions can never both save the same revision.
        const { rows } = await query(`UPDATE finance_users SET snapshot=$1::jsonb,version=version+1,updated_at=now() WHERE id=$2 AND version=$3 RETURNING snapshot,version,updated_at`, [JSON.stringify(body.snapshot), user.id, body.version]);
        if (!rows.length) {
          const current = await query('SELECT snapshot,version,updated_at FROM finance_users WHERE id=$1', [user.id]);
          return json({ error: 'Los datos cambiaron en otro dispositivo. No se guardó tu borrador.', current: current.rows[0] }, 409);
        }
        return json(rows[0]);
      }
      throw problem('Operación no encontrada.', 404);
    } catch (error) {
      if (!error.status) console.error('finance-api:', error.code || error.name);
      return json({ error: error.status ? error.message : 'No se pudo conectar con el almacenamiento. Tus cambios no se confirmaron.' }, error.status || 503);
    }
  };
}
