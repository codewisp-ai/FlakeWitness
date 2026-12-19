import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../fixtures/scripts/trial.js', import.meta.url));
export const override = 'FW_MODE=strict';
export const assertions = Object.freeze({
  checkout: 'checkout.guest', environment: 'mode.default', order: 'session.clean',
  steady: 'steady.ready', mixed: 'cycle.ready', hang: 'hang.ready',
  crash: 'crash.ready', different: 'checkout.guest', constant: 'always.red'
});

/** @param {string[]} factors Ordered steps and optional strict mode. */
export function trial(scenario, factors, index = 0, timeout = 5000) {
  let cwd;
  try {
    cwd = mkdtempSync(join(tmpdir(), 'flakewitness-'));
    const env = { TEMP: cwd, TMP: cwd, TMPDIR: cwd, TZ: 'UTC', LANG: 'C' };
    if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
    if (factors.includes(override)) env.FW_MODE = 'strict';
    const steps = factors.filter(id => id !== override);
    const result = spawnSync(process.execPath, [script, scenario, String(index), ...steps], {
      cwd, env, timeout, killSignal: 'SIGKILL', maxBuffer: 4096,
      windowsHide: true, encoding: 'utf8', shell: false
    });
    if (result.error?.code === 'ETIMEDOUT') return 'timeout';
    if (result.error) return 'setup';
    const { status, stdout } = result;
    if (status === 0 && stdout === 'pass') return 'pass';
    if (status === 2 && stdout === 'setup') return 'setup';
    if (status === 1 && stdout) {
      return stdout === assertions[scenario] ? 'fail' : 'different:' + stdout;
    }
    return 'crash';
  } catch {
    return 'setup';
  } finally {
    if (cwd) rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}
