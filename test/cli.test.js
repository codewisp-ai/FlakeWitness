import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, copyFileSync, appendFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { configOf, readDocument, seedOf } from '../src/config.js';
import { trial } from '../src/runner.js';
import { find } from '../src/find.js';
import { verify } from '../src/verify.js';

const preset = id => configOf(readDocument('fixtures/configs/' + id + '.json'));
const hostile = preset('constant');
const checkout = ['step:seedPromoCache','step:loginAdmin','env:FW_STRICT_TAX'];

for (const [id, retained] of [['order',['step:createDuplicateUser']], ['timezone',['env:TZ']],
  ['checkout',checkout], ['constant',[]]]) {
  test('real reduction and replay ' + id, () => {
    const config = {...preset(id),repeats:1};
    const result = find(config);
    assert.deepEqual(result.retained, retained);
    const report = verify(config,result.witness);
    assert.equal(report.status,'verified');
    assert.ok(report.removals.every(row => row.verdict === 'pass'));
  });
}
test('timeout stays distinct', () => {
  assert.equal(trial(preset('hang'),[]),'timeout');
});
test('minimal child environment', () => {
  process.env.FW_PARENT_SECRET = 'must not leak';
  try {
    for (let i=0; i<2; i++) assert.equal(trial({...hostile,target:'isolated'},[]),'pass');
  } finally { delete process.env.FW_PARENT_SECRET; }
});
test('mixed, setup, crash and different', () => {
  const result = find(preset('stochastic'));
  assert.equal(result.status,'inconclusive');
  assert.deepEqual(result.observations[0].outcomes,['pass','pass','different:cycle']);
  for (const name of ['broken','missing']) assert.equal(trial(hostile,['step:'+name]),'setup');
  assert.equal(trial({...hostile,target:'crash'},[]),'crash');
  assert.equal(trial({...hostile,expectedError:'wrong'},[]),'different:always red');
});
test('literal names and async order', () => {
  const config = configOf({...hostile,target:'orderedLabels',
    sequence:['constructor','toString','__proto__','; rm -rf /','step "a; echo pwn"','日本語 🧊']});
  assert.equal(trial(config,seedOf(config)),'pass');
  assert.match(trial(config,seedOf(config).reverse()),/^different:order changed/);
});
test('cleanup can mask a failing subsequence', () => {
  const config = configOf({...preset('checkout'),repeats:1,
    sequence:['seedPromoCache','loginAdmin','logout']});
  const result = find(config);
  assert.equal(result.status,'seed-did-not-reproduce');
  assert.equal(result.observations.length,1);
  assert.equal(trial(config,checkout),'fail');
});

function cli(code,...args) {
  const result = spawnSync(process.execPath,['src/cli.js',...args],
    {encoding:'utf8',windowsHide:true,timeout:30000});
  assert.equal(result.status,code,result.stderr + result.stdout);
  return result.stdout;
}
test('CLI exclusive export, tamper checks and suite edit', t => {
  const dir = mkdtempSync(join(process.cwd(),'fw-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const path = join(dir,'config.json'), file = join(dir,'claim.json'), suite = join(dir,'users.mjs');
  const config = {...preset('order'),suite:relative(process.cwd(),suite), expectedError:null,
    sequence:['seedCatalog','createDuplicateUser'],repeats:1};
  copyFileSync(preset('order').suite,suite);
  writeFileSync(path,JSON.stringify(config));
  cli(0,'find','--',path,file);
  const claim = readDocument(file);
  assert.equal(claim.expectedError,'duplicate email sent');
  cli(2,'find',path,file);
  assert.deepEqual(readDocument(file),claim);
  function replay(patch,code=1) {
    writeFileSync(file,JSON.stringify({...claim,...patch}));
    return JSON.parse(cli(code,'--','verify',path,file));
  }
  assert.equal(replay({observedRuns:9000},0).reproduction.runs,1);
  assert.equal(replay({retained:[]}).status,'rejected-reproduction');
  assert.equal(replay({retained:seedOf(config)}).status,'rejected-minimality');
  assert.equal(replay({suiteSha256:'a'.repeat(64)}).status,'rejected-suite-changed');
  appendFileSync(suite,'\n// changed');
  assert.equal(replay({}).status,'rejected-suite-changed');
  for (const bad of ['{',' '.repeat(262145),'\uFEFF'+JSON.stringify(config),'{"env":{},'+JSON.stringify(config).slice(1)]) {
    writeFileSync(path,bad);
    cli(2,'verify',path,file);
  }
  for (const flag of ['--help','-h']) assert.match(cli(0,flag),/Usage/);
});
