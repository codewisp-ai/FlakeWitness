import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// Realistic leak: a test warms an on-disk cache, another flips a process-wide
// flag, and the target only breaks when the cache is enabled by env.
export const tests = {
  bootConfig() { writeFileSync('config.json', '{"ok":true}'); },
  warmPriceCache() { writeFileSync('prices.json', JSON.stringify({ sku1: 900 })); },
  seedUsers() { writeFileSync('users.json', '[]'); },
  setLegacyMode() { globalThis.__legacyPricing = true; },
  renderHeader() { return 'ok'; },
  checkHealth() { return existsSync('.'); },
  priceSku1() {
    const cached = process.env.FW_USE_CACHE === '1' && existsSync('prices.json')
      ? JSON.parse(readFileSync('prices.json', 'utf8')).sku1 : null;
    if (globalThis.__legacyPricing && cached !== null) throw Error('stale price served');
  }
};
