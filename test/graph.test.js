import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { configOf } from '../src/config.js';
import { graphFingerprint } from '../src/graph.js';
import { find } from '../src/find.js';
import { verify } from '../src/verify.js';

test('static closure follows cyclic re-exports without evaluating modules', t => {
  const dir = mkdtempSync('fw-graph-');
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const put = (file, text) => writeFileSync(join(dir,file),text);
  const marker = join(dir,'executed');
  put('entry.mjs', "import {price} from './bridge.mjs'; export const tests = { total(){throw Error(price)} };");
  put('bridge.mjs', "export {price} from './tax & rates.mjs';");
  const leaf = "import './bridge.mjs'; import {writeFileSync} from 'node:fs';" +
    "writeFileSync(new URL('./executed',import.meta.url),'yes'); export const price='wrong total';";
  put('tax & rates.mjs',leaf);
  const config = configOf({schemaVersion:3,adapter:'suite',suite:dir+'/entry.mjs',target:'total',
    sequence:[],env:{},repeats:1});
  const digest = graphFingerprint(config);
  assert.ok(!existsSync(marker));
  const { witness } = find(config);
  assert.equal(witness.graphSha256,digest);
  assert.ok(existsSync(marker));
  assert.equal(verify(config,witness).status,'verified');
  unlinkSync(marker);
  put('noise.mjs','// unrelated');
  assert.equal(graphFingerprint(config),digest);
  put('tax & rates.mjs',leaf + '\n// changed bytes');
  assert.equal(verify(config,witness,assert.fail).status,'rejected-suite-changed');
  assert.ok(!existsSync(marker));
  unlinkSync(join(dir,'tax & rates.mjs'));
  assert.equal(verify(config,witness,assert.fail).status,'inconclusive');
});

test('missing or forged graph fingerprint cannot authorize replay', () => {
  const config = configOf({schemaVersion:3,adapter:'suite',suite:'fixtures/suites/hostile-cases.mjs',
    sequence:[],env:{},repeats:1,target:'constant'});
  const { witness } = find(config);
  assert.throws(()=>verify(config,{...witness,graphSha256:undefined},assert.fail));
  assert.equal(verify(config,{...witness,graphSha256:'bad'},assert.fail).status,'rejected-suite-changed');
});
