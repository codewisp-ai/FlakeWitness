import assert from 'node:assert/strict';

export const tests = {
  loadRates(ctx) { ctx.rate = 0.08; },
  validateCurrency() { assert.match(process.env.CURRENCY ?? 'USD', /^[A-Z]{3}$/); },
  formatAmount() { assert.equal((12).toFixed(2), '12.00'); },
  checkLedger(ctx) { ctx.balance = 0; },
  invoiceDueDate() {
    const due = new Date('2026-12-20T00:30:00Z');
    if (due.getDate() !== 20) throw Error('invoice date shifted');
  }
};
