import { search } from './search.js';
import { measure } from './classify.js';
import { trial } from './runner.js';
import { graphFingerprint } from './graph.js';
import { fingerprint, messageOK, seedOf } from './config.js';

export function find(config, onProbe = () => {}, onAccept = () => {}) {
  const suiteSha256 = fingerprint(config);
  const graphSha256 = graphFingerprint(config);
  let expectedError = config.expectedError;
  // Only the first seed run may establish identity. Never learn from a subset.
  let first = true;
  const check = measure(config, performance.now() + 60000, (_, factors, index, timeout) => {
    const result = trial({ ...config, expectedError }, factors, index, timeout);
    const capture = first && expectedError === null && result.startsWith('different:');
    first = false;
    if (capture && messageOK(result.slice(10))) {
      expectedError = result.slice(10);
      return 'fail';
    }
    return result;
  });
  const result = search(seedOf(config), factors => {
    const row = check(factors);
    onProbe(structuredClone({ factors, ...row }));
    return row;
  }, config.candidateLimit, onAccept);
  if (result.status !== 'candidate') return result;
  const observedRuns = result.observations.reduce((n, row) => n + row.runs, 0);
  return { ...result, witness: { adapter: config.adapter, config, suiteSha256, graphSha256,
    expectedError, retained: result.retained, observedRuns } };
}
