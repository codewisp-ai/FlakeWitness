import { trial } from './runner.js';

/** Exact one-sided 95% binomial upper bound after zero observed failures. */
export function failureRateUpperBound95(n) {
  if (!Number.isSafeInteger(n) || n < 1) throw RangeError('Expected a positive run count');
  return -Math.expm1(Math.log(0.05) / n);
}

/** Repeat a candidate without carrying any child state across runs. */
export function measure(config, deadline, run = trial) {
  return factors => {
    const outcomes = [];
    for (let i = 0; i < config.repeats; i++) {
      const remaining = Math.floor(deadline - performance.now());
      if (remaining < 1) break;
      outcomes.push(run(config, factors, i, Math.min(remaining, config.timeoutMs)));
    }
    const complete = outcomes.length === config.repeats && performance.now() <= deadline;
    const verdict = !complete ? 'budget'
      : new Set(outcomes).size > 1 ? 'mixed' : outcomes[0];
    const report = { verdict, runs: outcomes.length, outcomes };
    if (verdict === 'pass') report.failureRateUpperBound95 = failureRateUpperBound95(report.runs);
    return report;
  };
}
