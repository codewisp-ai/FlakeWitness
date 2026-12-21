import { readFileSync } from 'node:fs';
import { verify } from '../src/verify.js';

// Legacy clients receive bare {probe} lines and an unwrapped final object.
// Event clients (job.events) receive versioned, sequenced lines and a wrapped result.
const started = performance.now();
let seq = 0;
const write = value => process.stdout.write(JSON.stringify(value) + '\n');
const ms = () => Math.round(performance.now() - started);
let events = false;
const event = (type, data = {}) => { if (events) write({ v: 1, seq: ++seq, ms: ms(), type, ...data }); };
const finish = result => events ? event('complete', { result }) : write(result);

async function traced(config, witness) {
  event('phase', { phase: 'trace', state: 'start' });
  try {
    const { explain } = await import('../src/explain.js');
    const explanation = explain(config, witness);
    event('phase', { phase: 'trace', state: 'end', supported: explanation.supported });
    return explanation;
  } catch {
    // A failed optional trace never erases confirmed verification.
    event('phase', { phase: 'trace', state: 'end', supported: false });
    return { supported: false, reason: 'The state trace could not be completed.' };
  }
}

try {
  const job = JSON.parse(readFileSync(0, 'utf8'));
  events = job.events === true;
  const { config, witness } = job;
  if (witness) {
    event('phase', { phase: 'verify', state: 'start' });
    const verification = verify(config, witness, undefined, row => event('verify-row', row));
    event('phase', { phase: 'verify', state: 'end', status: verification.status });
    const explanation = job.trace === true && verification.status === 'verified' ? await traced(config, witness) : null;
    finish({ ...verification, config, explanation });
  } else {
    const { find } = await import('../src/find.js');
    event('phase', { phase: 'search', state: 'start' });
    const result = find(config,
      probe => events ? event('probe', { probe }) : write({ probe }),
      (factors, probe) => event('accept', { factors, probe }));
    const searchMs = ms();
    event('phase', { phase: 'search', state: 'end', status: result.status });
    let verification = null, explanation = null, verifyMs = null, traceMs = null;
    if (result.witness) {
      event('phase', { phase: 'verify', state: 'start' });
      verification = verify(config, result.witness, undefined, row => event('verify-row', row));
      verifyMs = ms() - searchMs;
      event('phase', { phase: 'verify', state: 'end', status: verification.status });
      if (verification.status === 'verified') {
        const before = ms();
        explanation = await traced(config, result.witness);
        traceMs = ms() - before;
      }
    }
    finish({ config, ...result, verification, explanation,
      timing: { searchMs, verifyMs, traceMs, totalMs: ms() } });
  }
} catch {
  finish({ error: 'Invalid witness or configuration' });
}
