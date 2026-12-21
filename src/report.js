import { explain } from './explain.js';

// Keep test labels, error messages and trace text inside single-line code spans.
function code(text) {
  const value = text.replace(/[\r\n]/g, ' ').replaceAll('|','\\|');
  const fence = '`'.repeat(1 + Math.max(0, ...(value.match(/`+/g) ?? []).map(s => s.length)));
  return value.startsWith('`') || value.endsWith('`') ? fence+' '+value+' '+fence : fence+value+fence;
}
const icon = v => v === 'fail' ? '🔴 FAIL' : v === 'pass' ? '🟢 PASS' : '🟡 ' + code(v);

export function report(config, witness, verification) {
  const verified = verification.status === 'verified';
  const out = ['## FlakeWitness · ' + code(config.target), '',
    '**Error:** ' + code(witness.expectedError),
    '**Verdict:** ' + verification.status,
    '**Retained factors:** ' + (witness.retained.map(code).join(' + ') || '(none)'), '',
    'Declared factors: ' + (config.sequence.length + Object.keys(config.env).length) +
    '. Recorded search trials (unverified): ' + witness.observedRuns + '.', ''];
  if (verified) {
    const ex = explain(config,witness);
    out.push('### Observed state accesses', '');
    if (ex.supported) out.push(...ex.lines.map(line => '- ' + code(line)), '', ex.caveat, '');
    else out.push(ex.reason, '');
  }
  if (verification.reproduction) {
    out.push('### Independent verification', '', '| Experiment | Result | Runs |', '|---|---|---|');
    for (const row of [verification.reproduction, ...verification.removals]) {
      const extra = row.failureRateUpperBound95 === undefined ? ''
        : ' (95% upper bound ' + (100 * row.failureRateUpperBound95).toFixed(1) + '%)';
      out.push('| ' + (row.removed ? 'Remove ' + code(row.removed) : 'All retained') +
        ' | ' + icon(row.verdict) + extra + ' | ' + row.runs + '/' + verification.plannedPerRow + ' |');
    }
    out.push('');
  }
  if (verified) out.push('Verified in these runs. 1-minimal under this configuration. Other failing sets may exist.', '');
  else out.push('This claim was not verified.', '');
  out.push('Claimed suite SHA-256: ' + code(witness.suiteSha256), '',
    'Claimed graph SHA-256: ' + code(witness.graphSha256), '');
  return out.join('\n');
}
