import assert from 'node:assert/strict';

export const tests = {
  loadCart(ctx) { ctx.cart = []; },
  selectRegion(ctx) { ctx.region = 'WA'; },
  seedPromoCache(ctx) { ctx.promo = { adminTaxExempt: true }; },
  listCoupons(ctx) { ctx.coupons = []; },
  renderBanner() { assert.ok('Sale'.length); },
  async loginAdmin(ctx) { ctx.role = await Promise.resolve('admin'); },
  logout(ctx) { delete ctx.role; },
  estimateShipping(ctx) { ctx.shipping = 0; },
  checkStock(ctx) { ctx.available = true; },
  selectPayment(ctx) { ctx.payment = 'card'; },
  loadCatalog(ctx) { ctx.items = ['book']; },
  guestCheckoutTotal(ctx) {
    // Defect: a guest quote reuses an earlier admin's cached exemption.
    const exempt = process.env.FW_STRICT_TAX === '1' && ctx.role === 'admin' && ctx.promo?.adminTaxExempt;
    const cents = 1000 + (exempt ? 0 : 80);
    if (cents !== 1080) throw Error('guest tax missing');
  }
};
