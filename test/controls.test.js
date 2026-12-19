import test from 'node:test';
import assert from 'node:assert/strict';
import { trial, override, assertions } from '../src/runner.js';

for (const factors of [[], ['login'], [override], ['login', override]]) {
  const expected = factors.length === 2 ? 'fail' : 'pass';
  test((factors.join(' + ') || 'alone') + ' -> ' + expected + ' ' + assertions.checkout, () => {
    assert.equal(trial('checkout', factors), expected);
  });
}
test('ordered steps and fresh memory, files and environment', () => {
  process.env.FW_MODE = 'strict';
  try {
    assert.equal(trial('checkout', ['login']), 'pass');
    assert.equal(trial('checkout', ['logout', 'login', override]), 'fail');
    assert.equal(trial('checkout', [override]), 'pass');
    assert.equal(trial('checkout', ['login', 'logout', override]), 'pass');
    assert.equal(trial('order', ['login']), 'fail');
    assert.equal(trial('order', []), 'pass');
  } finally {
    delete process.env.FW_MODE;
  }
});
