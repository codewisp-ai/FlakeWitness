import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { draft } from '../src/junit.js';
import { configOf, readDocument } from '../src/config.js';

test('CLI drafts only earlier executed names from the same class', t => {
  const dir = mkdtempSync(join(tmpdir(),'fw-draft-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const out = join(dir,'draft.json');
  const invoke = (file,target) => spawnSync(process.execPath,
    ['src/cli.js','draft','fixtures/junit/'+file+'.xml',target,out],
    { encoding:'utf8', timeout:15000, windowsHide:true });
  for (const [file,target,pattern] of [['truncated','sendWelcomeEmail',/JUnit XML/],
    ['welcome','absent',/not found/],['welcome','checkHealth',/not found/]]) {
    const r = invoke(file,target);
    assert.equal(r.status,2);
    assert.match(r.stderr,pattern);
    assert.ok(!existsSync(out));
  }
  assert.equal(invoke('welcome','sendWelcomeEmail').status,0);
  const doc = readDocument(out);
  assert.deepEqual(doc,{schemaVersion:3,adapter:null,suite:null,env:null,target:'sendWelcomeEmail',
    expectedError:null,sequence:['seedCatalog','createDuplicateUser','checkHealth']});
  assert.throws(()=>configOf(doc));
  assert.equal(invoke('welcome','sendWelcomeEmail').status,2);
});

test('file grouping and decoded names', () => {
  const xml = `<testsuite><testcase file="x" name="A &amp; &#x42;"/>
    <testcase file="y" name="unrelated"/><!-- other file -->
    <testcase name='target' file='x'><error>problem &lt;1&gt;</error></testcase></testsuite>`;
  assert.deepEqual(draft(xml,'target').sequence,['A & B']);
});

test('reject invalid, ambiguous, oversized or unsupported reports', () => {
  const row = '<testcase classname="x" name="t"><failure/></testcase>';
  const ok = '<testsuite>'+row+'</testsuite>';
  for (const xml of ['not xml','',ok+ok,ok+'extra',ok.slice(0,-3),'<a/>',
    '<!DOCTYPE testsuite>'+ok,ok.replace('name="t"','name="t" name="a"'),
    ok.replace('name="t"','name="t"bad="a"'),ok.replace('x','&unknown;'),
    ok.replace('x','&#0;'),ok.replace('x','<'),ok.replace('x','\0'),ok.replace(row,row+row),
    ' '.repeat(262145),'<testsuite>'.repeat(5000),Buffer.from([255])]) {
    assert.throws(()=>draft(xml,'t'));
  }
});
