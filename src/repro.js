import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { inspectClaim } from './verify.js';
import { suitePath } from './config.js';

// This function is copied into the standalone module. User-controlled strings
// enter as JSON data only, never as executable text or shell arguments.
async function reproduce(job) {
  const path = fileURLToPath(import.meta.url);
  const suitePath = resolve(dirname(path), job.suite);
  const { steps, target, timeout, expected } = job;
  if (process.argv[2] === '--trial') {
    console.log = console.info = console.debug = console.error;
    if (job.native) {
      const [code, output] = await nativeTrial({ suitePath, steps, target, timeout });
      if (code === 0) return;
      if (code !== 1 || JSON.parse(output).message !== expected) throw Error('Unexpected native outcome');
    } else {
      const { tests } = await import(pathToFileURL(suitePath).href);
      const ctx = { cwd: process.cwd(), trialIndex: 0 };
      for (const id of [...steps,target]) {
        if (!Object.hasOwn(tests,id) || typeof tests[id] !== 'function') throw Error('Missing test');
      }
      for (const id of steps) await tests[id](ctx);
      try {
        await tests[target](ctx);
        return;
      } catch (error) {
        if (!(error instanceof Error) || error.message !== expected) throw error;
      }
    }
    process.stdout.write('matched');
    return;
  }

  const cwd = mkdtempSync(join(tmpdir(), 'repro-'));
  try {
    const env = { __proto__:null, TEMP:cwd, TMP:cwd, TMPDIR:cwd, TZ:'UTC', LANG:'C', ...job.env };
    if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
    const result = spawnSync(process.execPath, [path, '--trial'], {
      cwd, env, timeout, windowsHide:true, shell:false, encoding:'utf8', killSignal:'SIGKILL', maxBuffer:16384
    });
    if (result.error || result.status !== 0) throw Error('Unexpected error, setup failure or timeout');
    if (result.stdout === 'matched') {
      console.log('FAIL ' + target + ':', expected);
      process.exitCode = 1;
    } else if (!result.stdout) console.log('PASS', target, '(not reproduced)');
    else throw Error('Unexpected worker output');
  } finally {
    rmSync(cwd, { recursive:true, force:true, maxRetries:2 });
  }
}

export function reproScript(config, witness, outPath) {
  const check = inspectClaim(config, witness);
  if (check.status !== 'matched') throw Error(check.status);
  if (!outPath.endsWith('.mjs')) throw Error('Use an .mjs output path');
  const steps = witness.retained.filter(f => f.startsWith('step:')).map(f => f.slice(5));
  const env = Object.fromEntries(witness.retained.filter(f => f.startsWith('env:'))
    .map(f => [f.slice(4), config.env[f.slice(4)]]));
  const suite = relative(dirname(resolve(outPath)), suitePath(config.suite)).split('\\').join('/');
  const job = { native:config.adapter === 'node-test', suite, target:config.target,
    expected:witness.expectedError, steps, env, timeout:config.timeoutMs };
  const nativeCode = job.native ? readFileSync(new URL('./native.js', import.meta.url),'utf8') : '';
  return `// One trial of a trusted local suite. Review the embedded settings before sharing.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
${nativeCode}
${reproduce.toString()}
try {
  await reproduce(JSON.parse(${JSON.stringify(JSON.stringify(job))}));
} catch (error) {
  console.error(error?.message ?? 'Unexpected failure');
  process.exitCode = 2;
}
`;
}
