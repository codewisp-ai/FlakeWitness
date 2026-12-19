import { trial } from './runner.js';

/** Repeat a candidate without carrying any child state across runs. */
export function measure(config, deadline, run = trial) {
  return factors => {
    const outcomes = [];
    for (let i = 0; i < config.repeats; i++) {
      const remaining = Math.floor(deadline - performance.now());
      if (remaining < 1) break;
      outcomes.push(run(config.scenario, factors, i, Math.min(remaining, config.timeoutMs)));
    }
    const complete = outcomes.length === config.repeats && performance.now() <= deadline;
    const verdict = !complete ? 'budget'
      : new Set(outcomes).size > 1 ? 'mixed' : outcomes[0];
    return { verdict, runs: outcomes.length, outcomes };
  };
}
