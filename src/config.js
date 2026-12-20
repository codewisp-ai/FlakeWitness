import { openSync, closeSync, readSync, fstatSync, realpathSync, statSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';

export const limit = 256 * 1024;
export function valid(ok, field) {
  if (!ok) throw Error('Invalid ' + field);
}

export function parse(input) {
  const bytes = Buffer.from(input);
  valid(bytes.length <= limit, 'size');
  const raw = new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(bytes);
  valid(!raw.startsWith('\uFEFF'), 'BOM');
  const value = JSON.parse(raw);
  // Tokenize only after syntax validation. Compare decoded keys per object.
  const stack = [];
  for (const [token] of raw.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}]/g)) {
    if (token === '{') stack.push(new Set());
    else if (token === '}') stack.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      valid(!stack.at(-1).has(key), 'duplicate key');
      stack.at(-1).add(key);
    }
  }
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    valid(!Object.is(item, -0), 'negative zero');
    if (item && typeof item === 'object') {
      for (const child of Object.values(item)) pending.push(child);
    }
  }
  return value;
}

export function readBytes(path) {
  valid(statSync(path).isFile(), 'file');
  const fd = openSync(path, 'r');
  try {
    valid(fstatSync(fd).isFile(), 'file');
    const buf = Buffer.alloc(limit + 1);
    let offset = 0;
    while (offset < buf.length) {
      const count = readSync(fd, buf, offset, buf.length - offset, null);
      if (!count) break;
      offset += count;
    }
    valid(offset <= limit, 'file size');
    return buf.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

export const readDocument = path => parse(readBytes(path));

export function shape(obj, keys) {
  valid(obj && Object.getPrototypeOf(obj) === Object.prototype &&
    Object.keys(obj).every(key => keys.includes(key)), 'fields');
}

export function suitePath(suite) {
  valid(typeof suite === 'string' && suite.endsWith('.mjs') && !suite.includes('\0')
    && !isAbsolute(suite) && !/^[a-z]:/i.test(suite), 'suite');
  const root = realpathSync(process.cwd());
  const path = realpathSync(resolve(root, suite));
  const rel = relative(root, path);
  valid(!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
    && path.endsWith('.mjs') && statSync(path).isFile(), 'suite path');
  return path;
}

export function fingerprint(config) {
  return createHash('sha256').update(readFileSync(suitePath(config.suite))).digest('hex');
}

export const label = s => typeof s === 'string' && [...s].length >= 1 && [...s].length <= 120
  && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u.test(s);
export const messageOK = s => typeof s === 'string' && s.length > 0 && [...s].length <= 200;
const reserved = /^(?:PATH|PATHEXT|COMSPEC|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR|NODE_OPTIONS|NODE_PATH|NODE_CHANNEL_FD|NODE_CHANNEL_SERIALIZATION_MODE|NODE_V8_COVERAGE|NODE_EXTRA_CA_CERTS|NODE_REDIRECT_WARNINGS|OPENSSL_CONF|LD_.*|DYLD_.*)$/i;

export function configOf(doc) {
  shape(doc, ['schemaVersion','adapter','suite','target','expectedError','sequence','env','repeats','timeoutMs','candidateLimit']);
  const { schemaVersion, adapter, suite, target, expectedError = null, sequence, env,
    repeats = 5, timeoutMs = 5000, candidateLimit = 80 } = doc;
  valid(schemaVersion === 3 && ['suite','node-test'].includes(adapter) && label(target), 'version or target');
  suitePath(suite);
  valid(expectedError === null || messageOK(expectedError), 'expectedError');
  valid(Array.isArray(sequence) && sequence.length <= 64 && sequence.every(label)
    && !sequence.includes(target) && new Set(sequence).size === sequence.length, 'sequence');
  valid(env && Object.getPrototypeOf(env) === Object.prototype, 'env');
  const keys = Object.keys(env).sort();
  valid(keys.length <= 16 && new Set(keys.map(k => k.toUpperCase())).size === keys.length, 'env keys');
  for (const key of keys) {
    valid(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key) && !reserved.test(key), 'env key');
    valid(typeof env[key] === 'string' && env[key].length <= 256
      && !env[key].includes('\0') && !/\p{Cs}/u.test(env[key]), 'env value');
  }
  for (const [name, n, min, max] of [['repeats', repeats, 1, 10],
    ['timeoutMs', timeoutMs, 50, 10000], ['candidateLimit', candidateLimit, 1, 120]]) {
    valid(Number.isInteger(n) && n >= min && n <= max, name);
  }
  return { schemaVersion, adapter, suite, target, expectedError, sequence,
    env: Object.fromEntries(keys.map(k => [k, env[k]])), repeats, timeoutMs, candidateLimit };
}

export function seedOf(config) {
  return [...config.sequence.map(id => 'step:' + id), ...Object.keys(config.env).sort().map(k => 'env:' + k)];
}

export function subset(ids, seed) {
  valid(Array.isArray(ids) && ids.length <= seed.length && ids.every(id => typeof id === 'string')
    && JSON.stringify(ids) === JSON.stringify(seed.filter(id => ids.includes(id))), 'ordered factors');
  return ids;
}

export function claimOf(doc, config) {
  shape(doc, ['adapter','config','suiteSha256','graphSha256','expectedError','retained','observedRuns']);
  valid(typeof doc.graphSha256 === 'string', 'graph fingerprint');
  valid(doc.adapter === config.adapter && typeof doc.suiteSha256 === 'string', 'adapter or fingerprint');
  valid(messageOK(doc.expectedError) && (config.expectedError === null ||
    doc.expectedError === config.expectedError), 'expectedError');
  valid(JSON.stringify(configOf(doc.config)) === JSON.stringify(config), 'configuration');
  valid(Number.isSafeInteger(doc.observedRuns) && doc.observedRuns >= 0, 'observedRuns');
  return subset(doc.retained, seedOf(config));
}
