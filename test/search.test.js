import test from 'node:test';
import assert from 'node:assert/strict';
import { search } from '../src/search.js';
import { measure } from '../src/classify.js';
import { override } from '../src/runner.js';

const steps = ['read1','read2','read3','login','read4','read5','read6','read7','read8',override];
const table = predicate => ids => ({ verdict: predicate(ids) ? 'fail' : 'pass' });
for (const required of [[override], ['login'], ['login', override]]) {
  test('exhaustive 1024-row oracle for ' + required.join('+'), () => {
    const rows = new Map();
    for (let mask = 0; mask < 1024; mask++) {
      const ids = steps.filter((_, i) => mask & (1 << i));
      rows.set(ids.join(), required.every(id => ids.includes(id)));
    }
    const failing = [...rows].filter(([, red]) => red).map(([key]) => key.split(','));
    const minimal = failing.filter(a => !failing.some(b =>
      b.length < a.length && b.every(id => a.includes(id))));
    const result = search(steps, table(ids => rows.get(ids.join())));
    assert.deepEqual(minimal, [required]);
    assert.deepEqual(result.retained, required);
  });
}

test('all 256 Boolean tables over three ordered factors', () => {
  const seed = ['z','a','b'];
  for (let bits = 0; bits < 256; bits++) {
    const fails = ids => !!(bits & (1 << ids.reduce((m, id) => m | (1 << seed.indexOf(id)), 0)));
    const result = search(seed, table(fails));
    if (!fails(seed)) {
      assert.equal(result.status, 'seed-did-not-reproduce');
      assert.equal(result.observations.length, 1);
      continue;
    }
    const ids = result.retained;
    assert.deepEqual(ids, seed.filter(id => ids.includes(id)));
    assert.ok(fails(ids));
    ids.forEach((_, i) => assert.ok(!fails(ids.filter((_, j) => i !== j))));
  }
});
test('mixed, different and timeout cannot shrink a pair', () => {
  for (const verdict of ['mixed', 'different:x', 'timeout']) {
    assert.deepEqual(search(['a','b'], ids => ({
      verdict: ids.length === 2 ? 'fail' : verdict
    })).retained, ['a','b']);
  }
});
test('boundaries and budgets', () => {
  assert.deepEqual(search([], table(() => true)).retained, []);
  assert.deepEqual(search(['a'], table(ids => ids.length)).retained, ['a']);
  assert.equal(search(steps, table(ids => ids.length), 2).status, 'inconclusive');
  assert.equal(measure({ repeats: 1 }, 0)([]).runs, 0);
});
test('repeat exactly as planned', () => {
  for (const repeats of [1, 7]) {
    const report = measure({ repeats, timeoutMs: 5000 }, Infinity, () => 'fail')([]);
    assert.equal(report.runs, repeats);
    assert.equal(report.verdict, 'fail');
  }
});
