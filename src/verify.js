import { measure } from './classify.js';
import { assertions } from './runner.js';

/** Rebuild the entire removal matrix. No search observations enter this API. */
export function verify(config, retained, run) {
  const check = measure(config, performance.now() + 60000, run);
  const reproduction = check(retained);
  const removals = retained.map((removed, i) => ({
    removed, ...check(retained.filter((_, j) => i !== j))
  }));
  const uncertain = [reproduction, ...removals].some(row => !['pass','fail'].includes(row.verdict));
  let status = 'verified';
  if (reproduction.verdict === 'pass') status = 'rejected-reproduction';
  else if (removals.some(row => row.verdict === 'fail')) status = 'rejected-minimality';
  else if (uncertain) status = 'inconclusive';
  return { status, scenario: config.scenario, expectedAssertion: assertions[config.scenario],
    retained, plannedPerRow: config.repeats, reproduction, removals };
}
