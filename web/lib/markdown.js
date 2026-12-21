import { redact, outcomeSummary, confidenceText, describeState, labelOf } from './derive.js';

// Keep every dynamic value inside a single-line code span.
export function code(text) {
  const value = redact(text, 240).replaceAll('|', '\\|');
  const fence = '`'.repeat(1 + Math.max(0, ...(value.match(/`+/g) ?? []).map(s => s.length)));
  return value.startsWith('`') || value.endsWith('`') ? fence + ' ' + value + ' ' + fence : fence + value + fence;
}
const icon = v => v === 'fail' ? '🔴 FAIL' : v === 'pass' ? '🟢 PASS' : '🟡 ' + code(v);

/** Built only from evidence already on screen. Never executes anything. Environment values are omitted. */
export function buildReport({ config, witness, verification, explanation, origin = 'Local FlakeWitness workspace' }) {
  const verified = verification?.status === 'verified';
  const declared = config.sequence.length + Object.keys(config.env).length;
  const out = ['## FlakeWitness · ' + code(config.target), '',
    '**Error:** ' + code(witness.expectedError),
    '**Verdict:** ' + (verification?.status ?? 'not verified'),
    '**Adapter:** ' + config.adapter,
    '**Retained factors:** ' + (witness.retained.map(code).join(' + ') || '(none)'), '',
    'Declared factors: ' + declared + '. Recorded search trials (claimed, unverified): ' + witness.observedRuns + '.',
    '_Source: ' + origin + '. Compiled from results already collected. No new runs._', ''];
  if (verified && explanation?.supported) {
    out.push('### Observed state accesses', '');
    for (const h of explanation.handoffs) out.push('- ' + code(h.from) + ' left ' + code(describeState(h)) + ' that ' + code(h.to) + ' read.');
    for (const e of explanation.envReads) out.push('- ' + code(e.phase) + ' read environment key ' + code(e.key) + '.');
    for (const f of explanation.unexplained) out.push('- No observed handoff for ' + code(labelOf(f)) + '.');
    out.push('', 'Observed in one instrumented run. It names shared state the target consumed. It does not prove cause.', '');
  } else if (verified) out.push('### Observed state accesses', '', 'Not available: ' + redact(explanation?.reason ?? 'no trace'), '');
  if (verification?.reproduction) {
    out.push('### Independent verification', '', '| Experiment | Result | Runs |', '|---|---|---|');
    for (const row of [verification.reproduction, ...verification.removals]) {
      const bound = confidenceText(row);
      out.push('| ' + (row.removed ? 'Remove ' + code(row.removed) : 'All retained') + ' | ' + icon(row.verdict) +
        (bound ? ' (' + bound + ')' : '') + ' | ' + outcomeSummary(row.outcomes, verification.plannedPerRow) + ' |');
    }
    out.push('');
  }
  out.push(verified ? 'Verified in these runs. 1-minimal under this configuration. Other failing sets may exist.'
    : 'This claim was not verified. No minimality statement is made.', '',
    'Claimed suite SHA-256: ' + code(witness.suiteSha256), '',
    'Claimed graph SHA-256: ' + code(witness.graphSha256),
    verification?.suiteSha256 ? '\nCurrent suite SHA-256: ' + code(verification.suiteSha256) : '', '',
    'Fingerprints detect change. They do not authenticate an author.', '');
  return out.join('\n');
}
