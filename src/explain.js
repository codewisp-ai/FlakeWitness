import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { suitePath } from './config.js';
import { inspectClaim } from './verify.js';

const worker = fileURLToPath(new URL('./worker.js', import.meta.url));
const STATE = { 'ctx-write': 'ctx', 'ctx-read': 'ctx', 'fs-write': 'file', 'fs-read': 'file',
  'global-write': 'global', 'global-read': 'global' };

/** One instrumented run of the retained factors in a fresh child and cwd. */
export function traceRun(config, retained) {
  const cwd = mkdtempSync(join(tmpdir(), 'flakewitness-explain-'));
  try {
    const env = { __proto__: null, TEMP: cwd, TMP: cwd, TMPDIR: cwd, TZ: 'UTC', LANG: 'C' };
    if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
    const steps = [];
    for (const token of retained) {
      if (token.startsWith('step:')) steps.push(token.slice(5));
      else env[token.slice(4)] = config.env[token.slice(4)];
    }
    const input = JSON.stringify({ adapter: config.adapter, suitePath: suitePath(config.suite),
      target: config.target, steps, trialIndex: 0, timeout: config.timeoutMs, trace: true });
    const result = spawnSync(process.execPath, [worker], { cwd, env, input, shell: false,
      windowsHide: true, timeout: config.timeoutMs, killSignal: 'SIGKILL', maxBuffer: 1 << 20, encoding: 'utf8' });
    if (result.status !== 0) return null;
    return JSON.parse(result.stdout.trim());
  } catch {
    return null;
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
  }
}

/** Turn raw access events into hand-offs: who left state behind, who consumed it. */
export function explain(config, witness) {
  if (config.adapter !== 'suite') {
    return { supported: false, reason: 'Causal tracing currently supports the suite adapter.' };
  }
  const check = inspectClaim(config, witness);
  if (check.status !== 'matched') return { supported: false, reason: check.status };
  const trace = traceRun(config, witness.retained);
  if (!trace) return { supported: false, reason: 'The traced run did not complete.' };
  if (trace.outcome !== 'fail' || trace.message !== witness.expectedError) {
    return { supported: true, reproducedInTrace: false, lines: [],
      caveat: 'The instrumented run did not reproduce the exact target error.' };
  }
  const order = [...witness.retained.filter(f => f.startsWith('step:')).map(f => f.slice(5)), config.target];
  const handoffs = [];
  for (const writer of trace.events.filter(e => STATE[e.kind] && e.kind.endsWith('write'))) {
    const w = order.indexOf(writer.phase);
    for (const reader of trace.events.filter(e => e.kind === writer.kind.replace('write', 'read')
        && e.key === writer.key && order.indexOf(e.phase) > w)) {
      handoffs.push({ from: writer.phase, to: reader.phase, kind: STATE[writer.kind], key: writer.key });
    }
  }
  const envReads = trace.events.filter(e => e.kind === 'env-read' &&
    witness.retained.includes('env:' + e.key)).map(e => ({ phase: e.phase, key: e.key }));
  const lines = [];
  const name = h => (h.kind === 'ctx' ? 'ctx.' : h.kind === 'global' ? 'globalThis.' : 'file ') + h.key;
  for (const h of handoffs) lines.push(`${h.from} leaves ${name(h)} behind, and ${h.to} reads it.`);
  for (const e of envReads) lines.push(`${e.phase} reads environment variable ${e.key}.`);
  const explained = new Set([...handoffs.flatMap(h => [h.from]), ...envReads.map(e => 'env:' + e.key)]);
  const unexplained = witness.retained.filter(f => !explained.has(f.startsWith('step:') ? f.slice(5) : f) &&
    !explained.has(f));
  return { supported: true, reproducedInTrace: trace.outcome === 'fail', message: trace.message,
    handoffs, envReads, unexplained, lines,
    caveat: 'One instrumented run observed these accesses. They suggest possible connections. Use independent replay to test the witness.' };
}
