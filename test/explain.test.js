import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { configOf, readDocument } from '../src/config.js';
import { explain } from '../src/explain.js';
import { reproScript } from '../src/repro.js';
import { report } from '../src/report.js';
import { verify } from '../src/verify.js';

const load = id => [configOf(readDocument(`fixtures/configs/${id}.json`)),
  readDocument(id === 'checkout' ? 'fixtures/checkout.witness.json' : `fixtures/${id}.witness.json`)];

test('explain names the state each retained step leaves for the target', () => {
  const [config, witness] = load('checkout');
  const result = explain(config, witness);
  assert.equal(result.reproducedInTrace, true);
  assert.deepEqual(result.handoffs.map(h => h.from + ':' + h.key), ['seedPromoCache:promo', 'loginAdmin:role']);
  assert.deepEqual(result.envReads.map(e => e.key), ['FW_STRICT_TAX']);
  assert.deepEqual(result.unexplained, []);
});

test('explain sees files, globals and env reads', () => {
  const [config, witness] = load('stale-cache');
  const kinds = explain(config, witness).handoffs.map(h => h.kind).sort();
  assert.deepEqual(kinds, ['file', 'global']);
  assert.equal(verify(config, witness).status, 'verified');
});

test('generated repro script fails with the original error, standalone', () => {
  const [config, witness] = load('checkout');
  // The suite path is relative to the script, so write it inside the project.
  const dir = mkdtempSync('fw-repro-');
  const script = join(dir, 'repro.mjs');
  try {
    writeFileSync(script, reproScript(config, witness, script));
    const run = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 15000, windowsHide:true });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /FAIL guestCheckoutTotal: guest tax missing/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('markdown report carries verdict, causes and the honest caveat', () => {
  const [config, witness] = load('checkout');
  const md = report(config, witness, verify(config, witness));
  assert.match(md, /Verdict:\*\* verified/);
  assert.match(md, /loginAdmin leaves ctx\.role behind/);
  assert.match(md, /1-minimal under this configuration/);
  assert.match(md, /\| Remove `step:loginAdmin` \| 🟢 PASS/);
});

test('node-test adapter degrades gracefully', () => {
  const config = configOf(readDocument('fixtures/configs/native.json'));
  const result = explain(config, { retained: [] });
  assert.equal(result.supported, false);
});
