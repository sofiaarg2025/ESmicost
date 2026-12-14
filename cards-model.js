/* Calendario y saldos de tarjetas. Todos los cálculos monetarios usan centavos enteros. */
(() => {
  const iso = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const localDate = value => new Date(`${value}T12:00:00`);
  const inMonth = (year, month, day) => { const start = new Date(year, month, 1, 12); return iso(new Date(start.getFullYear(), start.getMonth(), Math.min(day, new Date(start.getFullYear(), start.getMonth()+1, 0).getDate()), 12)); };
  function firstDue(card, purchaseDate) {
    const date = localDate(purchaseDate);
    let closing = inMonth(date.getFullYear(), date.getMonth(), card.closeDay);
    if (purchaseDate > closing) closing = inMonth(date.getFullYear(), date.getMonth()+1, card.closeDay);
    const close = localDate(closing);
    let due = inMonth(close.getFullYear(), close.getMonth(), card.dueDay);
    if (due <= closing) due = inMonth(close.getFullYear(), close.getMonth()+1, card.dueDay);
    return due;
  }
  function installments(purchase) {
    const date = localDate(purchase.firstDue);
    const base = Math.floor(purchase.amountCents / purchase.installments);
    const remainder = purchase.amountCents % purchase.installments;
    return Array.from({length:purchase.installments}, (_, index) => ({
      id: `${purchase.id}:${index+1}`, purchaseId: purchase.id, cardId: purchase.cardId,
      description: purchase.description, number: index+1, count: purchase.installments,
      dueDate: inMonth(date.getFullYear(), date.getMonth()+index, purchase.billingDay),
      amountCents: base + (index < remainder ? 1 : 0), paidCents: 0
    }));
  }
  function calculate(ledger) {
    const rows = (ledger.purchases || []).flatMap(installments).sort((a,b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
    const credits = new Map();
    for (const payment of ledger.payments || []) credits.set(payment.cardId, (credits.get(payment.cardId)||0)+payment.amountCents);
    for (const row of rows) {
      const available = credits.get(row.cardId)||0;
      row.paidCents = Math.min(row.amountCents, available);
      row.pendingCents = row.amountCents-row.paidCents;
      credits.set(row.cardId, available-row.paidCents);
    }
    return rows;
  }
  const pending = (ledger, cardId) => calculate(ledger).filter(row => !cardId || row.cardId===cardId).reduce((sum,row)=>sum+row.pendingCents,0);
  const today = () => iso(new Date());
  function daysBetween(from,to) { const a=localDate(from),b=localDate(to); return Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/86400000); }
  globalThis.CardLedger = {firstDue,installments,calculate,pending,today,daysBetween};
})();
