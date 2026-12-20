import test from 'node:test';
import assert from 'node:assert/strict';
import { configOf, readDocument } from '../src/config.js';
import { find } from '../src/find.js';
import { verify } from '../src/verify.js';
import { trial } from '../src/runner.js';
import { nativeResult } from '../src/native.js';

const config = configOf(readDocument('fixtures/configs/native.json'));
const event = (name, type='test:pass', extra={}) => ({type, data:{name,nesting:0,...extra}});

test('native find and independent replay isolate the duplicate user', () => {
  assert.equal(trial(config, []), 'pass');
  const { witness, observations } = find(config);
  assert.ok(observations.some(row => row.verdict === 'pass' && row.failureRateUpperBound95 > 0));
  assert.deepEqual(witness?.retained, ['step:createDuplicateUser']);
  const proof = verify(config, witness);
  assert.equal(proof.status,'verified');
  assert.deepEqual(proof.reproduction.outcomes,['fail','fail']);
  assert.deepEqual(proof.removals[0].outcomes,['pass','pass']);
  assert.ok(Math.abs(proof.removals[0].failureRateUpperBound95 - 0.77639320225) < 1e-10);
  assert.ok(!('failureRateUpperBound95' in proof.reproduction));
});

test('cancelled target cannot pass', async () => {
  const events = [event('victim','test:cancel'),event('victim')];
  assert.deepEqual(await nativeResult(events,['victim']),[2,'setup']);
});

test('reject ambiguous, skipped, nested and failed setup events', async () => {
  const done = event('target');
  for (const events of [[],[done,done],[event('target','test:pass',{skip:true})],
    [event('target','test:pass',{todo:true})],[event('target','test:pass',{nesting:1})],
    [event('target','test:fail',{details:{error:{failureType:'cancelledByParent'}}})]]) {
    assert.deepEqual(await nativeResult(events,['target']),[2,'setup']);
  }
  assert.deepEqual(await nativeResult([event('pre','test:fail'),done],['pre','target']),[2,'setup']);
});

test('native selection is literal and requires declaration order', () => {
  assert.equal(trial({...config,target:'send.*'},[]),'setup');
  assert.equal(trial(config,['step:checkHealth','step:seedCatalog']),'setup');
  assert.equal(trial({...config,expectedError:'unrelated'},['step:createDuplicateUser']),
    'different:duplicate email sent');
  assert.throws(() => configOf({...config, adapter:'other'}));
});
