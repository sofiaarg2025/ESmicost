/* Funciones de ESfp: presupuestos, recurrencias, metas y sincronización. */
(() => {
  'use strict';
  const DATA_KEY = 'claro-finanzas-v1';
  const SETTINGS_KEY = 'claro-settings-v1';
  const SUPABASE_CONFIG_KEY = 'claro-supabase-config-v1';
  const SYNC_DIRTY_KEY = 'claro-sync-dirty-v1';
  const SYNC_REVISION_KEY = 'claro-sync-revision-v1';
  const DEFAULT_EXPENSES = ['Vivienda','Alimentación','Transporte','Salud','Ocio','Compras','Servicios','Educación','Otros'];
  const DEFAULT_INCOMES = ['Salario','Freelance','Inversiones','Ventas','Regalo','Otros'];
  const DEFAULT_TYPES = [{id:'expense',label:'Gasto',nature:'expense',builtIn:true},{id:'income',label:'Ingreso',nature:'income',builtIn:true}];
  const $ = (selector, root=document) => root.querySelector(selector);
  const today = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const monthKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const readJson = (key, fallback) => { try { const v=JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } };
  const getTx = () => { const v=readJson(DATA_KEY,[]); return Array.isArray(v)?v:[]; };
  const defaults = {expenseCategories:DEFAULT_EXPENSES,incomeCategories:DEFAULT_INCOMES,types:DEFAULT_TYPES.map(type=>({...type})),budgets:[],goals:[],recurring:[],descriptions:{}};
  let settings = {...defaults,...readJson(SETTINGS_KEY,{})};
  let supabaseClient=null, currentUser=null, syncTimer=null, syncBusy=false, dirtyGeneration=0;
  settings.types = Array.isArray(settings.types)&&settings.types.length ? settings.types : DEFAULT_TYPES.map(type=>({...type}));
  settings.expenseCategories = Array.isArray(settings.expenseCategories)?settings.expenseCategories:[...DEFAULT_EXPENSES];
  settings.incomeCategories = Array.isArray(settings.incomeCategories)?settings.incomeCategories:[...DEFAULT_INCOMES];
  settings.budgets = Array.isArray(settings.budgets)?settings.budgets:[];
  settings.goals = Array.isArray(settings.goals)?settings.goals:[];
  settings.recurring = Array.isArray(settings.recurring)?settings.recurring:[];
  settings.descriptions = settings.descriptions&&typeof settings.descriptions==='object'?settings.descriptions:{};
  if($('#currency')&&settings.currency){$('#currency').value=settings.currency;$('#currency').dispatchEvent(new Event('change'));}
  const saveSettings = () => {localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));markDirty();};
  function markDirty(){dirtyGeneration++;localStorage.setItem(SYNC_DIRTY_KEY,'1');if(currentUser){$('#syncStatus').textContent='Cambios pendientes. Sincronizando…';clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncCloud(),700);}}
  window.claroMarkSyncDirty=markDirty;
  const labelFor = (nature) => settings.types.find(x=>x.id===nature)?.label || (nature==='income'?'Ingreso':'Gasto');
  const categoriesFor = nature => nature==='income'?settings.incomeCategories:settings.expenseCategories;
  const money = value => { const currency=$('#currency')?.value||'ARS'; try{return new Intl.NumberFormat('es-AR',{style:'currency',currency,maximumFractionDigits:currency==='CLP'?0:2}).format(Number(value)||0)}catch{return `${currency} ${Number(value)||0}`} };
  const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
  const toast = message => { const node=$('#toast'); if(!node)return; node.textContent=message; node.classList.add('show'); setTimeout(()=>node.classList.remove('show'),2400); };

  // Add type aliases to the existing income/expense switch while preserving its accounting behavior.
  const typeSwitch = $('.type-switch');
  if (typeSwitch) {
    const select=document.createElement('select'); select.id='movementTypeAlias'; select.setAttribute('aria-label','Tipo de movimiento'); select.style.cssText='height:38px;width:100%;margin-top:8px;border:1px solid var(--line);border-radius:10px;background:#fff;padding:0 10px;color:#394251;font-size:12px';
    typeSwitch.after(select);
    const typeNature=type=>settings.types.find(x=>x.id===type)?.nature||type;
    const drawTypeSelect=(preferred)=>{select.innerHTML=settings.types.map(t=>`<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('');const candidate=settings.types.find(t=>t.id===preferred)||settings.types.find(t=>t.nature===$('#movementType').value)||settings.types[0];if(candidate){select.value=candidate.id;$('#movementType').value=candidate.nature;}};
    drawTypeSelect();
    select.addEventListener('change',()=>{const t=settings.types.find(x=>x.id===select.value);if(!t)return;const button=$(`.type-switch button[data-type="${t.nature}"]`);if(button)button.click();$('#movementTypeAlias').value=t.id;setTimeout(()=>{select.value=t.id;},0);fillCategorySelect();updateDescriptions();});
    typeSwitch.addEventListener('click',()=>setTimeout(()=>{const t=settings.types.find(x=>x.nature===$('#movementType').value);if(t)select.value=t.id;fillCategorySelect();updateDescriptions();},0));
    window.claroDrawTypeSelect=drawTypeSelect;
  }

  function fillCategorySelect(preferred) {
    const select=$('#category'); if(!select)return;
    const nature=$('#movementType')?.value||'expense';
    const labels=[...new Set(categoriesFor(nature))];
    const current=preferred||select.value;
    if(preferred&&current&&!labels.includes(current))labels.push(current);
    select.innerHTML=labels.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
    if(labels.includes(current))select.value=current;
  }
  function updateDescriptions() {
    const category=$('#category')?.value, nature=$('#movementType')?.value||'expense', list=$('#descriptionSuggestions'); if(!list)return;
    const saved=settings.descriptions[`${nature}:${category}`]||settings.descriptions[category]||[];
    list.innerHTML=saved.map(d=>`<option value="${esc(d)}"></option>`).join('');
  }
  function descriptionFromCategory(){fillCategorySelect($('#category')?.value);updateDescriptions();}
  $('#category')?.addEventListener('change',descriptionFromCategory);
  $('#addButton')?.addEventListener('click',()=>setTimeout(()=>{const type=settings.types.find(t=>t.nature===$('#movementType').value);if(type&&$('#movementTypeAlias'))$('#movementTypeAlias').value=type.id;fillCategorySelect();updateDescriptions();},0));
  $('#movementRows')?.addEventListener('click',e=>{if(e.target.closest('[data-edit]'))setTimeout(()=>{const id=e.target.closest('[data-edit]')?.dataset.edit;const tx=getTx().find(x=>x.id===id);fillCategorySelect(tx?.category);if(tx?.typeLabel&&$('#movementTypeAlias'))$('#movementTypeAlias').value=settings.types.find(t=>t.label===tx.typeLabel)?.id||tx.type;updateDescriptions();$('#movementRepeat').value='none';},0);});
  $('#movementRows')?.addEventListener('click',e=>{if(e.target.closest('[data-delete]'))setTimeout(()=>markDirty(),100);});

  // Let transactions reuse descriptions entered previously for the same category.
  $('#movementForm')?.addEventListener('submit',()=>{
    const submitted={id:$('#movementId')?.value,category:$('#category')?.value,nature:$('#movementType')?.value||'expense',description:$('#description')?.value.trim(),amount:Number($('#amount')?.value),date:$('#date')?.value,repeat:$('#movementRepeat')?.value||'none',alias:$('#movementTypeAlias')?.value};
    setTimeout(()=>{
      const {category,nature,description,repeat,alias}=submitted,descriptionKey=`${nature}:${category}`;
      if(category&&description){const list=settings.descriptions[descriptionKey]||[];if(!list.some(x=>x.toLocaleLowerCase('es')===description.toLocaleLowerCase('es')))settings.descriptions[descriptionKey]=[description,...list].slice(0,30);}
      const type=settings.types.find(x=>x.id===alias),txs=getTx();
      const tx=submitted.id?txs.find(x=>x.id===submitted.id):txs.slice().reverse().find(x=>x.description===description&&x.category===category&&x.date===submitted.date&&Number(x.amount)===submitted.amount);
      if(tx&&type)tx.typeLabel=type.label;
      if(tx)localStorage.setItem(DATA_KEY,JSON.stringify(txs));
      if(tx&&repeat!=='none'&&!submitted.id)settings.recurring.push({id:makeId(),description:tx.description,amount:Number(tx.amount),category:tx.category,type:tx.type,typeLabel:type?.label||labelFor(tx.type),frequency:repeat,nextDate:advanceDate(tx.date,repeat)});
      saveSettings();updateDescriptions();renderFeatures();decorateTypes();
    },0);
  });

  function advanceDate(iso,frequency){const d=new Date(`${iso}T12:00:00`);if(frequency==='weekly')d.setDate(d.getDate()+7);else if(frequency==='yearly')d.setFullYear(d.getFullYear()+1);else{const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));}return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
  function renderBudgets(){const list=$('#budgetList');if(!list)return;const key=monthKey(new Date()),tx=getTx(),budgets=settings.budgets;list.innerHTML=budgets.length?budgets.map((b,i)=>{const spent=tx.filter(t=>t.type==='expense'&&t.category===b.category&&t.date.startsWith(key)).reduce((s,t)=>s+Number(t.amount),0),pct=Math.min(100,Math.round(spent/b.amount*100)),state=pct>=100?'over':pct>=80?'warn':'';return `<div class="feature-item"><div class="feature-top"><div><div class="feature-name">${esc(b.category)}</div><div class="feature-sub">${money(spent)} de ${money(b.amount)} · ${pct}%</div></div><button class="feature-action danger" data-budget-delete="${i}" type="button">Quitar</button></div><div class="progress-track"><div class="progress-fill ${state}" style="width:${pct}%"></div></div></div>`}).join(''):'<div class="feature-empty">Aún no definiste presupuestos para este mes.</div>';const select=$('#budgetCategory');if(select){const old=select.value;select.innerHTML=settings.expenseCategories.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');if(settings.expenseCategories.includes(old))select.value=old;}}
  function renderGoals(){const list=$('#goalList');if(!list)return;list.innerHTML=settings.goals.length?settings.goals.map(g=>{const pct=Math.min(100,Math.round(g.saved/g.target*100));return `<div class="feature-item"><div class="feature-top"><div><div class="feature-name">${esc(g.name)}</div><div class="feature-sub">${money(g.saved)} de ${money(g.target)} · ${pct}%</div></div><div class="table-actions"><button class="feature-action" data-goal-add="${esc(g.id)}" type="button">Sumar</button><button class="feature-action danger" data-goal-delete="${esc(g.id)}" type="button">Quitar</button></div></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div></div>`}).join(''):'<div class="feature-empty">Crea una meta para empezar a seguir tu ahorro.</div>';}
  function renderRecurring(){const list=$('#recurringList');if(!list)return;list.innerHTML=settings.recurring.length?settings.recurring.map(r=>`<div class="feature-item"><div class="feature-top"><div><div class="feature-name">${esc(r.description)} · ${money(r.amount)}</div><div class="feature-sub">${esc(r.typeLabel||labelFor(r.type))} · ${esc(r.category)} · siguiente: ${r.nextDate}</div></div><button class="feature-action danger" data-recurring-delete="${esc(r.id)}" type="button">Quitar</button></div></div>`).join(''):'<div class="feature-empty">No tienes movimientos recurrentes configurados.</div>';const due=settings.recurring.some(r=>r.nextDate<=today());$('#processRecurring').disabled=!due;$('#processRecurring').style.opacity=due?'1':'.55';}
  function renderReports(){const list=$('#reportList');if(!list)return;const now=new Date(),months=[];for(let n=5;n>=0;n--)months.push(new Date(now.getFullYear(),now.getMonth()-n,1));list.innerHTML=months.map(d=>{const key=monthKey(d),tx=getTx().filter(t=>t.date.startsWith(key)),income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+Number(t.amount),0),expense=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+Number(t.amount),0),net=income-expense,label=new Intl.DateTimeFormat('es-AR',{month:'short',year:'numeric'}).format(d).replace('.','');return `<div class="report-row"><span>${esc(label)}</span><span>Ing. ${money(income)} · Gast. ${money(expense)} · <strong>${money(net)}</strong></span></div>`}).join('');}
  function renderTypeAndCategories(){const typeList=$('#typeList');if(typeList)typeList.innerHTML=settings.types.map(t=>`<div class="feature-item"><div class="feature-top"><input aria-label="Nombre del tipo" data-type-label="${esc(t.id)}" value="${esc(t.label)}" maxlength="24" style="height:32px;border:1px solid var(--line);border-radius:8px;padding:0 8px;font-size:11px;min-width:0;flex:1"><span class="category-pill">Como ${t.nature==='income'?'ingreso':'gasto'}</span><button class="feature-action" data-type-save="${esc(t.id)}" type="button">Guardar</button>${t.builtIn?'':`<button class="feature-action danger" data-type-delete="${esc(t.id)}" type="button">×</button>`}</div></div>`).join('');const catList=$('#catalogCategoryList');if(catList){const items=[...settings.expenseCategories.map(label=>({label,nature:'expense'})),...settings.incomeCategories.map(label=>({label,nature:'income'}))];catList.innerHTML=items.map(c=>`<div class="feature-item"><div class="feature-top"><input aria-label="Nombre de categoría" data-category-old="${esc(c.label)}" data-category-nature="${c.nature}" value="${esc(c.label)}" maxlength="30" style="height:32px;border:1px solid var(--line);border-radius:8px;padding:0 8px;font-size:11px;min-width:0;flex:1"><span class="category-pill">${c.nature==='income'?'Ingreso':'Gasto'}</span><button class="feature-action" data-category-save="1" type="button">Guardar</button><button class="feature-action danger" data-category-delete="${esc(c.label)}" data-category-nature="${c.nature}" type="button">×</button></div></div>`).join('');}}
  function renderFeatures(){renderBudgets();renderGoals();renderRecurring();renderReports();renderTypeAndCategories();}
  function decorateTypes(){const rows=$('#movementRows');if(!rows)return;const tx=getTx();rows.querySelectorAll('tr').forEach(row=>{const id=row.querySelector('[data-edit]')?.dataset.edit,record=tx.find(t=>t.id===id),label=record?.typeLabel||labelFor(record?.type);if(record&&row.cells[3]&&row.cells[3].textContent!==label)row.cells[3].textContent=label;});}
  renderFeatures();decorateTypes();
  $('#currency')?.addEventListener('change',()=>{settings.currency=$('#currency').value;saveSettings();renderFeatures();});
  const observer=new MutationObserver(()=>{decorateTypes();});if($('#movementRows'))observer.observe($('#movementRows'),{childList:true,subtree:true});
  $('#budgetForm')?.addEventListener('submit',e=>{e.preventDefault();const category=$('#budgetCategory').value,amount=Number($('#budgetAmount').value);if(amount<=0)return;settings.budgets=settings.budgets.filter(b=>b.category!==category);settings.budgets.push({category,amount});saveSettings();$('#budgetAmount').value='';renderFeatures();toast('Presupuesto mensual guardado');});
  $('#budgetList')?.addEventListener('click',e=>{const b=e.target.closest('[data-budget-delete]');if(!b)return;const i=Number(b.dataset.budgetDelete);settings.budgets.splice(i,1);saveSettings();renderFeatures();});
  $('#goalForm')?.addEventListener('submit',e=>{e.preventDefault();const name=$('#goalName').value.trim(),target=Number($('#goalTarget').value),saved=Number($('#goalSaved').value)||0;if(!name||target<=0)return;settings.goals.push({id:makeId(),name,target,saved:Math.min(target,saved)});saveSettings();e.target.reset();renderFeatures();toast('Meta creada');});
  $('#goalList')?.addEventListener('click',e=>{const add=e.target.closest('[data-goal-add]'),del=e.target.closest('[data-goal-delete]');if(add){const amount=Number(prompt('¿Cuánto quieres sumar a esta meta?'));if(amount>0){const g=settings.goals.find(x=>x.id===add.dataset.goalAdd);g.saved=Number(g.saved)+amount;saveSettings();renderFeatures();}}if(del){settings.goals=settings.goals.filter(g=>g.id!==del.dataset.goalDelete);saveSettings();renderFeatures();}});
  $('#recurringList')?.addEventListener('click',e=>{const del=e.target.closest('[data-recurring-delete]');if(del){settings.recurring=settings.recurring.filter(r=>r.id!==del.dataset.recurringDelete);saveSettings();renderFeatures();}});
  $('#processRecurring')?.addEventListener('click',()=>{let tx=getTx(),count=0;settings.recurring.forEach(r=>{if(r.nextDate<=today()){tx.push({id:makeId(),type:r.type,description:r.description,amount:Number(r.amount),category:r.category,date:r.nextDate,typeLabel:r.typeLabel,recurringId:r.id});r.nextDate=advanceDate(r.nextDate,r.frequency);count++;}});if(count){localStorage.setItem(DATA_KEY,JSON.stringify(tx));saveSettings();location.reload();}else toast('No hay movimientos vencidos');});
  $('#typeForm')?.addEventListener('submit',e=>{e.preventDefault();const label=$('#typeLabel').value.trim(),nature=$('#typeNature').value;if(!label||settings.types.some(t=>t.label.toLocaleLowerCase('es')===label.toLocaleLowerCase('es'))){toast('Ese tipo ya existe');return;}settings.types.push({id:makeId(),label,nature});saveSettings();e.target.reset();window.claroDrawTypeSelect?.();renderFeatures();});
  $('#typeList')?.addEventListener('click',e=>{const save=e.target.closest('[data-type-save]'),del=e.target.closest('[data-type-delete]');if(save){const id=save.dataset.typeSave,field=$(`[data-type-label="${CSS.escape(id)}"]`),type=settings.types.find(t=>t.id===id),label=field?.value.trim();if(!label)return;if(settings.types.some(t=>t.id!==id&&t.label.toLocaleLowerCase('es')===label.toLocaleLowerCase('es'))){toast('Ya existe un tipo con ese nombre');return;}const old=type.label;type.label=label;const txs=getTx();txs.forEach(t=>{if(t.typeLabel===old)t.typeLabel=label;});localStorage.setItem(DATA_KEY,JSON.stringify(txs));saveSettings();window.claroDrawTypeSelect?.(id);renderFeatures();decorateTypes();toast('Tipo actualizado');}if(del){const id=del.dataset.typeDelete,type=settings.types.find(t=>t.id===id);if(type&&confirm(`Eliminar el tipo “${type.label}”? Los movimientos existentes conservarán su etiqueta.`)){settings.types=settings.types.filter(t=>t.id!==id);saveSettings();window.claroDrawTypeSelect?.();renderFeatures();}}});
  $('#catalogCategoryForm')?.addEventListener('submit',e=>{e.preventDefault();const label=$('#catalogCategoryLabel').value.trim(),nature=$('#catalogCategoryNature').value,list=categoriesFor(nature);if(!label||list.some(x=>x.toLocaleLowerCase('es')===label.toLocaleLowerCase('es'))){toast('Esa categoría ya existe');return;}list.push(label);saveSettings();location.reload();});
  $('#catalogCategoryList')?.addEventListener('click',e=>{const save=e.target.closest('[data-category-save]'),del=e.target.closest('[data-category-delete]');if(save){const row=save.closest('.feature-item'),field=row.querySelector('[data-category-old]'),old=field.dataset.categoryOld,newName=field.value.trim(),nature=field.dataset.categoryNature,list=categoriesFor(nature);if(!newName)return;if(list.some(x=>x!==old&&x.toLocaleLowerCase('es')===newName.toLocaleLowerCase('es'))){toast('Ya existe esa categoría');return;}const i=list.indexOf(old);if(i>=0)list[i]=newName;const tx=getTx();tx.forEach(t=>{if(t.type===nature&&t.category===old)t.category=newName;});localStorage.setItem(DATA_KEY,JSON.stringify(tx));if(nature==='expense')settings.budgets.forEach(b=>{if(b.category===old)b.category=newName;});const oldKey=`${nature}:${old}`,newKey=`${nature}:${newName}`;if(settings.descriptions[oldKey]){settings.descriptions[newKey]=[...new Set([...(settings.descriptions[newKey]||[]),...settings.descriptions[oldKey]])];delete settings.descriptions[oldKey];}saveSettings();location.reload();}if(del){const name=del.dataset.categoryDelete,nature=del.dataset.categoryNature;if(!confirm(`Quitar la categoría “${name}” de la lista? Los movimientos anteriores se conservarán.`))return;const list=categoriesFor(nature),i=list.indexOf(name);if(i>=0)list.splice(i,1);saveSettings();location.reload();}});

  // Budgets, goals, user lists and recurrence rules travel with the JSON backup.
  $('#exportJson')?.addEventListener('click',()=>{const payload={app:'ESfp',version:2,exportedAt:new Date().toISOString(),currency:$('#currency')?.value||'ARS',transactions:getTx(),settings};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`esfp-respaldo-${today()}.json`;a.click();URL.revokeObjectURL(url);toast('Respaldo descargado');});
  $('#importJsonButton')?.addEventListener('click',()=>$('#importJsonFile').click());
  $('#importJsonFile')?.addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.transactions)||!data.settings||!confirm('Importar este respaldo reemplazará los movimientos, presupuestos y metas actuales. ¿Continuar?'))return;data.settings.currency=data.currency||data.settings.currency||'ARS';localStorage.setItem(DATA_KEY,JSON.stringify(data.transactions));localStorage.setItem(SETTINGS_KEY,JSON.stringify(data.settings));markDirty();location.reload();}catch{toast('No se pudo leer el respaldo JSON');}finally{e.target.value='';}});

  // Each account owns one cloud snapshot. Row-level security in the companion SQL
  // file makes sure authenticated users can only read and change their own row.
  const SNAPSHOT_TABLE='esfp_snapshots';
  const configForm=$('#supabaseConfigForm'), authForm=$('#supabaseAuthForm');
  const showSyncStatus=message=>{const node=$('#syncStatus');if(node)node.textContent=message;};
  const hasLocalContent=()=>getTx().length>0||JSON.stringify(settings)!==JSON.stringify(defaults);
  const localSnapshot=()=>({transactions:getTx(),settings:{...settings,currency:$('#currency')?.value||settings.currency||'ARS'},currency:$('#currency')?.value||settings.currency||'ARS'});
  const sameSnapshot=(a,b)=>JSON.stringify(a?.transactions||[])===JSON.stringify(b?.transactions||[])&&JSON.stringify(a?.settings||{})===JSON.stringify(b?.settings||{})&&a?.currency===b?.currency;
  function mergeList(remote=[],local=[],key=item=>item.id){const merged=new Map();[...remote,...local].forEach(item=>{if(item&&typeof item==='object')merged.set(key(item),item)});return [...merged.values()];}
  function mergeSnapshots(remoteSnapshot){const local=localSnapshot(),remote=remoteSnapshot||{},remoteSettings=remote.settings||{},mergedSettings={...remoteSettings,...local.settings};for(const key of ['types','budgets','goals','recurring'])mergedSettings[key]=mergeList(remoteSettings[key]||[],local.settings[key]||[],item=>item.id||`${item.label||item.name}:${item.nature||''}`);for(const key of ['expenseCategories','incomeCategories'])mergedSettings[key]=[...new Map([...(remoteSettings[key]||[]),...(local.settings[key]||[])].map(value=>[String(value).toLocaleLowerCase('es'),value])).values()];const descriptions={};for(const source of [remoteSettings.descriptions||{},local.settings.descriptions||{}])for(const [key,values] of Object.entries(source))descriptions[key]=[...new Set([...(descriptions[key]||[]),...(Array.isArray(values)?values:[])])];mergedSettings.descriptions=descriptions;const transactions=mergeList(remote.transactions||[],local.transactions,item=>item.id).sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.id).localeCompare(String(b.id)));return{transactions,settings:mergedSettings,currency:local.currency||remote.currency||'ARS'};}
  async function mergeAndPush(remoteSnapshot,revision){const before=localSnapshot(),merged=mergeSnapshots(remoteSnapshot);settings=merged.settings;settings.currency=merged.currency;if($('#currency'))$('#currency').value=merged.currency;localStorage.setItem(DATA_KEY,JSON.stringify(merged.transactions));localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));if(revision)localStorage.setItem(SYNC_REVISION_KEY,revision);markDirty();showSyncStatus('Combinando movimientos de este dispositivo y Supabase…');await pushSnapshot();if(!sameSnapshot(before,merged))location.reload();}
  function updateAuthControls(){const cfg=readJson(SUPABASE_CONFIG_KEY,{});$('#supabaseUrl').value=cfg.url||'';$('#supabaseAnonKey').value=cfg.key||'';$('#supabaseSignIn').hidden=!cfg.url||Boolean(currentUser);$('#supabaseSignUp').hidden=!cfg.url||Boolean(currentUser);$('#supabaseSignOut').hidden=!currentUser;$('#supabaseEmail').disabled=!cfg.url||Boolean(currentUser);$('#supabasePassword').disabled=!cfg.url||Boolean(currentUser);}
  async function pushSnapshot(){const generation=dirtyGeneration,snapshot=localSnapshot(),stamp=new Date().toISOString();const {data,error}=await supabaseClient.from(SNAPSHOT_TABLE).upsert({user_id:currentUser.id,snapshot,updated_at:stamp},{onConflict:'user_id'}).select('updated_at').single();if(error)throw error;localStorage.setItem(SYNC_REVISION_KEY,data.updated_at||stamp);if(generation!==dirtyGeneration){localStorage.setItem(SYNC_DIRTY_KEY,'1');showSyncStatus('Hay cambios nuevos; terminando de sincronizar…');clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncCloud(),250);return;}localStorage.removeItem(SYNC_DIRTY_KEY);showSyncStatus(`Sincronizado con ${currentUser.email||'tu cuenta'} · ${new Intl.DateTimeFormat('es-AR',{hour:'2-digit',minute:'2-digit'}).format(new Date())}`);}
  function applyRemote(snapshot,revision){const data=snapshot||{},remoteTx=Array.isArray(data.transactions)?data.transactions:[],remoteSettings=data.settings&&typeof data.settings==='object'?data.settings:{...defaults};remoteSettings.currency=data.currency||remoteSettings.currency||'ARS';const before=localSnapshot(),after={transactions:remoteTx,settings:remoteSettings,currency:remoteSettings.currency};localStorage.setItem(DATA_KEY,JSON.stringify(remoteTx));localStorage.setItem(SETTINGS_KEY,JSON.stringify(remoteSettings));localStorage.removeItem(SYNC_DIRTY_KEY);if(revision)localStorage.setItem(SYNC_REVISION_KEY,revision);if(!sameSnapshot(before,after))location.reload();else showSyncStatus(`Actualizado desde Supabase · ${new Intl.DateTimeFormat('es-AR',{hour:'2-digit',minute:'2-digit'}).format(new Date())}`);}
  async function syncCloud(){
    if(!supabaseClient||syncBusy)return;
    if(!currentUser){const {data}=await supabaseClient.auth.getSession();currentUser=data?.session?.user||null;if(!currentUser){showSyncStatus('Conexión configurada. Inicia sesión para activar la sincronización.');updateAuthControls();return;}}
    syncBusy=true;showSyncStatus('Sincronizando…');
    try{
      const {data:row,error}=await supabaseClient.from(SNAPSHOT_TABLE).select('snapshot,updated_at').eq('user_id',currentUser.id).maybeSingle();
      if(error)throw error;
      const dirty=localStorage.getItem(SYNC_DIRTY_KEY)==='1',revision=localStorage.getItem(SYNC_REVISION_KEY);
      if(!row){await pushSnapshot();return;}
      if(!dirty&&!revision&&hasLocalContent()){
        await mergeAndPush(row.snapshot,row.updated_at);return;
      }
      if(dirty){
        if(!revision||revision!==row.updated_at){
          await mergeAndPush(row.snapshot,row.updated_at);return;
        }
        await pushSnapshot();return;
      }
      applyRemote(row.snapshot,row.updated_at);
    }catch(error){showSyncStatus(`No se pudo sincronizar: ${error.message||'revisa la conexión y las políticas SQL'}`);}
    finally{syncBusy=false;}
  }
  function startSupabase(){const cfg=readJson(SUPABASE_CONFIG_KEY,{});if(!cfg.url||!cfg.key){showSyncStatus('Sin configurar. Crea tu proyecto Supabase y pega aquí la URL y la clave pública.');updateAuthControls();return;}if(!window.supabase?.createClient){showSyncStatus('No se pudo cargar Supabase JS. Revisa tu conexión a internet.');return;}try{supabaseClient=window.supabase.createClient(cfg.url,cfg.key);updateAuthControls();supabaseClient.auth.getSession().then(({data,error})=>{if(error)throw error;currentUser=data?.session?.user||null;updateAuthControls();if(currentUser)syncCloud();else showSyncStatus('Conexión lista. Inicia sesión para sincronizar tus datos.');}).catch(error=>showSyncStatus(`Error de autenticación: ${error.message}`));supabaseClient.auth.onAuthStateChange((event,session)=>{currentUser=session?.user||null;updateAuthControls();if(currentUser){showSyncStatus(`Sesión iniciada como ${currentUser.email||'usuario'}.`);setTimeout(()=>syncCloud(),250);}else if(event==='SIGNED_OUT')showSyncStatus('Sesión cerrada. Los datos locales siguen disponibles.');});}catch(error){showSyncStatus(`Configuración inválida: ${error.message}`);}}
  configForm?.addEventListener('submit',e=>{e.preventDefault();const url=$('#supabaseUrl').value.trim().replace(/\/$/,''),key=$('#supabaseAnonKey').value.trim();if(!/^https:\/\//.test(url)||!key){showSyncStatus('Revisa la URL y la clave pública.');return;}localStorage.setItem(SUPABASE_CONFIG_KEY,JSON.stringify({url,key}));location.reload();});
  async function authAction(action){if(!supabaseClient){showSyncStatus('Guarda primero la URL y clave pública de Supabase.');return;}if(!authForm.reportValidity())return;const email=$('#supabaseEmail').value.trim(),password=$('#supabasePassword').value;try{const result=action==='signup'?await supabaseClient.auth.signUp({email,password}):await supabaseClient.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(action==='signup'&&!result.data.session){showSyncStatus('Cuenta creada. Revisa tu correo para confirmar el registro y luego inicia sesión.');return;}currentUser=result.data.session?.user||null;updateAuthControls();if(currentUser)await syncCloud();}catch(error){showSyncStatus(`No se pudo completar la acción: ${error.message}`);}}
  $('#supabaseSignIn')?.addEventListener('click',()=>authAction('signin'));
  $('#supabaseSignUp')?.addEventListener('click',()=>authAction('signup'));
  $('#supabaseSignOut')?.addEventListener('click',async()=>{if(!supabaseClient)return;try{if(localStorage.getItem(SYNC_DIRTY_KEY)==='1')await syncCloud();await supabaseClient.auth.signOut();currentUser=null;updateAuthControls();showSyncStatus('Sesión cerrada. Los datos locales siguen disponibles.');}catch(error){showSyncStatus(`No se pudo cerrar sesión: ${error.message}`);}});
  $('#syncNow')?.addEventListener('click',()=>syncCloud());
  startSupabase();
  window.addEventListener('focus',()=>{if(currentUser)syncCloud();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&currentUser)syncCloud();});
  setInterval(()=>{if(currentUser)syncCloud();},15000);
})();


