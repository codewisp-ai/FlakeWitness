import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const faults = [
  ['search', "if (result === 'fail')", "if (result === 'fail' || result === 'mixed')",
    'mixed, different and timeout cannot shrink a pair'],
  ['verify', 'const reproduction = check(retained)', "const reproduction = { verdict: 'fail' }",
    'empty witness still needs fresh reproduction'],
  ['classify', 'i < config.repeats', 'i <= config.repeats', 'repeat exactly as planned'],
  ['runner', "return 'timeout'", "return 'fail'", 'real child outcomes remain distinct']
];

for (const [module, before, after, testName] of faults) {
  const cwd = mkdtempSync(join(tmpdir(), 'fw-mutant-'));
  try {
    for (const name of ['src','test','fixtures']) {
      cpSync(name, join(cwd, name), { recursive: true });
    }
    // Keep npm test in the copy from recursively launching posttest.
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    delete pkg.scripts.posttest;
    writeFileSync(join(cwd, 'package.json'), JSON.stringify(pkg));
    const path = join(cwd, 'src', module + '.js');
    const code = readFileSync(path, 'utf8');
    assert.equal(code.split(before).length, 2, 'fault must match once');
    writeFileSync(path, code.replace(before, after));
    const result = spawnSync(process.execPath, [process.env.npm_execpath, 'test'], {
      cwd, windowsHide: true, timeout: 120000, encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' }
    });
    if (result.error) throw result.error;
    const output = result.stdout + result.stderr;
    assert.ok(result.status === 1 && output.split('\n').some(line =>
      /✖|not ok/.test(line) && line.includes(testName)), output);
    console.log('KILLED', module, '-', testName);
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}
