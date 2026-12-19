import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = { schemaVersion: 1, scenario: 'checkout', sequence: ['read1','login'],
  env: 'FW_MODE=strict', repeats: 1 };

function harness(t) {
  const dir = mkdtempSync(join(tmpdir(), 'fw-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = join(dir, 'input.json');
  const witness = join(dir, 'output.json');
  return function execute(input, code, claim) {
    writeFileSync(config, typeof input === 'string' ? input : JSON.stringify(input));
    if (claim) writeFileSync(witness, JSON.stringify(claim));
    const child = spawnSync(process.execPath, ['src/cli.js', claim ? 'verify' : 'find', config, witness],
      { encoding: 'utf8', timeout: 30000, windowsHide: true });
    assert.equal(child.status, code, child.stderr + child.stdout);
    if (!claim && code) assert.ok(!existsSync(witness));
    if (code === 2) return;
    if (!claim && !code) return JSON.parse(readFileSync(witness));
    return JSON.parse(child.stdout);
  };
}

test('real find and replay ignore forged counts and reject changed factors', t => {
  const execute = harness(t);
  const doc = execute(base, 0);
  assert.deepEqual(doc.retained, ['login', base.env]);
  assert.ok(doc.observedRuns > 1);
  doc.observedRuns = 999;
  const report = execute(base, 0, doc);
  assert.equal(report.status, 'verified');
  assert.equal(report.reproduction.runs, 1);
  assert.equal(execute(base, 1, {...doc, retained:['login']}).status, 'rejected-reproduction');
  assert.equal(execute(base, 1, {...doc, retained:['read1', ...doc.retained]}).status, 'rejected-minimality');
  for (const patch of [{retained:['unknown']}, {retained:[base.env,'login']},
    {expectedAssertion:'other'}, {command:'invalid'}, {config:{...base,repeats:2}}]) {
    execute(base, 2, {...doc, ...patch});
  }
});
test('passing cleanup seed stops before any subset', t => {
  const result = harness(t)({...base, sequence:['login','logout']}, 1);
  assert.equal(result.status, 'seed-did-not-reproduce');
  assert.equal(result.observations.length, 1);
});
test('real child outcomes remain distinct', t => {
  const execute = harness(t);
  for (const [patch, verdict] of [
    [{scenario:'mixed',repeats:3}, 'mixed'], [{scenario:'hang',timeoutMs:350}, 'timeout'],
    [{scenario:'different'}, 'different:checkout.currency'], [{scenario:'crash'}, 'crash'],
    [{sequence:['broken']}, 'setup'], [{scenario:'steady'}, 'pass']
  ]) {
    const result = execute({...base,...patch}, 1);
    assert.equal(result.observations[0].verdict, verdict);
    if (verdict !== 'pass') assert.equal(result.status, 'inconclusive');
  }
});
test('CLI rejects hostile documents', t => {
  const execute = harness(t);
  for (const input of ['', '{', '\uFEFF'+JSON.stringify(base), ' '.repeat(262145),
    '{"scenario":"order",'+JSON.stringify(base).slice(1), {...base, sequence:['login\u200b']},
    {...base, repeats:0}, {...base, env:'NODE_OPTIONS=--help'}]) execute(input, 2);
});
for (const [scenario, expected] of [['order',['login']], ['environment',[base.env]], ['constant',[]]]) {
  test('real reduction for ' + scenario, t => {
    assert.deepEqual(harness(t)({...base, scenario}, 0).retained, expected);
  });
}
