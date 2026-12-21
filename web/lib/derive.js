// Pure derivations for the workspace. Every number shown comes from measured evidence.

export const seedOf = config => [...config.sequence.map(id => 'step:' + id),
  ...Object.keys(config.env).sort().map(k => 'env:' + k)];

export const labelOf = token => token.replace(/^(step|env):/, '');
export const kindOf = token => token.startsWith('env:') ? 'env' : 'step';

/** Strip control characters, bidi marks and overlong text before display. */
export function redact(text, max = 200) {
  const clean = String(text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim();
  return [...clean].length > max ? [...clean].slice(0, max - 1).join('') + '…' : clean;
}

export function reductionPercent(initial, retained) {
  if (!Number.isFinite(initial) || initial <= 0 || retained === null || retained === undefined) return null;
  return Math.round(1000 * (initial - retained) / initial) / 10;
}

const categoryOf = outcome => outcome === 'fail' ? 'exact'
  : outcome === 'pass' ? 'pass'
  : outcome.startsWith('different:') ? 'different'
  : ['timeout', 'crash', 'setup'].includes(outcome) ? outcome : 'other';
const noun = { exact: 'exact failure', pass: 'passed', different: 'different error', timeout: 'timed out',
  crash: 'crashed', setup: 'setup error', other: 'other' };

/** "2 passed · 1 different error · 3 of 3 executed". A bare repeat count is never shown. */
export function outcomeSummary(outcomes, planned) {
  const counts = {};
  for (const outcome of outcomes) counts[categoryOf(outcome)] = (counts[categoryOf(outcome)] ?? 0) + 1;
  const parts = Object.entries(counts).map(([key, n]) =>
    n + ' ' + noun[key] + (n > 1 && ['exact', 'different'].includes(key) ? 's' : ''));
  parts.push(outcomes.length + ' of ' + planned + ' executed');
  return parts.join(' · ');
}

export function confidenceText(row) {
  if (row.verdict !== 'pass' || typeof row.failureRateUpperBound95 !== 'number') return null;
  const pct = (100 * row.failureRateUpperBound95).toFixed(2).replace(/\.?0+$/, '');
  return 'Failure probability ≤ ' + pct + '% (one-sided 95%, ' + row.runs + ' clean runs)';
}
export const confidenceAssumption =
  'Assumes independent runs with a stable failure probability. This bounds one row only. It does not score the explanation.';

export function sumRuns(rows) { return rows.reduce((n, row) => n + (row?.runs ?? 0), 0); }

export function metrics(run) {
  const initial = run.config ? seedOf(run.config).length : 0;
  const retained = run.witness ? run.witness.retained.length : null;
  const v = run.verification;
  return {
    initial, retained,
    reduction: reductionPercent(initial, retained),
    searchRuns: sumRuns(run.probes),
    replayRuns: v?.reproduction ? sumRuns([v.reproduction, ...v.removals]) : null,
    elapsedMs: run.timing?.totalMs ?? run.elapsedMs ?? null
  };
}

/** Restore canonical order: ordered steps, then environment keys. */
export function canonical(tokens, seed) {
  return seed.filter(token => tokens.includes(token));
}

export function diffClaims(original, edited) {
  const changes = [];
  const removed = original.retained.filter(t => !edited.retained?.includes(t));
  const added = (edited.retained ?? []).filter(t => !original.retained.includes(t));
  for (const t of removed) changes.push({ field: 'retained', change: 'removed', value: t });
  for (const t of added) changes.push({ field: 'retained', change: 'added', value: t });
  if (!removed.length && !added.length && JSON.stringify(original.retained) !== JSON.stringify(edited.retained)) changes.push({ field: 'retained', change: 'changed' });
  if (JSON.stringify(original.config) !== JSON.stringify(edited.config)) changes.push({ field: 'config', change: 'changed' });
  for (const key of ['suiteSha256', 'graphSha256', 'observedRuns', 'expectedError', 'adapter']) {
    if (original[key] !== edited[key]) changes.push({ field: key, change: 'changed', from: original[key], to: edited[key] });
  }
  const extra = Object.keys(edited).filter(k => !Object.hasOwn(original, k));
  for (const k of extra) changes.push({ field: k, change: 'added-field' });
  return changes;
}

export function flipHex(digest) {
  if (typeof digest !== 'string' || !digest) return '0'.repeat(64);
  const first = digest[0] === '0' ? '1' : '0';
  return first + digest.slice(1);
}

export const statusInfo = {
  'seed-did-not-reproduce': ['This starting sequence passed.', 'A cleanup step may have hidden a smaller failing subset. Nothing was reduced.'],
  candidate: ['Search found a reproducer.', 'Independent verification has not confirmed it yet.'],
  verified: ['Verified in these runs under this configuration.', 'Removing each single retained factor passed every planned run. Other failing sets may exist.'],
  'rejected-reproduction': ['The edited combination passed.', 'The expected error did not reproduce in fresh runs.'],
  'rejected-minimality': ['A retained factor was not necessary.', 'The combination without it still produced the exact error.'],
  'rejected-suite-changed': ['The suite no longer matches the claim.', 'A recorded digest differs from the local files. No trials were run.'],
  inconclusive: ['The evidence is incomplete.', 'Some runs were mixed, a different error, timed out, crashed or could not be measured.']
};

export const verdictTone = status => status === 'verified' ? 'pass'
  : String(status).startsWith('rejected') ? 'fail' : status === 'candidate' ? 'info' : 'warn';

/** Which observed relationships belong to this factor? Uses structured trace data only. */
export function inspectFactor(token, explanation) {
  if (!explanation?.supported) return { observed: [], reads: [] };
  const name = labelOf(token);
  if (kindOf(token) === 'env') {
    return { observed: [], reads: explanation.envReads.filter(e => e.key === name) };
  }
  return { observed: explanation.handoffs.filter(h => h.from === name), reads: [] };
}

export function describeState(h) {
  return (h.kind === 'ctx' ? 'ctx.' : h.kind === 'global' ? 'globalThis.' : 'file ') + h.key;
}

/** Apply a probe/accept/verify/trace event to a run record. Pure. */
export function reduceRun(run, event) {
  const next = { ...run };
  switch (event.type) {
    case 'probe': next.probes = [...run.probes, event.probe]; break;
    case 'accept': next.accepted = [...run.accepted, { factors: event.factors, probe: event.probe }]; break;
    case 'phase': next.phase = event.state === 'start' ? event.phase : run.phase; break;
    case 'verify-row': next.verifyRows = [...run.verifyRows, event]; break;
    default: break;
  }
  return next;
}
export const emptyRun = () => ({ probes: [], accepted: [], verifyRows: [], phase: 'idle' });

export function describeEvent(event) {
  switch (event.type) {
    case 'phase':
      return event.state === 'start' ? ['start', event.phase + ' started'] : ['end', event.phase + (event.status ? ' · ' + event.status : '')];
    case 'probe': {
      const p = event.probe;
      return ['probe', p.factors.length + ' factors · ' + outcomeSummary(p.outcomes, p.runs)];
    }
    case 'accept': return ['accept', 'accepted ' + event.factors.length + ' factors (probe ' + event.probe + ')'];
    case 'verify-row':
      return ['verify', (event.row.removed ? 'without ' + event.row.removed : 'witness') + ' · ' +
        outcomeSummary(event.row.outcomes, event.row.runs)];
    default: return ['info', event.type];
  }
}
export const phaseOfEvent = event => event.type === 'verify-row' ? 'verify'
  : event.type === 'phase' ? event.phase : ['probe', 'accept'].includes(event.type) ? 'search' : 'info';

/** Which set did a probe change relative to the previous accepted set? */
export function whatChanged(probeFactors, accepted, probeIndex) {
  const prior = [...accepted].reverse().find(a => a.probe < probeIndex)?.factors ?? [];
  return {
    removed: prior.filter(t => !probeFactors.includes(t)),
    kept: probeFactors.filter(t => prior.includes(t)),
    added: probeFactors.filter(t => !prior.includes(t))
  };
}
