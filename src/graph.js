import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { suitePath } from './config.js';

const loader = new URL('./graph-loader.mjs', import.meta.url).href;
// ESM links every static dependency before evaluating the first import.
// Exit in that first dependency, before any suite or helper body can run.
const stop = 'data:text/javascript,' + encodeURIComponent(
  "import {writeSync} from 'node:fs';writeSync(1,'linked');process.exit(0)"
);

export function graphFingerprint(config) {
  const entry = pathToFileURL(suitePath(config.suite)).href;
  const source = 'import ' + JSON.stringify(stop) + '; import ' + JSON.stringify(entry);
  const env = { TZ: 'UTC', LANG: 'C' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const result = spawnSync(process.execPath, [
    '--experimental-loader', loader, '--input-type=module', '--eval', source
  ], { env, timeout: 10000, killSignal: 'SIGKILL', maxBuffer: 262144,
    windowsHide: true, shell: false, encoding: 'utf8' });
  const records = result.stdout?.split('\n') ?? [];
  if (result.status !== 0 || records.pop() !== 'linked' || !records.length) {
    throw Error('Cannot fingerprint static imports. Check local paths, module syntax and graph limits.');
  }
  return createHash('sha256').update(JSON.stringify(records.sort())).digest('hex');
}
