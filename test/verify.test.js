import test from 'node:test';
import assert from 'node:assert/strict';
import { configOf, parse } from '../src/config.js';
import { verify } from '../src/verify.js';

const config = configOf({ schemaVersion: 1, scenario: 'order', sequence: ['login'], env: null, repeats: 3 });
test('reject malformed, duplicate, invisible, excessive and executable input', () => {
  for (const raw of ['{','', '\uFEFF{}','{"a":1,"\\u0061":2}', '{"x":[{"a":1,"a":3}]}']) {
    assert.throws(() => parse(raw));
  }
  for (const patch of [{scenario:'constructor'}, {env:'NODE_OPTIONS=x'}, {sequence:['login\u200b']},
    {sequence:['login','login']}, {sequence:[1]}, {sequence:null}, {env:undefined}, {repeats:0},
    {repeats:8}, {timeoutMs:-1}, {timeoutMs:10001}, {candidateLimit:81}, {command:'anything'}]) {
    assert.throws(() => configOf({...config, ...patch}));
  }
});
test('fresh verification requires every removal to pass every run', () => {
  for (const outcome of ['timeout','crash','setup','different:x','mixed','pass','fail']) {
    let calls = 0;
    const report = verify(config, ['login'], (_, ids, i) => {
      calls++;
      if (ids.length) return 'fail';
      return outcome === 'mixed' ? (i ? 'pass' : 'fail') : outcome;
    });
    assert.equal(calls, 6);
    assert.equal(report.removals[0].verdict, outcome);
    assert.equal(report.status, outcome === 'pass' ? 'verified'
      : outcome === 'fail' ? 'rejected-minimality' : 'inconclusive');
  }
});
test('empty witness still needs fresh reproduction', () => {
  assert.equal(verify(config, [], () => 'pass').status, 'rejected-reproduction');
  assert.equal(verify(config, [], () => 'fail').status, 'verified');
});
