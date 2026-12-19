import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const email = 'new@example.test';
function sendWelcomeEmail() {
  const users = existsSync('users.json') ? JSON.parse(readFileSync('users.json', 'utf8')) : [];
  if (users.some(user => user.email === email && user.welcomed)) throw Error('duplicate email sent');
  users.push({ email, welcomed: true });
  writeFileSync('users.json', JSON.stringify(users));
}

export const tests = {
  seedCatalog(ctx) { ctx.products = ['sample']; },
  renderFooter() { assert.ok('unsubscribe'.length); },
  checkHealth({ cwd }) { assert.ok(existsSync(cwd)); },
  async createDuplicateUser() {
    writeFileSync('users.json', JSON.stringify([{ email, welcomed: true }]));
  },
  validateEmail() { assert.match(email, /@/); },
  loadTemplate(ctx) { ctx.subject = 'Welcome'; },
  previewMessage() { assert.ok(email.includes('new')); },
  checkLocale() { assert.ok(process.env.LANG); },
  flushQueue(ctx) { ctx.queue = []; },
  sendWelcomeEmail
};
