import { openSync, closeSync, readSync, fstatSync } from 'node:fs';
import { assertions, override } from './runner.js';

function requireValid(condition, field) {
  if (!condition) throw Error('Invalid ' + field);
}

export function readDocument(path) {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(256 * 1024 + 1);
    requireValid(fstatSync(fd).isFile(), 'file');
    let size = 0;
    while (size < buf.length) {
      const count = readSync(fd, buf, size, buf.length - size, null);
      if (!count) break;
      size += count;
    }
    requireValid(size < buf.length, 'file size');
    return parse(new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(buf.subarray(0, size)));
  } finally {
    closeSync(fd);
  }
}

export function parse(raw) {
  const value = JSON.parse(raw);
  // JSON.parse collapses duplicate keys. Scan validated tokens, decoding escapes.
  const stack = [];
  for (const [token] of raw.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}]/g)) {
    if (token === '{') stack.push(new Set());
    else if (token === '}') stack.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      requireValid(!stack.at(-1).has(key), 'duplicate key');
      stack.at(-1).add(key);
    }
  }
  return value;
}

function shape(obj, fields) {
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).every(key => fields.includes(key)), 'fields');
}

export function configOf(obj) {
  shape(obj, ['schemaVersion','scenario','sequence','env','repeats','timeoutMs','candidateLimit']);
  const { schemaVersion, scenario, sequence, env, repeats = 7, timeoutMs = 10000, candidateLimit = 80 } = obj;
  requireValid(schemaVersion === 1, 'schemaVersion');
  requireValid(typeof scenario === 'string' && Object.hasOwn(assertions, scenario), 'scenario');
  requireValid(Array.isArray(sequence) && sequence.length <= 12 &&
    sequence.every(id => typeof id === 'string' && /^(login|logout|broken|read[1-9])$/.test(id))
    && new Set(sequence).size === sequence.length, 'sequence');
  requireValid(env === null || env === override, 'env');
  for (const [key, n, max] of [['repeats', repeats, 7], ['timeoutMs', timeoutMs, 10000],
    ['candidateLimit', candidateLimit, 80]]) {
    requireValid(Number.isInteger(n) && n >= 1 && n <= max, key);
  }
  return { schemaVersion, scenario, sequence, env, repeats, timeoutMs, candidateLimit };
}

export const seedOf = config => config.sequence.concat(config.env ? [config.env] : []);

export function claimOf(doc, config) {
  shape(doc, ['adapter','config','expectedAssertion','retained','observedRuns']);
  requireValid(doc.adapter === 'node-assert-v1' && doc.expectedAssertion === assertions[config.scenario],
    'assertion or adapter');
  requireValid(JSON.stringify(configOf(doc.config)) === JSON.stringify(config), 'scenario configuration');
  const ids = doc.retained;
  const seed = seedOf(config);
  requireValid(Array.isArray(ids) && ids.length <= seed.length &&
    JSON.stringify(ids) === JSON.stringify(seed.filter(id => ids.includes(id))), 'retained factors');
  requireValid(Number.isSafeInteger(doc.observedRuns) && doc.observedRuns >= 0, 'run count');
  return ids;
}
