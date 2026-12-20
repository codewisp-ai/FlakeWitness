import { test } from 'node:test';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

test('seedCatalog', () => writeFileSync('catalog.json', '[]'));
test('createDuplicateUser', () => {
  writeFileSync('users.json', JSON.stringify(['welcome@example.test']));
});
test('checkHealth', () => assert.ok(existsSync('.')));
test('sendWelcomeEmail', () => {
  const users = existsSync('users.json') ? JSON.parse(readFileSync('users.json', 'utf8')) : [];
  if (users.includes('welcome@example.test')) throw Error('duplicate email sent');
});
