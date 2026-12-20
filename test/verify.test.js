import test from 'node:test';
import assert from 'node:assert/strict';
import { configOf, fingerprint, parse, readDocument, seedOf } from '../src/config.js';
import { verify } from '../src/verify.js';
import { graphFingerprint } from '../src/graph.js';

const config = configOf(readDocument('fixtures/configs/order.json'));
const claim = { adapter: 'suite', config, graphSha256: graphFingerprint(config), retained: ['step:createDuplicateUser'],
  suiteSha256: fingerprint(config), expectedError: config.expectedError, observedRuns: 999 };

test('decoded duplicate keys', () => {
  assert.throws(() => parse('{"x":[{"a":1,"\\u0061":2}]}'), /duplicate key/);
  assert.deepEqual(parse('[{"a":1},{"a":2}]'), [{a:1},{a:2}]);
});
test('negative zero input', () => {
  assert.throws(() => parse('{"x":-0.0}'), /negative zero/);
});
test('JSON and path boundaries', () => {
  for (const input of ['{','', '\uFEFF{}',' '.repeat(262145),Buffer.from([255])]) {
    assert.throws(() => parse(input));
  }
  assert.doesNotThrow(() => parse('['.repeat(20000) + ']'.repeat(20000)));
  for (const patch of [{suite: '../outside.mjs'}, {suite: 'fixtures'}, {suite: 'a\0.mjs'},
    {target:'a\u200b'}, {target:'\ud800'}, {target:'🥶'.repeat(121)}, {target:''}, {env:[]},
    {env:undefined}, {env:{X:'a\0'}}, {env:{X:'x'.repeat(257)}}, {env:{X:'',x:''}},
    {sequence:[config.target]}, {sequence:['a','a']}, {sequence:[1]}, {sequence:null},
    {sequence:Array.from({length:65},(_,i)=>String(i))}, {expectedError:''}, {expectedError:'x'.repeat(201)},
    {repeats:0}, {repeats:11}, {timeoutMs:49}, {timeoutMs:10001}, {candidateLimit:121}, {extra:true}]) {
    assert.throws(() => configOf({...config,...patch}));
  }
  for (const name of ['Path','NODE_OPTIONS','LD_PRELOAD','DYLD_INSERT_LIBRARIES','SystemRoot','TEMP','TMP','TMPDIR','1x']) {
    assert.throws(() => configOf({...config,env:{[name]:'x'}}));
  }
  const defaults = configOf({ schemaVersion:3, adapter:"suite", suite:config.suite, target:'🧊'.repeat(120),
    sequence:['constructor'], env:{Z:'',A:'x'} });
  assert.deepEqual(seedOf(defaults), ['step:constructor','env:A','env:Z']);
  assert.deepEqual([defaults.repeats,defaults.timeoutMs,defaults.candidateLimit],[5,5000,80]);
});
test('suite hash mismatch', () => {
  assert.equal(verify(config,{...claim,suiteSha256:'0'.repeat(64)}, assert.fail).status,'rejected-suite-changed');
});
test('fresh verification', () => {
  for (const outcome of ['timeout','crash','setup','different:x','mixed','pass','fail']) {
    let calls = 0;
    const report = verify(config, claim, (_, ids, i) => {
      calls++;
      if (ids.length) return 'fail';
      return outcome === 'mixed' ? (i ? 'pass' : 'fail') : outcome;
    });
    assert.equal(calls, 6);
    assert.equal(report.removals[0].verdict, outcome);
    assert.equal(report.status, outcome === 'pass' ? 'verified'
      : outcome === 'fail' ? 'rejected-minimality' : 'inconclusive');
  }
  assert.equal(verify(config,{...claim, retained:[]},()=> 'pass').status,'rejected-reproduction');
  for (const retained of [['env:NOT_PRESENT'],['step:renderFooter','step:seedCatalog'],[1]]) {
    assert.throws(() => verify(config,{...claim,retained}));
  }
});
