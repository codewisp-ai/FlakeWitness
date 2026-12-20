import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { suitePath } from './config.js';

const worker = fileURLToPath(new URL('./worker.js', import.meta.url));

/** A single fresh child. Missing expectedError is resolved by find on the seed. */
export function trial(config, factors, trialIndex = 0, timeout = config.timeoutMs) {
  let cwd;
  try {
    cwd = mkdtempSync(join(tmpdir(), 'flakewitness-'));
    const env = { __proto__: null, TEMP: cwd, TMP: cwd, TMPDIR: cwd, TZ: 'UTC', LANG: 'C' };
    if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
    const steps = [];
    for (const token of factors) {
      if (token.startsWith('step:')) steps.push(token.slice(5));
      else {
        const key = token.slice(4);
        env[key] = config.env[key];
      }
    }
    const input = JSON.stringify({ adapter: config.adapter, suitePath: suitePath(config.suite),
      target: config.target, steps, trialIndex, timeout });
    const result = spawnSync(process.execPath, [worker], {
      cwd, env, input, timeout, killSignal: 'SIGKILL', maxBuffer: 16384,
      shell: false, windowsHide: true, encoding: 'utf8'
    });
    if (result.error?.code === 'ETIMEDOUT' ||
        (result.status === 3 && result.stdout?.trim() === 'timeout')) return 'timeout';
    if (result.error) return result.error.code === 'ENOBUFS' ? 'crash' : 'setup';
    const output = result.stdout.trim();
    if (result.status === 0 && output === 'pass') return 'pass';
    if (result.status === 2 && output === 'setup') return 'setup';
    if (result.status === 1) {
      let record;
      try { record = JSON.parse(output); } catch { return 'crash'; }
      if (typeof record?.message === 'string') {
        return record.message === config.expectedError ? 'fail' : 'different:' + record.message;
      }
    }
    return 'crash';
  } catch {
    return 'setup';
  } finally {
    if (cwd) rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}
