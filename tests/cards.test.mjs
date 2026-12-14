import test from 'node:test';
import assert from 'node:assert/strict';
import '../cards-model.js';
import { validateSnapshot } from '../netlify/lib/security.mjs';
const M=globalThis.CardLedger;
const card={id:'card1',name:'Personal',last4:'1234',kind:'credit',closeDay:25,dueDay:5,archived:false};
const purchase={id:'buy1',cardId:'card1',description:'Compra',date:'2026-12-10',firstDue:'2027-01-05',billingDay:5,amountCents:10000,installments:3};
test('closing date selects the correct statement and handles short months',()=>{
  assert.equal(M.firstDue(card,'2026-12-25'),'2027-01-05');
  assert.equal(M.firstDue(card,'2026-12-26'),'2027-02-05');
  assert.equal(M.firstDue({...card,closeDay:31,dueDay:10},'2028-02-29'),'2028-03-10');
  const rows=M.installments({...purchase,firstDue:'2028-01-31',billingDay:31});
  assert.deepEqual(rows.map(row=>row.dueDate),['2028-01-31','2028-02-29','2028-03-31']);
});
test('installments preserve the exact total and partial payments pay oldest dues first',()=>{
  const ledger={cards:[card],purchases:[purchase],payments:[{id:'pay1',cardId:card.id,amountCents:4000,date:'2027-01-05'}],reminderDays:7};
  const rows=M.calculate(ledger);
  assert.deepEqual(rows.map(row=>row.amountCents),[3334,3333,3333]);
  assert.deepEqual(rows.map(row=>row.paidCents),[3334,666,0]);
  assert.equal(M.pending(ledger,card.id),6000);
  assert.equal(rows.reduce((sum,row)=>sum+row.amountCents,0),10000);
  assert.equal(M.daysBetween('2027-01-01','2027-01-05'),4);
});
test('server rejects overpayments and payments without exactly one matching balance expense',()=>{
  const ledger={cards:[card],purchases:[purchase],payments:[{id:'pay1',cardId:card.id,amountCents:4000,date:'2027-01-05'}],reminderDays:7};
  const tx={id:'tx1',cardId:card.id,cardPaymentId:'pay1',type:'expense',amount:40,date:'2027-01-05',description:'Pago',category:'Tarjetas'};
  const snapshot={settings:{cardLedger:ledger},transactions:[tx]};
  assert.equal(validateSnapshot(snapshot),true);
  assert.equal(validateSnapshot({...snapshot,transactions:[]}),false);
  assert.equal(validateSnapshot({...snapshot,transactions:[{...tx,amount:10}]}),false);
  assert.equal(validateSnapshot({settings:{cardLedger:{...ledger,payments:[{...ledger.payments[0],amountCents:10001}]}},transactions:[{...tx,amount:100.01}]}),false);
  assert.equal(validateSnapshot({settings:{cardLedger:{...ledger,cards:[{...card,last4:'1234567890123456'}]}},transactions:[tx]}),false);
});
