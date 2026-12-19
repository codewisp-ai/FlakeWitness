import { trial, override, assertions } from '../src/runner.js';

console.log('FlakeWitness | checkout | Node assert');
for (const ids of [[], ['login'], [override], ['login', override]]) {
  const result = trial('checkout', ids);
  console.log((ids.join(' + ') || 'target alone').padEnd(26), result.toUpperCase(),
    result === 'fail' ? assertions.checkout : '');
  if (result !== (ids.length === 2 ? 'fail' : 'pass')) process.exitCode = 1;
}
console.log('Replay the saved witness with npm run replay');
