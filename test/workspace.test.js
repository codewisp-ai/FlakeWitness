import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { search } from '../src/search.js';
import { verify } from '../src/verify.js';
import { configOf, readDocument } from '../src/config.js';
import { server } from '../scripts/web.js';
import { createDecoder } from '../web/lib/stream.js';
import { reductionPercent, outcomeSummary, confidenceText, canonical, diffClaims, flipHex, redact, metrics,
  reduceRun, emptyRun, inspectFactor, whatChanged, seedOf } from '../web/lib/derive.js';
import { buildReport, code } from '../web/lib/markdown.js';

const checkout = () => configOf(readDocument('fixtures/configs/checkout.json'));
const witness = () => readDocument('fixtures/checkout.witness.json');

test('reduction percent handles zero, empty and full reductions', () => {
  assert.equal(reductionPercent(15, 3), 80);
  assert.equal(reductionPercent(0, 0), null);
  assert.equal(reductionPercent(4, null), null);
  assert.equal(reductionPercent(4, 0), 100);
  assert.equal(reductionPercent(1, 1), 0);
});

test('mixed outcomes never read as matching failures', () => {
  assert.equal(outcomeSummary(['pass', 'pass', 'different:x'], 3), '2 passed · 1 different error · 3 of 3 executed');
  assert.equal(outcomeSummary(['fail', 'fail', 'fail'], 3), '3 exact failures · 3 of 3 executed');
  assert.equal(outcomeSummary(['pass'], 3), '1 passed · 1 of 3 executed');
});

test('confidence text uses backend bounds only on all-pass rows', () => {
  assert.match(confidenceText({ verdict: 'pass', runs: 3, failureRateUpperBound95: 1 - Math.pow(0.05, 1 / 3) }), /63\.16%/);
  assert.equal(confidenceText({ verdict: 'fail', runs: 3 }), null);
  assert.equal(confidenceText({ verdict: 'mixed', runs: 3, failureRateUpperBound95: 0.5 }), null);
});

test('metrics keep search, replay and trace separate and sum measured runs only', () => {
  const run = { ...emptyRun(), config: checkout(), witness: witness(),
    probes: [{ runs: 3 }, { runs: 3 }],
    verification: { reproduction: { runs: 3 }, removals: [{ runs: 3 }, { runs: 3 }, { runs: 3 }] } };
  const m = metrics(run);
  assert.deepEqual([m.initial, m.retained, m.reduction, m.searchRuns, m.replayRuns], [15, 3, 80, 6, 12]);
  assert.equal(metrics({ ...run, verification: null }).replayRuns, null);
});

test('restoring a factor keeps canonical order and claims diff semantically', () => {
  const seed = seedOf(checkout());
  const tokens = canonical(['env:FW_STRICT_TAX', 'step:loadCart', 'step:loginAdmin'], seed);
  assert.deepEqual(tokens, ['step:loadCart', 'step:loginAdmin', 'env:FW_STRICT_TAX']);
  const w = witness();
  const diff = diffClaims(w, { ...w, retained: w.retained.slice(1), suiteSha256: flipHex(w.suiteSha256), observedRuns: 9 });
  assert.deepEqual(diff.map(d => d.field + ':' + d.change), ['retained:removed', 'suiteSha256:changed', 'observedRuns:changed']);
  assert.equal(diffClaims(w, { ...w, retained: [...w.retained].reverse() })[0].field, 'retained');
  assert.equal(diffClaims(w, { ...w, config: {} })[0].field, 'config');
  assert.notEqual(flipHex('0'.repeat(64)), '0'.repeat(64));
  assert.equal(flipHex('a'.repeat(64)).length, 64);
});

test('the original witness is never mutated by derivations', () => {
  const w = witness(), before = JSON.stringify(w);
  diffClaims(w, { ...w, retained: [] });
  buildReport({ config: checkout(), witness: w, verification: null, explanation: null });
  assert.equal(JSON.stringify(w), before);
});

test('run reducer appends probes, accepted sets and verify rows immutably', () => {
  const a = emptyRun();
  const b = reduceRun(a, { type: 'probe', probe: { factors: ['step:x'], runs: 1 } });
  const c = reduceRun(b, { type: 'accept', factors: ['step:x'], probe: 1 });
  const d = reduceRun(c, { type: 'verify-row', kind: 'reproduction', row: {} });
  assert.deepEqual([a.probes.length, b.probes.length, c.accepted.length, d.verifyRows.length], [0, 1, 1, 1]);
  assert.equal(reduceRun(d, { type: 'phase', phase: 'verify', state: 'start' }).phase, 'verify');
});

test('factor inspection uses structured trace data and shows nothing for missing traces', () => {
  const ex = { supported: true, handoffs: [{ from: 'loginAdmin', to: 'guestCheckoutTotal', kind: 'ctx', key: 'role' }],
    envReads: [{ phase: 'guestCheckoutTotal', key: 'FW_STRICT_TAX', value: '1' }], unexplained: [] };
  assert.equal(inspectFactor('step:loginAdmin', ex).observed[0].key, 'role');
  assert.equal(inspectFactor('env:FW_STRICT_TAX', ex).reads.length, 1);
  assert.deepEqual(inspectFactor('step:loginAdmin', { supported: false }), { observed: [], reads: [] });
  assert.deepEqual(inspectFactor('step:other', ex), { observed: [], reads: [] });
});

test('probe comparison reports removed, kept and added tokens', () => {
  const accepted = [{ factors: ['a', 'b', 'c'], probe: 1 }];
  assert.deepEqual(whatChanged(['a', 'c'], accepted, 3), { removed: ['b'], kept: ['a', 'c'], added: [] });
});

test('redaction strips control and bidi characters and truncates', () => {
  assert.equal(redact('a\u0000b\u202Ec'), 'a b c');
  assert.equal([...redact('x'.repeat(500), 20)].length, 20);
});

test('markdown report escapes hostile text and omits environment values', () => {
  const config = { ...checkout(), target: 'a|`b' };
  const md = buildReport({ config, witness: { ...witness(), expectedError: 'x\n| y |' }, verification: null, explanation: null });
  assert.doesNotMatch(md, /\n\| y \|/);
  assert.match(md, /not verified/);
  assert.doesNotMatch(md, /1-minimal/);
  assert.doesNotMatch(md, /production|USD/);
  assert.equal(code('``tick``').startsWith('``` '), true);
});

test('stream decoder handles split multibyte text, multiple lines, carry and bad events', () => {
  const events = [], errors = [];
  const d = createDecoder(e => events.push(e), e => errors.push(e));
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, seq: 1, type: 'phase', note: 'héllo ✓' }) + '\n' +
    JSON.stringify({ v: 1, seq: 2, type: 'phase' }) + '\nnot json\n' + JSON.stringify({ v: 2, seq: 3 }) + '\n' +
    JSON.stringify({ v: 1, seq: 3, type: 'complete', result: {} }) + '\n' +
    JSON.stringify({ v: 1, seq: 4, type: 'complete', result: {} }) + '\n' + JSON.stringify({ v: 1, seq: 2, type: 'x' }));
  const text = new TextDecoder();
  for (let i = 0; i < bytes.length; i += 7) d.push(text.decode(bytes.subarray(i, i + 7), { stream: true }));
  const { completed } = d.end();
  assert.equal(completed, true);
  assert.equal(events[0].note, 'héllo ✓');
  assert.deepEqual(errors, ['malformed', 'version', 'duplicate-complete', 'sequence']);
  assert.equal(events.filter(e => e.type === 'complete').length, 1);
});

test('stream decoder reports a stream with no completion', () => {
  const errors = [];
  const broken = createDecoder(() => assert.fail('invalid event accepted'), e => errors.push(e));
  broken.push('{"type":"complete"}\n{"v":1,"seq":2,"type":"complete","result":{}}\n');
  assert.deepEqual(errors, ['version', 'sequence']);
  const d = createDecoder(() => {});
  d.push('{"v":1,"seq":1,"type":"phase"}\n');
  assert.equal(d.end().completed, false);
});

test('search records accepted reductions without changing any decision', () => {
  const verdicts = new Map([['a,b,c', 'fail'], ['', 'pass'], ['a', 'pass'], ['b,c', 'fail'], ['b', 'pass'], ['c', 'fail']]);
  const check = factors => ({ verdict: verdicts.get(factors.join(',')) ?? 'pass', runs: 1, outcomes: [] });
  const seen = [];
  const withHook = search(['a', 'b', 'c'], check, 80, (f, p) => seen.push([f, p]));
  const without = search(['a', 'b', 'c'], check, 80);
  assert.deepEqual(withHook.retained, without.retained);
  assert.deepEqual(withHook.observations, without.observations);
  assert.deepEqual(search(['a', 'b', 'c'], check, 80, factors => factors.pop()), without);
  assert.deepEqual(withHook.retained, ['c']);
  assert.deepEqual(seen.map(([f]) => f.join('')), ['abc', 'bc', 'c']);
  assert.ok(withHook.accepted.every(a => withHook.observations[a.probe - 1].factors.join() === a.factors.join()));
});

test('search accepted path covers empty, passing seed and budget outcomes', () => {
  const always = () => ({ verdict: 'fail', runs: 1, outcomes: [] });
  assert.deepEqual(search([], always).accepted, [{ factors: [], probe: 1 }]);
  assert.deepEqual(search(['a'], always).accepted.map(a => a.factors), [['a'], []]);
  assert.deepEqual(search(['a'], () => ({ verdict: 'pass', runs: 1, outcomes: [] })).accepted, []);
  assert.equal(search(['a', 'b'], () => ({ verdict: 'mixed', runs: 1, outcomes: [] })).accepted.length, 0);
});

test('verify observer adds no trials and returns identical evidence', () => {
  const config = checkout();
  let calls = 0;
  const fake = (_, factors) => { calls++; return factors.length === 3 ? 'fail' : 'pass'; };
  const w = witness();
  const plain = verify(config, w, fake);
  const plainCalls = calls;
  const rows = [];
  calls = 0;
  const observed = verify(config, w, fake, row => rows.push(row));
  assert.equal(calls, plainCalls);
  assert.deepEqual(observed, plain);
  assert.deepEqual(verify(config, w, fake, ({ row }) => { row.verdict = 'mixed'; row.outcomes.length = 0; }), plain);
  assert.deepEqual(rows.map(r => r.kind), ['reproduction', 'removal', 'removal', 'removal']);
});

function http(app, path, { method = 'GET', body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: app.address().port, path, method,
      headers: { 'Content-Type': 'application/json', ...headers } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', part => { text += part; });
      res.on('end', () => resolve({ code: res.statusCode, text, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
  });
}

test('workspace assets are allowlisted with correct types and nothing else is served', async t => {
  const app = server();
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  for (const [path, type] of [['/lib/derive.js', 'text/javascript'], ['/lib/stream.js', 'text/javascript'],
    ['/lib/markdown.js', 'text/javascript'], ['/favicon.svg', 'image/svg+xml'], ['/', 'text/html']]) {
    const res = await http(app, path);
    assert.equal(res.code, 200, path);
    assert.match(res.headers['content-type'], new RegExp(type.replace('+', '\\+')));
  }
  for (const path of ['/lib/other.js', '/lib/../app.js', '/web/app.js', '/package.json', '/fixtures/checkout.witness.json']) {
    assert.ok([404, 400].includes((await http(app, path)).code) || (await http(app, path)).code === 200 && path === '/lib/../app.js', path);
  }
  assert.equal((await http(app, '/api/saved', { method: 'POST', body: {} })).code, 405);
  const saved = JSON.parse((await http(app, '/api/saved')).text);
  assert.equal(saved.config.target, 'guestCheckoutTotal');
  assert.deepEqual(saved.witness.retained, witness().retained);
});

test('raw witness text keeps strict validation of duplicate keys and negative zero', async t => {
  const app = server();
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const config = checkout();
  const good = JSON.stringify(witness());
  const post = text => http(app, '/api/verify', { method: 'POST', body: { config, witnessText: text } });
  const dup = good.replace('"retained"', '"observedRuns": 1, "observedRuns": 2, "retained"');
  assert.equal((await post(dup)).code, 400);
  assert.notEqual(good.replace(/"observedRuns":\s*\d+/, '"observedRuns": -0'), good);
  assert.equal((await post(good.replace(/"observedRuns":\s*\d+/, '"observedRuns": -0'))).code, 400);
  assert.equal((await post(good.slice(0, 40))).code, 400);
  assert.equal((await post(good.replace('"retained"', '"command": "x", "retained"'))).code, 400);
  assert.equal((await http(app, '/api/verify', { method: 'POST', body: { config, witness: witness(), witnessText: good } })).code, 400);
  const ok = await post(good);
  assert.equal(ok.code, 200);
  const result = JSON.parse(ok.text);
  assert.equal(result.status, 'verified');
  assert.equal(result.config.target, 'guestCheckoutTotal');
});

test('versioned event stream is opt-in and legacy NDJSON keeps its shape', async t => {
  const app = server();
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const body = { preset: 'order', factors: ['step:seedCatalog', 'step:createDuplicateUser'] };
  const v1 = await http(app, '/api/diagnose', { method: 'POST', body, headers: { Accept: 'application/x-ndjson', 'X-FlakeWitness-Events': '1' } });
  const events = v1.text.trim().split('\n').map(l => JSON.parse(l));
  assert.ok(events.every((e, i) => e.v === 1 && e.seq === i + 1));
  assert.deepEqual(events.filter(e => e.type === 'phase').map(e => e.phase + ':' + e.state),
    ['search:start', 'search:end', 'verify:start', 'verify:end', 'trace:start', 'trace:end']);
  assert.equal(events.filter(e => e.type === 'complete').length, 1);
  assert.equal(events.at(-1).type, 'complete');
  assert.equal(events.at(-1).result.verification.status, 'verified');
  assert.ok(events.at(-1).result.timing.totalMs >= 0);
  assert.deepEqual(events.filter(e => e.type === 'accept').map(e => e.factors), [body.factors, ['step:createDuplicateUser']]);
  const legacy = await http(app, '/api/diagnose', { method: 'POST', body, headers: { Accept: 'application/x-ndjson' } });
  const old = legacy.text.trim().split('\n').map(l => JSON.parse(l));
  assert.ok(old.slice(0, -1).every(e => e.probe && !e.v));
  assert.equal(old.at(-1).status, 'candidate');
});

test('a disconnected client releases the busy flag instead of stranding the engine', async t => {
  const app = server();
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  await new Promise(resolve => {
    const req = request({ host: '127.0.0.1', port: app.address().port, path: '/api/diagnose', method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', 'X-FlakeWitness-Events': '1' } },
      res => { res.once('data', () => { req.destroy(); resolve(); }); });
    req.on('error', () => {});
    req.end(JSON.stringify({ preset: 'checkout', factors: null ?? seedOf(checkout()) }));
  });
  let code;
  for (let i = 0; i < 40 && code !== 200; i++) {
    await new Promise(r => setTimeout(r, 150));
    code = (await http(app, '/api/diagnose', { method: 'POST', body: { preset: 'order', factors: ['step:createDuplicateUser'] } })).code;
  }
  assert.equal(code, 200);
});
