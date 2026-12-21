import { createRequire, syncBuiltinESMExports } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const require = createRequire(import.meta.url);
const fs = require('node:fs');
const READS = ['readFileSync', 'existsSync', 'statSync', 'lstatSync', 'readdirSync', 'accessSync'];
const WRITES = ['writeFileSync', 'appendFileSync', 'mkdirSync', 'unlinkSync', 'rmSync', 'renameSync',
  'copyFileSync', 'rmdirSync'];

/** Runs steps then target in this process and records which shared state each
 * phase touched. Observational only: it never decides a verdict. */
export async function tracedTrial({ suitePath, target, steps, trialIndex }) {
  const events = [];
  let phase = null;
  const cwd = process.cwd();
  const note = (kind, key) => {
    if (!events.some(e => e.phase === phase && e.kind === kind && e.key === key)) {
      events.push({ phase, kind, key });
    }
  };
  const where = p => {
    if (typeof p !== 'string' && !(p instanceof URL)) return null;
    const rel = relative(cwd, resolve(cwd, p instanceof URL ? fileURLToPath(p) : p));
    return isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) ? null : rel || '.';
  };
  for (const [names, kind] of [[READS, 'fs-read'], [WRITES, 'fs-write']]) {
    for (const name of names) {
      const original = fs[name];
      fs[name] = function (...args) {
        const path = where(args[0]);
        if (path && phase !== null) note(name === 'copyFileSync' ? 'fs-read' : kind, path);
        if (phase !== null && (name === 'copyFileSync' || name === 'renameSync')) {
          const dest = where(args[1]);
          if (dest) note('fs-write', dest);
        }
        return original.apply(this, args);
      };
    }
  }
  syncBuiltinESMExports();
  const realEnv = process.env;
  process.env = new Proxy(realEnv, {
    get(target_, key) {
      if (typeof key === 'string' && phase !== null) note('env-read', key);
      return Reflect.get(target_, key);
    }
  });

  const { tests } = await import(pathToFileURL(suitePath).href);
  for (const id of [...steps, target]) {
    if (!tests || !Object.hasOwn(tests, id) || typeof tests[id] !== 'function') throw Error('Invalid test');
  }
  const base = { cwd, trialIndex };
  const ctx = new Proxy(base, {
    set(t, key, value) { if (typeof key === 'string') note('ctx-write', key); return Reflect.set(t, key, value); },
    deleteProperty(t, key) { if (typeof key === 'string') note('ctx-write', key); return Reflect.deleteProperty(t, key); },
    get(t, key) {
      if (typeof key === 'string' && !['cwd', 'trialIndex', 'then', 'toJSON'].includes(key)) note('ctx-read', key);
      return Reflect.get(t, key);
    }
  });
  // Inspect descriptors without invoking getters that would invent read events.
  const snapshot = () => new Map(Object.entries(Object.getOwnPropertyDescriptors(globalThis))
    .filter(([, d]) => 'value' in d).map(([k, d]) => [k, d.value]));
  let known = snapshot();
  const diffGlobals = () => {
    const now = snapshot();
    for (const [k, v] of now) {
      if (known.has(k) && Object.is(known.get(k), v)) continue;
      note('global-write', k);
      const d = Object.getOwnPropertyDescriptor(globalThis, k);
      if (d && 'value' in d && d.configurable && d.writable) {
        let current = d.value;
        Object.defineProperty(globalThis, k, { configurable: true, enumerable: d.enumerable,
          get() { note('global-read', k); return current; },
          set(value) { note('global-write', k); current = value; } });
      }
    }
    known = snapshot();
  };
  let outcome = 'pass', message = null;
  for (const id of [...steps, target]) {
    phase = id;
    try {
      await tests[id](ctx);
    } catch (error) {
      outcome = id === target && error instanceof Error ? 'fail' : 'setup';
      message = error?.message ?? String(error);
      break;
    } finally {
      diffGlobals();
    }
  }
  return [0, JSON.stringify({ outcome, message, events })];
}
