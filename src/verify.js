import { measure } from './classify.js';
import { graphFingerprint } from './graph.js';
import { claimOf, fingerprint } from './config.js';

/** Validate the claim and both digests before using the local suite. */
export function inspectClaim(config, witness) {
  const retained = claimOf(witness, config);
  const suiteSha256 = fingerprint(config);
  if (suiteSha256 !== witness.suiteSha256) return { status: 'rejected-suite-changed', suiteSha256 };
  let graphSha256;
  try {
    graphSha256 = graphFingerprint(config);
  } catch (error) {
    return { status: 'inconclusive', suiteSha256, reason: error.message };
  }
  if (graphSha256 !== witness.graphSha256) {
    return { status: 'rejected-suite-changed', suiteSha256, graphSha256 };
  }
  return { status: 'matched', retained, suiteSha256, graphSha256 };
}

/** No search imports or cached observations. Each row gets new child processes. */
export function verify(config, witness, run, observe = () => {}) {
  const integrity = inspectClaim(config, witness);
  if (integrity.status !== 'matched') return integrity;
  const { retained, suiteSha256, graphSha256 } = integrity;
  const { expectedError } = witness;
  const check = measure({ ...config, expectedError }, performance.now() + 60000, run);
  const reproduction = check(retained);
  observe({ kind: 'reproduction', row: structuredClone(reproduction) });
  const removals = retained.map((removed, i) => {
    const row = { removed, ...check(retained.filter((_, j) => i !== j)) };
    observe({ kind: 'removal', row: structuredClone(row) });
    return row;
  });
  const uncertain = [reproduction, ...removals].some(row => !['pass','fail'].includes(row.verdict));
  let status = 'verified';
  if (reproduction.verdict === 'pass') status = 'rejected-reproduction';
  else if (removals.some(row => row.verdict === 'fail')) status = 'rejected-minimality';
  else if (uncertain) status = 'inconclusive';
  return { status, target: config.target, expectedError, suiteSha256, graphSha256, retained,
    plannedPerRow: config.repeats, reproduction, removals };
}
