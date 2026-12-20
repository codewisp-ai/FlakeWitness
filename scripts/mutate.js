import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const faults = [
  ['native', "type === 'test:cancel'", 'false', 'native', 'cancelled target cannot pass'],
  ['search', "if (result === 'fail')", "if (result === 'fail' || result === 'mixed')",
    'search', 'mixed, different and timeout cannot shrink a pair'],
  ['verify', 'const reproduction = check(retained)', "const reproduction = { verdict: 'fail' }",
    'verify', 'fresh verification'],
  ['classify', 'i < config.repeats', 'i <= config.repeats', 'search', 'repeat exactly as planned'],
  ['runner', "return 'timeout'", "return 'fail'", 'cli', 'timeout stays distinct'],
  ['verify', 'suiteSha256 !== witness.suiteSha256', 'false', 'verify', 'suite hash mismatch'],
  ['config', '!stack.at(-1).has(key)', 'true', 'verify', 'decoded duplicate keys'],
  ['config', '!Object.is(item, -0)', 'true', 'verify', 'negative zero input'],
  ['runner', '__proto__: null, TEMP:', '...process.env, TEMP:', 'cli', 'minimal child environment']
];

for (const [module, before, after, file, name] of faults) {
  const cwd = mkdtempSync(join(tmpdir(), 'fw-mutant-'));
  try {
    for (const path of ['package.json','src','test','fixtures']) {
      cpSync(path, join(cwd, path), { recursive: true });
    }
    const path = join(cwd, 'src', module + '.js');
    const original = readFileSync(path, 'utf8');
    assert.equal(original.split(before).length, 2, 'fault must match once');
    const run = () => spawnSync(process.execPath, ['--test','--test-reporter=tap',
      '--test-name-pattern=^' + name + '$', 'test/' + file + '.test.js'], {
      cwd, windowsHide: true, timeout: 30000, encoding: 'utf8'
    });
    const baseline = run();
    assert.equal(baseline.status, 0, baseline.stderr + baseline.stdout);
    assert.ok(baseline.stdout.includes('# pass 1'), baseline.stdout);
    writeFileSync(path, original.replace(before, after));
    const result = run();
    assert.ok(result.status === 1 && result.stdout.split('\n').some(line =>
      line.startsWith('not ok ') && line.includes(name)), result.stderr + result.stdout);
    console.log('KILLED', module, '-', name);
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}
