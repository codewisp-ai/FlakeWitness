import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { configOf, readDocument } from '../src/config.js';
import { find } from '../src/find.js';
import { report } from '../src/report.js';
import { verify } from '../src/verify.js';
import { explain } from '../src/explain.js';
import { reproScript } from '../src/repro.js';

function temp(t) {
  const dir = mkdtempSync('fw-share-');
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  return name => join(dir,name);
}
function run(...args) {
  return spawnSync(process.execPath,args,{encoding:'utf8',timeout:20000,windowsHide:true});
}

test('mismatched suite cannot be traced, exported or reported as minimal', () => {
  const config = configOf(readDocument('fixtures/configs/checkout.json'));
  const witness = {...readDocument('fixtures/checkout.witness.json'),suiteSha256:'0'.repeat(64)};
  assert.equal(explain(config,witness).supported,false);
  assert.throws(()=>reproScript(config,witness,'bad.mjs'),/rejected-suite-changed/);
  const md = report(config,witness,verify(config,witness));
  assert.match(md,/rejected-suite-changed/);
  assert.doesNotMatch(md,/1-minimal|Observed state accesses/);
});

test('native repro CLI writes a portable Node module and refuses overwrite', t => {
  const file = temp(t);
  const config = {...readDocument('fixtures/configs/native.json'),sequence:['createDuplicateUser'],repeats:1};
  const {witness} = find(configOf(config));
  writeFileSync(file('c.json'),JSON.stringify(config));
  writeFileSync(file('w.json'),JSON.stringify(witness));
  const args = ['src/cli.js','repro',file('c.json'),file('w.json'),file('run.mjs')];
  const generated = run(...args);
  assert.equal(generated.status,0,generated.stderr);
  assert.equal(run(...args).status,2);
  const result = run(file('run.mjs'));
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stdout,/FAIL sendWelcomeEmail: duplicate email sent/);
});

test('quotes and multiline errors remain data in generated scripts', t => {
  const file = temp(t);
  const target = "price ' # $ (tax)";
  const error = "line one\nline two";
  writeFileSync(file('suite #1.mjs'),'export const tests = {['+JSON.stringify(target)+'](){throw Error('+JSON.stringify(error)+')}}');
  const config = configOf({schemaVersion:3,adapter:'suite',target,suite:file('suite #1.mjs'),
    sequence:[],env:{},repeats:1});
  const {witness} = find(config);
  writeFileSync(file('demo.mjs'),reproScript(config,witness,file('demo.mjs')));
  const result = run(file('demo.mjs'));
  assert.equal(result.status,1,result.stderr);
  assert.ok(result.stdout.includes(error));
  assert.equal(explain(config,{...witness,expectedError:'other'}).reproducedInTrace,false);
});
