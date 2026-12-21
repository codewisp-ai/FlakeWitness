import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Reserve stdout for the parent. Ordinary suite logging goes to capped stderr.
console.log = console.info = console.debug = console.error;
async function execute() {
  const job = JSON.parse(readFileSync(0, 'utf8'));
  if (job.adapter === 'node-test') {
    const { nativeTrial } = await import('./native.js');
    return nativeTrial(job);
  }
  if (job.trace) {
    const { tracedTrial } = await import('./trace.js');
    return tracedTrial(job);
  }
  const { suitePath, target, steps, trialIndex } = job;
  const { tests } = await import(pathToFileURL(suitePath).href);
  if (!tests || ![null, Object.prototype].includes(Object.getPrototypeOf(tests))) throw Error();
  const ctx = { cwd: process.cwd(), trialIndex };
  for (const id of [...steps, target]) {
    if (!Object.hasOwn(tests, id) || typeof tests[id] !== 'function') throw Error();
  }
  for (const id of steps) await tests[id](ctx);
  try {
    await tests[target](ctx);
    return [0, 'pass'];
  } catch (error) {
    if (!(error instanceof Error) || typeof error.message !== 'string') return [3, 'crash'];
    return [1, JSON.stringify({ message: error.message })];
  }
}

const [code, output] = await execute().catch(() => [2, 'setup']);
process.exitCode = code;
process.stdout.write(output + '\n');
