import { run } from 'node:test';

const setup = [2, 'setup'];

// A successful file wrapper, skipped test or failed precursor is never evidence
// about the target. Consume the entire stream to catch late or duplicate events.
export async function nativeResult(events, names) {
  let next = 0;
  let result;
  let invalid = false;
  for await (const { type, data } of events) {
    if (type === 'test:cancel') {
      invalid = true;
      continue;
    }
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    if (data.skip && !names.includes(data.name)) continue;
    if (data.nesting !== 0 || data.skip || data.todo || data.details?.type === 'suite'
        || data.name !== names[next]) {
      invalid = true;
      continue;
    }
    next++;
    if (next < names.length) {
      if (type !== 'test:pass') invalid = true;
      continue;
    }
    if (type === 'test:pass') result = [0, 'pass'];
    else {
      const error = data.details?.error;
      if (error?.failureType !== 'testCodeFailure' || typeof error.cause?.message !== 'string') {
        invalid = true;
      } else {
        result = [1, JSON.stringify({ message: error.cause.message })];
      }
    }
  }
  return invalid || !result ? setup : result;
}

export async function nativeTrial({ suitePath, target, steps, timeout }) {
  const names = [...steps, target];
  const testNamePatterns = names.map(name =>
    new RegExp('^' + name.replace(/[.*+?^${}|[\]\\]/g, '\\$&') + '$'));
  // Give run() a chance to terminate its file subprocess before the outer kill.
  const signal = AbortSignal.timeout(Math.max(1, Math.floor(timeout - performance.now() - 100)));
  const events = run({ files: [suitePath], testNamePatterns, signal });
  const result = await nativeResult(events, names);
  return signal.aborted ? [3, 'timeout'] : result;
}
