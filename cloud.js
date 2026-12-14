/* Perfiles privados: el servidor es la fuente de datos; el navegador conserva solo una copia. */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const clone = value => JSON.parse(JSON.stringify(value));
  const EMPTY = { transactions: [], settings: {} };
  const DATA = 'claro-finanzas-v1', SETTINGS = 'claro-settings-v1';
  const ACTIVE = 'esfin-active-profile-v1';
  let user, current, draft, timer, saving, blocked = false, online = false;
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  const cacheKey = id => `esfin-cache-v1:${id}`;
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const status = (message, state = '') => { $('#cloudStatus').textContent = message; $('#profileBar').dataset.state = state; };
  const download = (snapshot, prefix = 'borrador') => {
    const data = { app: 'ES-finanzas', version: 2, exportedAt: new Date().toISOString(), ...snapshot, currency: snapshot.settings.currency || 'ARS' };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `es-finanzas-${prefix}-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url);
  };
  async function api(action, body) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const response = await fetch(`/.netlify/functions/finance?action=${action}`, {
        method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || 'No se pudo completar la operación.'), { status: response.status, data });
      return data;
    } finally { clearTimeout(timeout); }
  }
  function cache() {
    try {
      localStorage.setItem(cacheKey(user.id), JSON.stringify(current));
      localStorage.setItem(ACTIVE, JSON.stringify({ user, expires: Date.now() + 7 * 86400000 }));
    } catch { status('Guardado en la nube. No se pudo conservar la copia sin conexión.', 'saved'); }
  }
  function enableWrites() {
    const disabled = !online || blocked || Boolean(saving);
    for (const node of document.querySelectorAll('#addButton,#resetButton,#currency,#processRecurring,[data-edit],[data-delete],[data-budget-delete],[data-goal-add],[data-goal-delete],[data-recurring-delete],[data-type-save],[data-type-delete],[data-category-save],[data-category-delete],.app form button,.app form input,.app form select,#movementForm input,#movementForm select,#movementForm button[type="submit"],#importJsonButton,[data-card-action],#cardUseBalance,#creditCardCancel')) node.disabled = disabled;
    $('#refreshCloud').disabled = Boolean(saving) || blocked;
  }
  function loaded(snapshot) {
    return { transactions: snapshot?.transactions || [], settings: snapshot?.settings || {} };
  }
  async function enter(profile, state, connected) {
    user = profile; current = { ...state, snapshot: loaded(state.snapshot) }; draft = clone(current.snapshot); online = connected;
    $('#profileName').textContent = user.username;
    $('#adminButton').hidden = !user.admin;
    $('#accessScreen').hidden = true;
    $('.app').hidden = false;
    $('#profileBar').hidden = false;
    status(connected ? 'Datos actualizados desde la nube' : 'Sin conexión: consulta la última copia descargada. No puedes guardar.', connected ? 'saved' : 'offline');
    if (connected) cache();
    resolveReady();
    setTimeout(enableWrites, 0);
    if (connected && legacyExists() && !read(`esfin-migrated:${user.id}`)) $('#migrationDialog').showModal();
  }
  async function afterLogin(profile) {
    if (profile.mustChangePin) {
      user = profile;
      $('#accessScreen').hidden = true;
      $('#pinDialog').showModal();
      $('#pinCancel').hidden = true;
      return;
    }
    const state = await api('state');
    await enter(profile, state, true);
  }
  async function start() {
    try {
      const auth = await api('session');
      await afterLogin(auth.user);
    } catch (error) {
      if (error.status === 401) {
        // Never fall back to private cached data after an explicit server rejection.
        localStorage.removeItem(ACTIVE);
        try {
          const state = await api('status');
          $('#setupForm').hidden = state.initialized;
          $('#loginForm').hidden = !state.initialized;
          $('#accessHelp').textContent = state.initialized ? 'Ingresa con tu usuario y PIN de 6 dígitos.' : 'Activa saeri27 con la clave de instalación privada y elige tu PIN.';
        } catch { $('#accessError').textContent = 'No se pudo consultar el servidor. Vuelve a intentar con conexión.'; }
      } else {
        const active = read(ACTIVE), cached = active && read(cacheKey(active.user.id));
        if (active?.expires > Date.now() && cached && !active.user.mustChangePin) await enter(active.user, cached, false);
        else $('#accessError').textContent = 'No se pudo conectar. Necesitas conexión para iniciar sesión por primera vez.';
      }
    }
  }
  async function refresh() {
    if (!user || saving || blocked || timer) return;
    // Keep the exact revision from when the edit was opened. Do not replace its base underneath it.
    if (document.querySelector('dialog[open]') || document.activeElement?.matches('.app input,.app select')) return;
    try {
      const state = await api('state'); online = true;
      if (state.version !== current.version) { location.reload(); return; }
      status('Datos actualizados desde la nube', 'saved'); cache();
    } catch (error) {
      online = false;
      status(error.status === 401 ? 'La sesión venció. Cierra sesión y vuelve a ingresar.' : 'Sin conexión con la nube: solo consulta.', 'offline');
    }
    enableWrites();
  }
  function conflictSummary(snapshot) {
    const txs = snapshot.transactions.map(tx => `${tx.date} · ${tx.description} · ${tx.type === 'income' ? 'Ingreso' : 'Gasto'} · ${tx.category} · ${tx.amount}`);
    return `${txs.length} movimientos\n\n${txs.join('\n') || 'Sin movimientos'}\n\nPresupuestos: ${snapshot.settings.budgets?.length || 0}\nMetas: ${snapshot.settings.goals?.length || 0}\nRecurrencias: ${snapshot.settings.recurring?.length || 0}\nTarjetas: ${snapshot.settings.cardLedger?.cards?.length || 0}\nCompras de tarjeta: ${snapshot.settings.cardLedger?.purchases?.length || 0}\nPagos de tarjeta: ${snapshot.settings.cardLedger?.payments?.length || 0}`;
  }
  function showConflict(error) {
    blocked = true;
    $('#conflictTitle').textContent = error.status === 409 ? 'Los datos cambiaron en otro dispositivo' : 'No se confirmó el guardado';
    $('#conflictMessage').textContent = error.status === 409 ? 'Tu borrador no reemplazó los datos de la nube. Descárgalo y compara las versiones antes de volver a editar. La protección también se aplica si cambió otra parte de tu perfil.' : 'Conservamos tu borrador en esta pantalla. Descárgalo antes de actualizar. Si se cortó la conexión, el servidor podría haber recibido el guardado; consulta la nube antes de repetirlo.';
    $('#draftSummary').textContent = conflictSummary(draft);
    $('#draftDetails').textContent = JSON.stringify(draft, null, 2);
    $('#remoteSummary').textContent = error.data?.current ? conflictSummary(error.data.current.snapshot) : 'No se pudo consultar la versión actual.';
    $('#remoteDetails').textContent = error.data?.current ? JSON.stringify(error.data.current.snapshot, null, 2) : '';
    $('#conflictDialog').showModal();
    status('Guardado detenido. Revisa el aviso y conserva tu borrador.', 'error');
    enableWrites();
  }
  async function flush() {
    if (saving) return saving;
    if (timer) { clearTimeout(timer); timer = null; }
    if (blocked) throw new Error('Hay un guardado pendiente de resolver.');
    if (JSON.stringify(draft) === JSON.stringify(current.snapshot)) return;
    if (!online) throw new Error('Necesitas conexión para guardar.');
    const payload = clone(draft);
    status('Guardando en la nube…');
    saving = api('state', { version: current.version, snapshot: payload }).then(state => {
      current = state; draft = clone(state.snapshot); cache(); status('Guardado en la nube', 'saved');
    }).catch(error => { showConflict(error); throw error; }).finally(() => { saving = null; enableWrites(); });
    enableWrites();
    return saving;
  }
  function schedule() {
    if (timer) clearTimeout(timer);
    status('Cambios pendientes de confirmar en la nube…');
    timer = setTimeout(() => { timer = null; flush().catch(() => {}); }, 80);
  }
  window.profileStorage = {
    getItem(key) { return JSON.stringify(key === DATA ? draft?.transactions || [] : draft?.settings || {}); },
    setItem(key, value) {
      if (!online || blocked) throw new Error('No se puede guardar en este momento.');
      if (saving) throw new Error('Espera a que termine el guardado.');
      if (key === DATA) draft.transactions = JSON.parse(value);
      else if (key === SETTINGS) draft.settings = JSON.parse(value);
      else throw new Error('Dato no reconocido.');
      schedule();
    }
  };
  window.cloud = {
    ready, flush,
    async reload() { try { await flush(); location.reload(); } catch { /* The conflict dialog preserves the draft. */ } },
    async reset() {
      if (!online || blocked) return;
      if (!confirm('¿Vaciar todos los movimientos, listas, presupuestos y metas de este perfil en la nube? Primero descarga un respaldo si quieres conservarlos.')) return;
      draft = clone(EMPTY); await window.cloud.reload();
    },
    notify: enableWrites
  };
  // Block mutating handlers before they run. Queries, navigation and exports remain available offline.
  const mutating = target => target.closest('#addButton,#resetButton,#processRecurring,#importJsonButton,[data-card-action],#cardUseBalance,#creditCardCancel,[data-edit],[data-delete],[data-budget-delete],[data-goal-add],[data-goal-delete],[data-recurring-delete],[data-type-save],[data-type-delete],[data-category-save],[data-category-delete]');
  document.addEventListener('click', event => { if (mutating(event.target) && (!online || blocked || saving || timer)) { event.preventDefault(); event.stopImmediatePropagation(); status('Espera al guardado o recupera la conexión para editar.', 'offline'); } }, true);
  document.addEventListener('submit', event => { if (event.target.matches('.app form,#movementForm') && (!online || blocked || saving || timer)) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  $('#loginForm').addEventListener('submit', async event => {
    event.preventDefault(); $('#accessError').textContent = ''; const button = event.submitter; button.disabled = true;
    try { const auth = await api('login', { username: $('#loginUsername').value, pin: $('#loginPin').value }); $('#loginPin').value = ''; await afterLogin(auth.user); }
    catch (error) { $('#accessError').textContent = error.status ? error.message : 'No se pudo conectar. Vuelve a intentar.'; }
    finally { button.disabled = false; }
  });
  $('#setupForm').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.submitter; button.disabled = true; $('#accessError').textContent = '';
    try {
      if ($('#setupPin').value !== $('#setupPinConfirm').value) throw new Error('Los PIN no coinciden.');
      const auth = await api('setup', { token: $('#setupToken').value.trim(), pin: $('#setupPin').value });
      event.target.reset(); await afterLogin(auth.user);
    } catch (error) { $('#accessError').textContent = error.message; }
    finally { button.disabled = false; }
  });
  $('#logoutButton').addEventListener('click', async () => {
    if (saving || timer || blocked) { alert('Resuelve el guardado y conserva tu borrador antes de cerrar sesión.'); return; }
    try { await api('logout', {}); localStorage.removeItem(ACTIVE); localStorage.removeItem(cacheKey(user.id)); location.reload(); }
    catch { alert('Conéctate para cerrar la sesión del servidor.'); }
  });
  $('#refreshCloud').addEventListener('click', refresh);
  $('#downloadDraft').addEventListener('click', () => download(draft));
  $('#loadRemote').addEventListener('click', () => { if (confirm('¿Descartar el borrador de esta pantalla y abrir los datos de la nube? Descárgalo antes si quieres conservarlo.')) { blocked = false; location.reload(); } });
  $('#conflictDialog').addEventListener('cancel', event => event.preventDefault());
  $('#pinDialog').addEventListener('cancel', event => { if (user?.mustChangePin) event.preventDefault(); });
  function legacyExists() {
    const tx = read(DATA), settings = read(SETTINGS);
    return (Array.isArray(tx) && tx.length > 0) || (settings && Object.keys(settings).length > 0);
  }
  $('#legacyImportButton').addEventListener('click', () => { if (!online || blocked) return; $('#migrationDialog').showModal(); });
  $('#skipMigration').addEventListener('click', () => { localStorage.setItem(`esfin-migrated:${user.id}`, 'true'); $('#migrationDialog').close(); });
  $('#confirmMigration').addEventListener('click', async () => {
    if (!online || blocked) return;
    const oldTx = read(DATA) || [], oldSettings = read(SETTINGS) || {};
    if (!Array.isArray(oldTx)) { alert('Los datos locales no tienen un formato válido.'); return; }
    const map = new Map(draft.transactions.map(tx => [tx.id, tx]));
    for (const tx of oldTx) {
      if (!map.has(tx.id)) map.set(tx.id, tx);
      else if (JSON.stringify(map.get(tx.id)) !== JSON.stringify(tx)) map.set(crypto.randomUUID(), { ...tx, id: crypto.randomUUID() });
    }
    const merged = { ...draft.settings };
    for (const key of ['expenseCategories', 'incomeCategories']) merged[key] = [...new Set([...(merged[key] || []), ...(oldSettings[key] || [])])];
    if(oldSettings.cardLedger&&!merged.cardLedger)merged.cardLedger=oldSettings.cardLedger;
    for (const key of ['types', 'budgets', 'goals', 'recurring']) {
      const list = [...(merged[key] || [])];
      for (const item of oldSettings[key] || []) if (!list.some(x => JSON.stringify(x) === JSON.stringify(item))) list.push(item);
      merged[key] = list;
    }
    merged.descriptions = { ...oldSettings.descriptions, ...merged.descriptions };
    merged.currency ||= oldSettings.currency || 'ARS';
    draft = { transactions: [...map.values()].map(tx => ({ ...tx, amount: Number(tx.amount) })), settings: merged };
    $('#migrationDialog').close();
    try { await flush(); localStorage.setItem(`esfin-migrated:${user.id}`, 'true'); location.reload(); } catch { /* Preserve local originals and show conflict. */ }
  });
  $('#pinButton').addEventListener('click', () => { $('#pinFeedback').textContent = ''; $('#pinDialog').showModal(); });
  $('#pinCancel').addEventListener('click', () => $('#pinDialog').close());
  $('#pinForm').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.submitter; button.disabled = true; $('#pinFeedback').textContent = '';
    try {
      if ($('#newPin').value !== $('#confirmPin').value) throw new Error('Los PIN no coinciden.');
      const auth = await api('pin', { currentPin: $('#currentPin').value, pin: $('#newPin').value });
      event.target.reset(); $('#pinDialog').close(); location.reload();
    } catch (error) { $('#pinFeedback').textContent = error.message; } finally { button.disabled = false; }
  });
  async function users() {
    const data = await api('users'); $('#adminUserList').replaceChildren();
    for (const profile of data.users) { const li = document.createElement('li'); li.textContent = `${profile.username}${profile.is_admin ? ' · Administrador' : ''}${profile.must_change_pin ? ' · Debe elegir su PIN' : ''}`; $('#adminUserList').append(li); }
  }
  $('#adminButton').addEventListener('click', async () => { $('#adminDialog').showModal(); try { await users(); } catch (error) { $('#adminFeedback').textContent = error.message; } });
  $('#adminClose').addEventListener('click', () => $('#adminDialog').close());
  $('#adminForm').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.submitter; button.disabled = true; $('#adminFeedback').textContent = '';
    try {
      await api('users', { username: $('#newUsername').value, pin: $('#temporaryPin').value, reset: $('#resetProfilePin').checked });
      event.target.reset(); $('#adminFeedback').textContent = 'Perfil actualizado. Entrega el PIN temporal de forma privada; deberá elegir uno nuevo al ingresar.'; await users();
    } catch (error) { $('#adminFeedback').textContent = error.message; } finally { button.disabled = false; }
  });
  window.addEventListener('offline', () => { online = false; status('Sin conexión: solo consulta. Los cambios requieren conexión.', 'offline'); enableWrites(); });
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('beforeunload', event => { if (timer || saving || blocked) { event.preventDefault(); event.returnValue = ''; } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  start();
})();
