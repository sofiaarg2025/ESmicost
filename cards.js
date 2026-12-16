window.cloud.ready.then(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const M = window.CardLedger;
  const KEY = 'claro-settings-v1', TX = 'claro-finanzas-v1';
  const esc = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const id = () => crypto.randomUUID();
  const settings = () => JSON.parse(window.profileStorage.getItem(KEY)||'{}');
  const ledger = () => ({cards:[],purchases:[],payments:[],reminderDays:7,...settings().cardLedger});
  const money = cents => { try { return new Intl.NumberFormat('es-AR',{style:'currency',currency:$('#currency').value}).format(cents/100); } catch { return (cents/100).toFixed(2); } };
  const cents = value => Math.round(Number(value)*100);
  const dateText = value => new Intl.DateTimeFormat('es-AR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(`${value}T12:00:00`));
  const feedback = message => { $('#cardFeedback').textContent = message; };
  const findCard = (data,cardId) => data.cards.find(card=>card.id===cardId);
  const label = card => `${card?.name || 'Tarjeta'} · •••• ${card?.last4 || ''}`;
  let working = false, editingPurchaseId = null;
  async function save(data, transactions) {
    if (working) return false;
    working=true;
    try {
      window.profileStorage.setItem(KEY,JSON.stringify({...settings(),cardLedger:data}));
      if (transactions) window.profileStorage.setItem(TX,JSON.stringify(transactions));
      await window.cloud.flush();
      window.dispatchEvent(new Event('profiledatachange'));
      render(); feedback(''); return true;
    } catch (error) { feedback(error.message); return false; }
    finally { working=false;window.cloud.notify(); }
  }
  function alertMarkup(rows,data,limit=20) {
    const today=M.today();
    const alerts=rows.filter(row=>row.pendingCents>0 && M.daysBetween(today,row.dueDate)<=data.reminderDays);
    const markup=alerts.slice(0,limit).map(row=>{const days=M.daysBetween(today,row.dueDate),card=findCard(data,row.cardId);return `<div class="card-alert ${days<0?'overdue':''}"><strong>${esc(label(card))} · ${money(row.pendingCents)}</strong><p>${days<0?`Vencido hace ${-days} día(s)`:days===0?'Vence hoy':`Vence en ${days} día(s)`} · ${dateText(row.dueDate)} · ${esc(row.description)} · cuota ${row.number}/${row.count}</p></div>`}).join('');
    return markup || '<p class="card-help">No tienes vencimientos pendientes dentro del plazo de aviso.</p>';
  }
  function render() {
    const data=ledger(),rows=M.calculate(data),today=M.today(),month=$('#cardMonth').value||today.slice(0,7);
    const pending=rows.reduce((sum,row)=>sum+row.pendingCents,0);
    $('#cardPendingTotal').textContent=money(pending);
    $('#cardMonthTotal').textContent=money(rows.filter(row=>row.dueDate.startsWith(month)).reduce((sum,row)=>sum+row.pendingCents,0));
    $('#cardOverdueTotal').textContent=money(rows.filter(row=>row.dueDate<today).reduce((sum,row)=>sum+row.pendingCents,0));
    $('#cardAlerts').innerHTML=alertMarkup(rows,data);
    $('#cardHomeAlerts').innerHTML=data.cards.length?alertMarkup(rows,data,3):'<p class="card-help">Registra tus tarjetas para ver aquí los próximos vencimientos.</p>';
    if(document.activeElement!==$('#cardReminderDays'))$('#cardReminderDays').value=data.reminderDays;
    $('#creditCardList').innerHTML=data.cards.length?data.cards.map(card=>`<article class="credit-card-item"><h3>${esc(label(card))}${card.archived?' · Archivada':''}</h3><p>${card.kind==='virtual'?'Virtual':'Crédito'} · Cierre: día ${card.closeDay} · Vencimiento: día ${card.dueDay}</p><p>Saldo pendiente: <strong>${money(M.pending(data,card.id))}</strong></p><div class="table-actions"><button type="button" class="small-button" data-card-action="edit" data-card-id="${esc(card.id)}">Editar</button><button type="button" class="small-button" data-card-action="archive" data-card-id="${esc(card.id)}">${card.archived?'Reactivar':'Archivar'}</button></div></article>`).join(''):'<p class="card-help">Todavía no registraste tarjetas.</p>';
    for(const [selector,includeArchived] of [['#cardPurchaseCard',false],['#cardPaymentCard',true]]) {
      const select=$(selector),old=select.value;
      const currentPurchase=data.purchases.find(purchase=>purchase.id===editingPurchaseId);
      const list=data.cards.filter(card=>includeArchived||!card.archived||card.id===currentPurchase?.cardId);
      select.innerHTML=list.length?list.map(card=>`<option value="${esc(card.id)}">${esc(label(card))}</option>`).join(''):'<option value="">Agrega una tarjeta primero</option>';
      if(list.some(card=>card.id===old))select.value=old;
      if(selector==='#cardPurchaseCard'&&select.value!==old)suggestedDue();
    }
    const monthRows=rows.filter(row=>row.dueDate.startsWith(month));
    $('#cardDueRows').innerHTML=monthRows.length?monthRows.map(row=>`<tr><td>${esc(label(findCard(data,row.cardId)))}</td><td>${esc(row.description)}<br><span class="card-status">Cuota ${row.number}/${row.count}</span></td><td>${dateText(row.dueDate)}</td><td>${money(row.amountCents)}</td><td>${money(row.paidCents)}</td><td>${money(row.pendingCents)}<br><span class="card-status ${row.pendingCents===0?'paid':row.dueDate<today?'overdue':''}">${row.pendingCents===0?'Pagado':row.dueDate<today?'Vencido':row.paidCents?'Pago parcial':'Pendiente'}</span></td></tr>`).join(''):'<tr><td colspan="6">No hay cuotas con vencimiento en este mes.</td></tr>';
    $('#cardPurchaseRows').innerHTML=data.purchases.length?[...data.purchases].sort((a,b)=>b.date.localeCompare(a.date)).map(purchase=>`<tr><td>${esc(label(findCard(data,purchase.cardId)))}</td><td>${esc(purchase.description)}</td><td>${dateText(purchase.date)}</td><td>${money(purchase.amountCents)}</td><td>${purchase.installments===1?'Un pago':`${purchase.installments} cuotas`}<br><span class="card-status">Primer vencimiento: ${dateText(purchase.firstDue)}</span></td><td><button type="button" class="small-button" data-card-action="edit-purchase" data-purchase-id="${esc(purchase.id)}">Editar</button> <button type="button" class="small-button" data-card-action="remove-purchase" data-purchase-id="${esc(purchase.id)}">Quitar compra</button></td></tr>`).join(''):'<tr><td colspan="6">No hay compras registradas.</td></tr>';
    $('#cardPaymentRows').innerHTML=data.payments.length?[...data.payments].sort((a,b)=>b.date.localeCompare(a.date)).map(payment=>`<tr><td>${esc(label(findCard(data,payment.cardId)))}</td><td>${dateText(payment.date)}</td><td>${money(payment.amountCents)}</td><td><button type="button" class="small-button" data-card-action="remove-payment" data-payment-id="${esc(payment.id)}">Anular registro</button></td></tr>`).join(''):'<tr><td colspan="4">No hay pagos registrados.</td></tr>';
    window.cloud.notify();
  }
  function suggestedDue() {
    const card=findCard(ledger(),$('#cardPurchaseCard').value),date=$('#cardPurchaseDate').value;
    if(card&&date)$('#cardFirstDue').value=M.firstDue(card,date);
  }
  $('#creditCardForm').addEventListener('submit',async event=>{
    event.preventDefault();const data=ledger(),existing=$('#creditCardId').value;
    const card={id:existing||id(),name:$('#creditCardName').value.trim(),last4:$('#creditCardLast4').value,kind:$('#creditCardKind').value,closeDay:Number($('#creditCardClose').value),dueDay:Number($('#creditCardDue').value),archived:existing?Boolean(findCard(data,existing)?.archived):false};
    if(!card.name||!/^\d{4}$/.test(card.last4)||![card.closeDay,card.dueDay].every(day=>Number.isInteger(day)&&day>=1&&day<=31))return feedback('Revisa el nombre, los últimos 4 dígitos y los días de cierre y vencimiento.');
    if(existing)data.cards=data.cards.map(value=>value.id===existing?card:value);else data.cards.push(card);
    if(await save(data)){event.target.reset();$('#creditCardId').value='';$('#creditCardSave').textContent='Guardar tarjeta';suggestedDue();}
  });
  $('#creditCardCancel').addEventListener('click',()=>{$('#creditCardForm').reset();$('#creditCardId').value='';$('#creditCardSave').textContent='Guardar tarjeta';});
  $('#cardReminderForm').addEventListener('submit',async event=>{event.preventDefault();const days=Number($('#cardReminderDays').value);if(!Number.isInteger(days)||days<0||days>90)return;const data=ledger();data.reminderDays=days;await save(data);});
  // El mismo formulario sirve para crear y editar compras.
  function resetPurchaseForm() {
    editingPurchaseId=null;
    $('#cardPurchaseForm').reset();
    $('#cardPurchaseDate').value=M.today();
    $('#cardInstallments').value='1';
    $('#cardPurchaseHeading').textContent='Registrar compra';
    $('#cardPurchaseSubmit').textContent='Agregar compra';
    $('#cardPurchaseCancel').hidden=true;
    $('#cardPurchaseEditNotice').hidden=true;
    for(const selector of ['#cardPurchaseCard','#cardPurchaseDate','#cardPurchaseAmount','#cardInstallments','#cardFirstDue']) $(selector).disabled=false;
    render();
    suggestedDue();
  }
  function editPurchase(data,purchaseId) {
    const purchase=data.purchases.find(item=>item.id===purchaseId);
    if(!purchase)return;
    editingPurchaseId=purchase.id;
    const paid=M.calculate(data).some(row=>row.purchaseId===purchase.id&&row.paidCents>0);
    render();
    $('#cardPurchaseCard').value=purchase.cardId;
    $('#cardPurchaseDescription').value=purchase.description;
    $('#cardPurchaseDate').value=purchase.date;
    $('#cardPurchaseAmount').value=(purchase.amountCents/100).toFixed(2);
    $('#cardInstallments').value=purchase.installments;
    $('#cardFirstDue').value=purchase.firstDue;
    $('#cardPurchaseHeading').textContent='Editar compra';
    $('#cardPurchaseSubmit').textContent='Guardar cambios';
    $('#cardPurchaseCancel').hidden=false;
    $('#cardPurchaseEditNotice').hidden=!paid;
    for(const selector of ['#cardPurchaseCard','#cardPurchaseDate','#cardPurchaseAmount','#cardInstallments','#cardFirstDue']) $(selector).disabled=paid;
    $('#cardPurchaseForm').scrollIntoView({behavior:'smooth',block:'center'});
    $('#cardPurchaseDescription').focus({preventScroll:true});
  }
  $('#cardPurchaseCancel').addEventListener('click',resetPurchaseForm);
  $('#cardPurchaseForm').addEventListener('submit',async event=>{
    event.preventDefault();const data=ledger(),card=findCard(data,$('#cardPurchaseCard').value),amount=cents($('#cardPurchaseAmount').value),count=Number($('#cardInstallments').value),first=$('#cardFirstDue').value,date=$('#cardPurchaseDate').value;
    const existing=data.purchases.find(purchase=>purchase.id===editingPurchaseId);
    if(editingPurchaseId&&!existing)return feedback('La compra ya no está disponible. Cancela la edición y vuelve a intentarlo.');
    if(!card||(card.archived&&existing?.cardId!==card.id))return feedback('Selecciona una tarjeta activa.');
    const description=$('#cardPurchaseDescription').value.trim();
    if(!description)return feedback('Escribe una descripción de la compra.');
    if(!Number.isSafeInteger(amount)||amount<=0||!Number.isInteger(count)||count<1||count>120||amount<count||!first||!date||first<date)return feedback('Revisa el importe total, las cuotas y el primer vencimiento. Cada cuota debe ser al menos de un centavo.');
    const financialChange=existing&&(existing.cardId!==card.id||existing.date!==date||existing.amountCents!==amount||existing.installments!==count||existing.firstDue!==first);
    const before=M.calculate(data);
    if(financialChange&&before.some(row=>row.purchaseId===existing.id&&row.paidCents>0))return feedback('Esta compra tiene pagos aplicados. Anula primero los registros de pago correspondientes para cambiar sus datos financieros.');
    const purchase={...existing,id:existing?.id||id(),cardId:card.id,description,date,amountCents:amount,installments:count,firstDue:first,billingDay:existing?.firstDue===first?existing.billingDay:first===M.firstDue(card,date)?card.dueDay:Number(first.slice(8,10))};
    if(existing)data.purchases=data.purchases.map(item=>item.id===existing.id?purchase:item);
    else data.purchases.push(purchase);
    if(financialChange) {
      const after=new Map(M.calculate(data).map(row=>[row.id,row.paidCents]));
      if(before.some(row=>row.paidCents>0&&after.get(row.id)!==row.paidCents))return feedback('El cambio alteraría pagos ya aplicados. Revisa los registros de pago antes de modificar el plan.');
    }
    if(await save(data))resetPurchaseForm();
  });
  $('#cardPaymentForm').addEventListener('submit',async event=>{
    event.preventDefault();const data=ledger(),card=findCard(data,$('#cardPaymentCard').value),amount=cents($('#cardPaymentAmount').value),date=$('#cardPaymentDate').value;
    if(!card||!Number.isSafeInteger(amount)||amount<=0||amount>M.pending(data,card?.id)||!date)return feedback('El pago debe ser mayor que cero y no superar el saldo pendiente de la tarjeta.');
    const payment={id:id(),cardId:card.id,amountCents:amount,date};data.payments.push(payment);
    const transactions=JSON.parse(window.profileStorage.getItem(TX)||'[]');
    transactions.push({id:`card-payment-${payment.id}`,type:'expense',description:`Pago tarjeta ${card.name}`,category:'Tarjetas',amount:amount/100,date,cardPaymentId:payment.id,cardId:card.id});
    if(await save(data,transactions)){event.target.reset();$('#cardPaymentDate').value=M.today();}
  });
  $('#cardUseBalance').addEventListener('click',()=>{$('#cardPaymentAmount').value=(M.pending(ledger(),$('#cardPaymentCard').value)/100).toFixed(2);});
  $('#cardsSection').addEventListener('click',async event=>{
    const button=event.target.closest('[data-card-action]');if(!button)return;
    const data=ledger(),action=button.dataset.cardAction;
    if(action==='edit'){
      const card=findCard(data,button.dataset.cardId);$('#creditCardId').value=card.id;$('#creditCardName').value=card.name;$('#creditCardLast4').value=card.last4;$('#creditCardKind').value=card.kind;$('#creditCardClose').value=card.closeDay;$('#creditCardDue').value=card.dueDay;$('#creditCardSave').textContent='Guardar cambios';$('#creditCardName').focus();return;
    }
    if(action==='archive'){const card=findCard(data,button.dataset.cardId);card.archived=!card.archived;await save(data);return;}
    if(action==='edit-purchase'){feedback('');editPurchase(data,button.dataset.purchaseId);return;}
    if(action==='remove-purchase'){
      const purchaseId=button.dataset.purchaseId;
      if(M.calculate(data).some(row=>row.purchaseId===purchaseId&&row.paidCents>0))return feedback('Esta compra tiene pagos aplicados. Anula primero los registros de pago que correspondan.');
      if(!confirm('¿Quitar esta compra y sus cuotas pendientes?'))return;
      data.purchases=data.purchases.filter(purchase=>purchase.id!==purchaseId);if(await save(data)&&editingPurchaseId===purchaseId)resetPurchaseForm();return;
    }
    if(action==='remove-payment'){
      if(!confirm('¿Anular este registro de pago? Se volverá a sumar al saldo pendiente y se quitará el gasto asociado del balance. Esto no anula un pago real en tu banco.'))return;
      const paymentId=button.dataset.paymentId;data.payments=data.payments.filter(payment=>payment.id!==paymentId);
      const transactions=JSON.parse(window.profileStorage.getItem(TX)||'[]').filter(tx=>tx.cardPaymentId!==paymentId);
      await save(data,transactions);
    }
  });
  $('#cardMonth').value=M.today().slice(0,7);$('#cardPurchaseDate').value=M.today();$('#cardPaymentDate').value=M.today();
  $('#cardMonth').addEventListener('change',render);
  $('#cardPurchaseCard').addEventListener('change',suggestedDue);$('#cardPurchaseDate').addEventListener('change',suggestedDue);
  $('#cardHomeOpen').addEventListener('click',()=>document.querySelector('.nav-link[data-section="cardsSection"]').click());
  $('#currency').addEventListener('change',render);
  window.addEventListener('profiledatachange',render);
  render();suggestedDue();
});
