import { createDecoder } from './lib/stream.js';
import { seedOf, labelOf, kindOf, redact, reductionPercent, outcomeSummary, confidenceText, confidenceAssumption,
  metrics, canonical, diffClaims, flipHex, statusInfo, verdictTone, inspectFactor, describeState, reduceRun, emptyRun,
  describeEvent, phaseOfEvent, whatChanged } from './lib/derive.js';
import { buildReport } from './lib/markdown.js';

const $ = id => document.getElementById(id);
const names = { checkout: 'Compound checkout', order: 'Welcome email', timezone: 'Invoice time zone',
  'stale-cache': 'Stale cache', stochastic: 'Cyclic failure' };

/** Safe DOM builder: strings become text nodes, never markup. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el[key] = value;
    else if (key === 'text') el.textContent = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  const add = kid => {
    if (Array.isArray(kid)) kid.forEach(add);
    else if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  };
  kids.forEach(add);
  return el;
}

const S = {
  presets: [], presetId: 'checkout', selected: new Set(), filter: '', showEnv: false, view: 'investigate',
  reqId: 0, busy: false, phase: 'idle', startedAt: 0, run: null, selFactor: null, selProbe: null, probeMode: 'accepted',
  claim: { text: '', result: null, resultText: null, error: '' }, add: '',
  log: [], logFilter: 'all', follow: true, logOpen: true, banner: ''
};
const base = () => S.presets.find(p => p.id === S.presetId).config;
const seed = () => seedOf(base());
const selectedTokens = () => seed().filter(t => S.selected.has(t));
function selectedConfig() {
  const b = base(), tokens = selectedTokens();
  return { ...b, sequence: b.sequence.filter(n => tokens.includes('step:' + n)),
    env: Object.fromEntries(Object.entries(b.env).filter(([k]) => tokens.includes('env:' + k))) };
}
const origText = () => S.run?.witness ? JSON.stringify(S.run.witness, null, 2) : '';
const claimEdited = () => !!S.run?.witness && S.claim.text !== origText();
const claimResultCurrent = () => S.claim.result && S.claim.resultText === S.claim.text;

function announce(text) { $('live').textContent = text; }
function download(name, text, type = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function copy(text, button) {
  const old = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
  catch { button.textContent = 'Copy blocked'; }
  setTimeout(() => { button.textContent = old; }, 1400);
}

// ---------- console ----------
const LOG_MAX = 1000;
const fmtMs = ms => ms === null ? '        ' : ('+' + (ms / 1000).toFixed(2) + 's').padStart(8);
function logLine(entry) {
  return h('div', { class: 'k-' + entry.tag }, h('span', { class: 't', text: fmtMs(entry.ms) + '  ' }),
    entry.phase.padEnd(7) + ' ' + entry.msg);
}
function addLog(phase, tag, msg, ms = null) {
  const entry = { phase, tag, msg: redact(msg, 300), ms };
  S.log.push(entry);
  if (S.log.length > LOG_MAX) S.log.shift();
  if (S.logFilter === 'all' || S.logFilter === phase) {
    const body = $('logBody');
    body.append(logLine(entry));
    while (body.childElementCount > LOG_MAX) body.firstElementChild.remove();
    if (S.follow) body.scrollTop = body.scrollHeight;
  }
}
function renderLog() {
  const body = $('logBody');
  body.replaceChildren(...S.log.filter(e => S.logFilter === 'all' || e.phase === S.logFilter).map(logLine));
  if (!body.childElementCount) body.append(h('span', { class: 't', text: 'No events yet. Start a diagnosis to see real executions here.' }));
  body.scrollTop = body.scrollHeight;
}
const visibleLogText = () => S.log.filter(e => S.logFilter === 'all' || e.phase === S.logFilter)
  .map(e => fmtMs(e.ms) + '  ' + e.phase.padEnd(7) + ' ' + e.msg).join('\n');

// ---------- rail ----------
function renderRail() {
  const b = base();
  $('title').textContent = names[S.presetId] ?? S.presetId;
  $('adapterLine').textContent = b.adapter === 'node-test' ? 'node:test adapter' : 'Suite adapter';
  $('target').textContent = b.target;
  $('expected').textContent = b.expectedError ?? 'Captured from the seed';
  $('meta').replaceChildren(...[['Suite', b.suite.split('/').pop()], ['Adapter', b.adapter], ['Repeats', b.repeats],
    ['Timeout', b.timeoutMs + ' ms'], ['Candidate limit', b.candidateLimit]].flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
  const row = token => {
    const name = labelOf(token);
    const box = h('input', { type: 'checkbox', value: token, 'aria-label': name });
    box.checked = S.selected.has(token);
    box.onchange = () => { box.checked ? S.selected.add(token) : S.selected.delete(token); selectionChanged(); };
    const value = kindOf(token) === 'env' ? h('span', { class: 'muted mono', text: '=' + (S.showEnv ? b.env[name] : '••••') }) : null;
    return h('li', { 'data-name': name.toLowerCase(), hidden: !!S.filter && !name.toLowerCase().includes(S.filter) },
      h('label', {}, box, name, value));
  };
  $('steps').replaceChildren(...b.sequence.map(n => row('step:' + n)));
  $('envs').replaceChildren(...Object.keys(b.env).sort().map(k => row('env:' + k)));
  $('reveal').textContent = S.showEnv ? 'Hide values' : 'Show values';
  $('reveal').setAttribute('aria-pressed', String(S.showEnv));
  updateCount();
}
function updateCount() {
  const total = seed().length;
  $('count').textContent = S.selected.size + ' of ' + total + ' factors selected' + (S.selected.size === 0 ? ' · empty seed' : '');
}
function selectionChanged() {
  updateCount();
  invalidate('Selection changed. Previous results were cleared.');
  renderAll();
}
function invalidate(note = '') {
  S.reqId++;
  S.run = null; S.selFactor = null; S.selProbe = null; S.phase = 'idle';
  S.claim = { text: '', result: null, resultText: null, error: '' };
  S.banner = note;
}

// ---------- header, metrics ----------
const shortStatus = { verified: 'Verified in these runs', 'seed-did-not-reproduce': 'Seed passed · nothing reduced',
  candidate: 'Candidate · not verified', inconclusive: 'Inconclusive' };
function verdictInfo() {
  if (S.busy) return ['info', 'Running · ' + S.phase];
  const run = S.run;
  if (!run) return ['', 'No investigation yet'];
  if (run.error) return ['fail', 'Run failed'];
  if (claimEdited()) {
    return claimResultCurrent() ? [verdictTone(S.claim.result.status), 'Edited claim · ' + S.claim.result.status]
      : ['warn', 'Edited claim · not verified'];
  }
  const status = run.verification?.status ?? run.status ?? (run.witness ? 'candidate' : 'inconclusive');
  return [verdictTone(status), shortStatus[status] ?? status];
}
function renderHero() {
  const [tone, text] = verdictInfo();
  const el = $('verdict');
  el.className = 'badge ' + tone;
  el.textContent = text;
  el.hidden = false;
  const b = $('banner');
  b.hidden = !S.banner;
  b.textContent = S.banner;
}
function elapsedMs() {
  if (S.busy) return performance.now() - S.startedAt;
  return S.run?.timing?.totalMs ?? S.run?.elapsedMs ?? null;
}
function renderMetrics() {
  const run = claimEdited()
    ? { ...S.run, witness: parsedClaim(), verification: claimResultCurrent() ? S.claim.result : null }
    : S.run ?? { probes: [], accepted: [] };
  const m = S.run?.config ? metrics(run) : { initial: selectedTokens().length, retained: null, reduction: null, searchRuns: 0, replayRuns: null };
  const sec = elapsedMs();
  const cell = (value, label, note) => h('div', { class: 'metric' }, h('b', { text: value }), h('span', { text: label }), note ? h('small', { text: note }) : null);
  const saved = S.run?.source === 'saved';
  $('metrics').replaceChildren(
    cell(m.initial, 'Original factors', S.run?.config ? null : 'selected'),
    cell(m.retained ?? '—', 'Retained', m.reduction === null ? null : m.reduction + '% reduction'),
    cell(saved ? '—' : (S.run ? m.searchRuns : '—'), 'Search trials', saved ? 'historical claim: ' + S.run.witness.observedRuns : 'measured executions'),
    cell(m.replayRuns ?? '—', 'Replay trials', 'fresh verification runs'),
    cell(sec === null ? '—' : (sec / 1000).toFixed(1) + ' s', 'Elapsed', 'measured, this browser'));
}
const lockables = () => ['run', 'saved', 'preset', 'selAll', 'selNone', 'selReset', 'filter'];
function renderLock() {
  for (const id of lockables()) $(id).disabled = S.busy;
  for (const box of document.querySelectorAll('#rail input[type=checkbox]')) box.disabled = S.busy;
  $('run').textContent = S.busy ? 'Running…' : 'Run diagnosis';
  $('share').disabled = S.busy || !S.run?.verification || claimEdited();
}

// ---------- history & probes ----------
const verdictClass = v => v === 'fail' ? 'v-fail' : v === 'pass' ? '' : v === 'mixed' ? 'v-mixed' : 'v-other';
function outcomeChip(outcome) {
  const kind = outcome === 'fail' ? 'fail' : outcome === 'pass' ? 'pass' : 'other';
  const glyph = outcome === 'fail' ? '✕ ' : outcome === 'pass' ? '✓ ' : '! ';
  const label = outcome === 'fail' ? 'exact failure' : outcome.startsWith('different:') ? 'different error' : outcome;
  return h('span', { class: 'chip ' + kind, title: outcome, text: glyph + label });
}
function renderHistory() {
  const run = S.run;
  $('mAccepted').setAttribute('aria-pressed', String(S.probeMode === 'accepted'));
  $('mProbes').setAttribute('aria-pressed', String(S.probeMode === 'probes'));
  const box = $('history');
  if (!run) { box.replaceChildren(h('p', { class: 'empty', text: 'Choose factors, then run a diagnosis. Each real search probe appears here as it finishes.' })); $('probeDetail').replaceChildren(); return; }
  if (run.source === 'saved') {
    box.replaceChildren(h('p', { class: 'empty', text: 'Saved witness loaded. Its recorded search count (' + run.witness.observedRuns + ') is historical and unverified. The replay trials below are fresh. Run a diagnosis for a live reduction.' }));
    $('probeDetail').replaceChildren(); return;
  }
  const total = metrics(run).initial;
  let items;
  if (S.probeMode === 'accepted' && run.accepted.length) {
    items = run.accepted.map(a => ({ index: a.probe - 1, label: 'Accepted · probe ' + a.probe, factors: a.factors, verdict: 'fail', summary: a.factors.length + ' factors' }));
  } else {
    items = run.probes.map((p, i) => ({ index: i, label: '#' + (i + 1) + (i === 0 ? ' seed' : p.factors.length === 0 ? ' empty set' : ''),
      factors: p.factors, verdict: p.verdict, summary: outcomeSummary(p.outcomes, p.runs) }));
  }
  if (S.probeMode === 'accepted' && !run.accepted.length && run.probes.length) {
    box.replaceChildren(h('p', { class: 'muted', text: 'Probe history (no accepted reductions recorded)' }));
  } else box.replaceChildren();
  for (const item of items) {
    const btn = h('button', { class: 'probe ' + verdictClass(item.verdict), 'aria-current': String(S.selProbe === item.index),
      onclick: () => { S.selProbe = item.index; renderHistory(); } },
      h('span', { class: 'n', text: item.factors.length }),
      h('span', {}, h('span', { text: item.label }), h('span', { class: 'bar' }, h('i', { style: null }))),
      h('span', { class: 'muted', text: item.summary }));
    btn.querySelector('i').style.width = Math.max(4, Math.round(100 * item.factors.length / Math.max(total, 1))) + '%';
    box.append(btn);
  }
  if (!items.length) box.append(h('p', { class: 'empty', text: S.busy ? 'Waiting for the first probe…' : 'No probes were recorded.' }));
  renderProbeDetail();
}
function renderProbeDetail() {
  const run = S.run, el = $('probeDetail');
  const p = run?.probes[S.selProbe];
  if (!p) { el.replaceChildren(); return; }
  const change = whatChanged(p.factors, run.accepted, S.selProbe + 1);
  const toks = (list, cls) => list.map(t => h('code', { class: 'tok ' + cls, text: t }));
  el.replaceChildren(
    h('p', {}, h('b', { text: 'Probe ' + (S.selProbe + 1) + ' · ' + p.verdict + ' · ' }), outcomeSummary(p.outcomes, p.runs)),
    h('div', { class: 'chips' }, p.outcomes.map(outcomeChip)),
    p.outcomes.find(o => o.startsWith('different:')) ? h('p', { class: 'muted', text: 'Error: ' + redact(p.outcomes.find(o => o.startsWith('different:')).slice(10)) }) : null,
    h('p', { class: 'muted', text: 'What changed from the previous accepted set' }),
    h('div', {}, toks(change.removed, 'gone'), toks(change.kept, 'kept'), toks(change.added, ''),
      !p.factors.length ? h('span', { class: 'muted', text: 'Empty set' }) : null));
}

// ---------- inspect a factor ----------
function removalRow(token) { return S.run?.verification?.removals?.find(r => r.removed === token); }
function chainRow(from, state, to, glyph) {
  return h('div', { class: 'chain' }, h('div', {}, h('small', { text: glyph === 'read' ? 'Consumer' : 'Writer' }), from),
    h('div', { class: 'arrow', 'aria-hidden': 'true', text: '→' }), h('div', {}, h('small', { text: 'Observed state' }), state),
    h('div', { class: 'arrow', 'aria-hidden': 'true', text: '→' }), h('div', {}, h('small', { text: 'Consumer' }), to));
}
function renderInspect() {
  const run = S.run, el = $('inspect');
  if (!run) { el.replaceChildren(h('p', { class: 'empty', text: 'After a verified run, select a retained factor to see its observed shared state and the fresh runs without it.' })); return; }
  if (!run.witness) {
    const [t, d] = statusInfo[run.status] ?? ['No witness.', ''];
    el.replaceChildren(h('p', {}, h('b', { text: t }), ' ', d)); return;
  }
  const retained = run.witness.retained;
  if (!retained.length) { el.replaceChildren(h('p', { text: 'The failure reproduced with no declared factors. There is nothing to inspect.' })); return; }
  const chips = h('div', { class: 'factor-chips', role: 'group', 'aria-label': 'Retained factors' }, retained.map(t =>
    h('button', { 'aria-pressed': String(S.selFactor === t), onclick: () => { S.selFactor = S.selFactor === t ? null : t; renderAll(); } }, labelOf(t))));
  const out = [chips];
  const t = S.selFactor;
  if (!t) out.push(h('p', { class: 'empty', text: 'Select one of the ' + retained.length + ' retained factors.' }));
  else {
    const ex = run.explanation;
    const { observed, reads } = inspectFactor(t, ex);
    out.push(h('h3', { text: 'Observed in one instrumented run' }));
    if (!ex) out.push(h('p', { class: 'muted', text: 'No state trace for this result. Verification above is unaffected.' }));
    else if (!ex.supported) out.push(h('p', { class: 'muted', text: 'Trace unavailable: ' + redact(ex.reason) }));
    else {
      for (const o of observed) out.push(chainRow(h('code', { text: o.from }), h('code', { text: describeState(o) }), h('code', { text: o.to }), 'write'));
      for (const r of reads) out.push(h('p', {}, h('span', { 'aria-hidden': 'true', text: '👁 ' }), h('code', { text: r.phase }), ' reads environment key ', h('code', { text: r.key }), '. An environment key has no writer.'));
      if (!observed.length && !reads.length) out.push(h('p', { class: 'muted', text: 'No observed handoff for this factor in the traced run.' }));
      out.push(h('p', { class: 'muted', text: ex.caveat }));
    }
    const row = removalRow(t);
    out.push(h('h3', { text: 'Without this factor · existing fresh runs' }));
    if (!row) out.push(h('p', { class: 'muted', text: 'No removal row exists for this result.' }));
    else {
      out.push(h('div', { class: 'chips' }, row.outcomes.map(outcomeChip)), h('p', { text: outcomeSummary(row.outcomes, run.verification.plannedPerRow) }),
        confidenceText(row) ? h('p', { class: 'muted', text: confidenceText(row) }) : null);
    }
    out.push(h('div', { class: 'row-actions' },
      h('button', { class: 'btn', onclick: () => { setView('evidence'); } }, 'Inspect existing runs (no execution)'),
      h('button', { class: 'btn primary', disabled: S.busy, title: 'Starts new executions', onclick: () => removeAndVerify(t) }, 'Create edited copy without this factor and verify (new runs)')));
  }
  el.replaceChildren(...out);
}

// ---------- evidence ----------
function currentEvidence() {
  const run = S.run;
  if (!run?.witness) return null;
  if (claimEdited()) {
    return claimResultCurrent()
      ? { label: 'Edited claim · fresh replay', verification: S.claim.result, explanation: null, edited: true }
      : { label: 'Original run · historical (claim was edited)', verification: run.verification, explanation: run.explanation, historical: true };
  }
  return { label: run.source === 'saved' ? 'Saved witness · fresh replay' : 'Original run', verification: run.verification, explanation: run.explanation };
}
function runChips(row, planned) {
  const chips = row.outcomes.map(outcomeChip);
  for (let i = row.outcomes.length; i < planned; i++) chips.push(h('span', { class: 'chip missing', text: '— not run' }));
  return h('div', { class: 'chips' }, chips);
}
function matrixTable(table, v, selectable = true) {
  if (!v?.reproduction) { table.replaceChildren(); return; }
  const planned = v.plannedPerRow;
  const rows = [{ label: 'All retained factors', row: v.reproduction }, ...v.removals.map(r => ({ label: 'Without ' + labelOf(r.removed), row: r, token: r.removed }))];
  table.replaceChildren(
    h('thead', {}, h('tr', {}, ['Experiment', 'Each run', 'Summary', 'Uncertainty'].map(t => h('th', { scope: 'col', text: t })))),
    h('tbody', {}, rows.map(({ label, row, token }) => {
      const verdictText = row.verdict === 'fail' && !token ? 'Expected error reproduced' : row.verdict === 'pass' && token ? 'Passed without this factor'
        : row.verdict === 'fail' ? 'Still failed without this factor' : outcomeSummary(row.outcomes, planned);
      const tr = h('tr', { 'data-token': token ?? '', class: token && token === S.selFactor ? 'hl' : '', onclick: selectable && token ? () => { S.selFactor = token; renderAll(); } : null },
        h('th', { scope: 'row', text: label }), h('td', {}, runChips(row, planned)),
        h('td', {}, h('b', { text: verdictText }), h('div', { class: 'muted', text: outcomeSummary(row.outcomes, planned) })),
        h('td', { class: 'muted', text: confidenceText(row) ?? '—' }));
      return tr;
    })));
}
function renderEvidence() {
  const ev = currentEvidence();
  const v = ev?.verification;
  $('evSource').textContent = ev?.label ?? '';
  if (!v) {
    $('statusInfo').replaceChildren(h('p', { class: 'empty', text: S.run ? (statusInfo[S.run.status]?.join(' ') ?? 'No witness was produced.') : 'Nothing to show yet. Run a diagnosis or load the saved checkout.' }));
    for (const id of ['matrix', 'state']) $(id).replaceChildren();
    $('compare').replaceChildren(); $('uncertaintyText').textContent = ''; $('digests').replaceChildren(); $('stateNote').textContent = ''; return;
  }
  const [title, detail] = statusInfo[v.status] ?? [v.status, ''];
  $('statusInfo').replaceChildren(h('b', { text: title }), v.reason ? h('span', { text: redact(v.reason) }) : detail);
  $('statusInfo').classList.toggle('historical', !!ev.historical);
  if (v.reproduction) matrixTable($('matrix'), v);
  else $('matrix').replaceChildren(h('tbody', {}, h('tr', {}, h('td', { text: 'No trial matrix. ' + (v.status === 'rejected-suite-changed' ? 'The digests were compared before any runs started.' : 'No runs were measured.') }))));
  const bounds = v.reproduction ? [v.reproduction, ...v.removals].map(r => confidenceText(r) && (labelOf(r.removed ?? 'witness') + ': ' + confidenceText(r))).filter(Boolean) : [];
  $('uncertaintyText').replaceChildren(confidenceAssumption, ...bounds.flatMap(b => [h('br'), b]));
  const claimed = ev.edited ? parsedClaim() : S.run.witness;
  const digest = (name, claimedValue, currentValue) => h('span', { class: currentValue === undefined ? '' : currentValue === claimedValue ? 'ok' : 'bad' },
    name + ' · claimed ' + claimedValue + (currentValue === undefined ? '' : currentValue === claimedValue ? ' · matches current local files' : ' · current ' + currentValue));
  $('digests').replaceChildren(digest('Suite SHA-256', claimed.suiteSha256, v.suiteSha256), digest('Graph SHA-256', claimed.graphSha256, v.graphSha256),
    h('span', { text: 'Fingerprints detect change. They do not authenticate an author.' }));
  renderState(ev);
  renderCompare(ev);
}
function renderState(ev) {
  const t = $('state'), x = ev.explanation, run = S.run;
  if (ev.edited || !x) { t.replaceChildren(); $('stateNote').textContent = ev.edited ? 'Traces describe the original verified claim, not an edited copy.' : 'No state trace is attached to this result.'; return; }
  if (!x.supported) { t.replaceChildren(); $('stateNote').textContent = 'Trace unavailable: ' + redact(x.reason); return; }
  $('stateNote').textContent = x.caveat;
  const rows = [];
  for (const token of run.witness.retained) {
    const { observed, reads } = inspectFactor(token, x);
    const cells = [...observed.map(o => ['writes', describeState(o), o.to]), ...reads.map(r => ['reads', 'env key ' + r.key, r.phase])];
    if (!cells.length) cells.push(['none', 'No observed handoff', '—']);
    for (const [mode, state, consumer] of cells) rows.push(h('tr', { 'data-token': token, class: token === S.selFactor ? 'hl' : '', onclick: () => { S.selFactor = token; renderAll(); } },
      h('th', { scope: 'row', text: labelOf(token) }), h('td', {}, h('span', { 'aria-hidden': 'true', text: mode === 'writes' ? '✎ ' : mode === 'reads' ? '👁 ' : '' }), mode, ' · ', h('code', { text: state })), h('td', { text: consumer })));
  }
  t.replaceChildren(h('thead', {}, h('tr', {}, ['Factor', 'Observed state', 'Consumer'].map(c => h('th', { scope: 'col', text: c })))), h('tbody', {}, rows));
}
function renderCompare(ev) {
  const el = $('compare'), v = ev.verification, t = S.selFactor;
  if (!v?.reproduction) { el.replaceChildren(h('p', { class: 'empty', text: 'No verification rows to compare.' })); return; }
  const row = t && v.removals.find(r => r.removed === t);
  if (!row) { el.replaceChildren(h('p', { class: 'empty', text: 'Select a retained factor (Investigate tab or any row above) to compare the full set with the set without it.' })); return; }
  const col = (title, r, extra) => h('div', {}, h('b', { text: title }), h('div', { class: 'chips' }, r.outcomes.map(outcomeChip)), h('p', { text: outcomeSummary(r.outcomes, v.plannedPerRow) }), extra);
  el.replaceChildren(h('div', { class: 'compare' },
    col('Complete retained set', v.reproduction, h('p', { class: 'muted', text: v.retained.map(labelOf).join(' + ') })),
    col('Without ' + labelOf(t), row, h('p', { class: 'muted', text: v.retained.filter(x => x !== t).map(labelOf).join(' + ') || '(empty set)' }))),
    h('p', { class: 'muted', text: 'Observed difference: removing ' + labelOf(t) + ' changed the outcome from ' + v.reproduction.verdict + ' to ' + row.verdict + '. Compiled from runs already collected.' }));
}

// ---------- challenge ----------
function parsedClaim() {
  try {
    const v = JSON.parse(S.claim.text);
    return Array.isArray(v?.retained) && v.retained.every(t => typeof t === 'string') ? v : null;
  } catch { return null; }
}
function editClaim(fn) {
  const doc = parsedClaim();
  if (!doc) return;
  fn(doc);
  S.claim.error = '';
  S.claim.text = JSON.stringify(doc, null, 2);
  claimChanged();
}
function claimChanged() { $('claim').value = S.claim.text; renderChallenge(); renderHero(); renderMetrics(); renderEvidence(); renderLock(); }
function renderChallenge() {
  const run = S.run, doc = parsedClaim();
  const area = $('claim');
  if (area.value !== S.claim.text) area.value = S.claim.text;
  const acts = $('claimActions');
  if (!run?.witness) {
    acts.replaceChildren(); area.disabled = true; $('claimDiff').replaceChildren(h('span', { class: 'muted', text: 'No witness to challenge yet. Produce or load one first.' }));
    $('claimState').hidden = true; $('claimResult').replaceChildren(); return;
  }
  area.disabled = S.busy;
  const seedTokens = seedOf(run.config);
  const excluded = seedTokens.filter(t => !run.witness.retained.includes(t));
  const sel = h('select', { id: 'addSel', 'aria-label': 'Excluded factor to add', onchange: e => { S.add = e.target.value; } },
    excluded.map(t => h('option', { value: t, selected: S.add === t, text: labelOf(t) })));
  if (!excluded.includes(S.add)) S.add = excluded[0] ?? '';
  const reason = (ok, why) => ok ? null : why;
  const btn = (label, fn, why, extra = {}) => h('button', { class: 'btn small', disabled: !!why || S.busy, title: why ?? '', onclick: fn, ...extra }, label);
  const jsonOk = !!doc;
  const needJson = jsonOk ? null : 'Fix the JSON first';
  const retainedNow = doc?.retained ?? [];
  acts.replaceChildren(
    btn('Remove selected factor', () => editClaim(d => { d.retained = d.retained.filter(x => x !== S.selFactor); }), needJson ?? reason(S.selFactor && retainedNow.includes(S.selFactor), 'Select a retained factor first')),
    sel,
    btn('Add excluded factor', () => editClaim(d => { d.retained = canonical([...d.retained, S.add], seedTokens); }), needJson ?? reason(excluded.length && !retainedNow.includes(S.add), 'Every seed factor is already retained')),
    btn('Change suite digest', () => editClaim(d => { d.suiteSha256 = flipHex(d.suiteSha256); }), needJson),
    btn('Change graph digest', () => editClaim(d => { d.graphSha256 = flipHex(d.graphSha256); }), needJson),
    btn('Change historical count', () => editClaim(d => { d.observedRuns = (Number.isSafeInteger(d.observedRuns) ? d.observedRuns : 0) + 1000; }), needJson),
    btn('Restore original', () => { S.claim = { text: origText(), result: null, resultText: null, error: '' }; claimChanged(); }, reason(claimEdited(), 'Already identical to the original')),
    h('button', { class: 'btn small primary', disabled: S.busy, onclick: () => runClaim(S.claim.text), title: 'Starts new executions' }, 'Run standalone verifier'));
  const diffBox = $('claimDiff');
  if (!doc) diffBox.replaceChildren(h('span', { class: 'warn', text: 'Expected JSON with a retained array of strings. The server will validate the exact text you send.' }));
  else {
    const changes = diffClaims(run.witness, doc);
    diffBox.replaceChildren(changes.length ? h('div', {}, h('b', { text: 'Differences from the original' }), h('ul', {}, changes.map(c =>
      h('li', { text: c.change === 'changed' ? c.field + ' changed' : c.field + ' ' + c.change + (c.value ? ' · ' + c.value : '') })))) : h('span', { class: 'muted', text: 'Identical to the original witness.' }));
  }
  const st = $('claimState');
  st.hidden = false;
  const edited = claimEdited();
  const [tone, text] = !edited ? ['info', 'Original · unmodified'] : claimResultCurrent() ? [verdictTone(S.claim.result.status), S.claim.result.status] : S.busy ? ['info', 'Replaying…'] : ['warn', 'Edited · not verified'];
  st.className = 'badge ' + tone; st.textContent = text;
  const out = [];
  if (S.claim.error) out.push(h('p', { class: 'warn', role: 'alert', text: S.claim.error }));
  if (claimResultCurrent()) {
    const v = S.claim.result, [t, d] = statusInfo[v.status] ?? [v.status, ''];
    out.push(h('p', {}, h('b', { text: t + ' ' }), v.reason ? redact(v.reason) : d));
    if (v.reproduction) { const table = h('table', { class: 'matrix' }); matrixTable(table, v, false); out.push(h('div', { class: 'scroll-x' }, table)); }
  }
  $('claimResult').replaceChildren(...out);
}
function removeAndVerify(token) {
  if (S.busy) return;
  S.claim.text = origText();
  S.selFactor = token;
  editClaim(d => { d.retained = d.retained.filter(x => x !== token); });
  setView('challenge');
  runClaim(S.claim.text);
}

// ---------- jobs ----------
async function call(path, body, id) {
  let res;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', 'X-FlakeWitness-Events': '1' }, body: JSON.stringify(body) });
  } catch { throw new Error('Could not reach the local engine. Is npm run web still running?'); }
  if (!res.ok) throw Object.assign(new Error(res.status === 409 ? 'Another run is active (perhaps in another tab). Wait for it to finish.' : res.status === 413 ? 'The request was too large.' : 'The local engine rejected the request (' + res.status + ').'), { status: res.status });
  let result = null, bad = 0;
  const decoder = createDecoder(ev => {
    if (id !== S.reqId) return;
    if (ev.type === 'complete') { result = ev.result; return; }
    handleEvent(ev);
  }, () => { bad++; });
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; decoder.push(value); } }
  catch { throw new Error('The connection ended before the run completed. Results were not recorded.'); }
  const { completed } = decoder.end();
  const diagnosis = path === '/api/diagnose';
  const verification = diagnosis ? result?.verification : result;
  const validStatus = diagnosis
    ? result?.config && ['candidate', 'seed-did-not-reproduce', 'inconclusive'].includes(result.status)
      && (result.status === 'candidate' ? result.witness && verification : !result.witness && !verification)
    : result?.status && Object.hasOwn(statusInfo, result.status);
  if (!completed || bad || (!result.error && !validStatus)) {
    throw new Error('The run did not finish with a valid event stream. No result was recorded.');
  }
  if (verification?.status === 'verified') {
    const factors = diagnosis ? result.witness.retained : parsedClaim()?.retained;
    const rows = [verification.reproduction, ...(verification.removals ?? [])];
    const repeats = S.run.config.repeats;
    if (!Array.isArray(factors) || rows.length !== factors.length + 1 || rows.length !== S.run.verifyRows.length ||
        verification.plannedPerRow !== repeats || rows.some((row, i) => {
          const expected = i ? 'pass' : 'fail';
          return row?.verdict !== expected || row.runs !== repeats || row.outcomes?.length !== repeats ||
            row.outcomes.some(value => value !== expected) || (i && row.removed !== factors[i - 1]) ||
            JSON.stringify(row) !== JSON.stringify(S.run.verifyRows[i].row);
        })) throw new Error('Verification evidence was incomplete or inconsistent. No result was recorded.');
  }
  return result;
}
function handleEvent(ev) {
  const [tag, msg] = describeEvent(ev);
  addLog(phaseOfEvent(ev), tag, msg, ev.ms ?? null);
  if (ev.type === 'phase' && ev.state === 'start') { S.phase = ev.phase; announce('Phase: ' + ev.phase); }
  S.run = reduceRun(S.run, ev);
  if (ev.type === 'probe' || ev.type === 'accept') renderHistory();
  renderHero(); renderMetrics();
}
let ticker;
function begin(phase) {
  S.busy = true; S.phase = phase; S.startedAt = performance.now();
  clearInterval(ticker); ticker = setInterval(renderMetrics, 250);
  renderLock(); renderHero();
}
function end() {
  S.busy = false; S.phase = 'idle'; clearInterval(ticker);
  renderAll();
}
async function diagnose() {
  if (S.busy) return;
  const id = ++S.reqId;
  S.log.length = 0; renderLog();
  const config = selectedConfig();
  S.run = { ...emptyRun(), config, witness: null, verification: null, explanation: null, source: 'diagnosis' };
  S.selFactor = null; S.selProbe = null; S.banner = '';
  S.claim = { text: '', result: null, resultText: null, error: '' };
  begin('search'); renderAll(); announce('Diagnosis started');
  const started = performance.now();
  try {
    const result = await call('/api/diagnose', { preset: S.presetId, factors: selectedTokens() }, id);
    if (id !== S.reqId) return;
    if (result.error) throw new Error('The engine rejected this selection.');
    S.run = { ...S.run, config: result.config, witness: result.witness ?? null, verification: result.verification ?? null,
      explanation: result.explanation ?? null, timing: result.timing, status: result.status, elapsedMs: performance.now() - started };
    S.claim = { text: origText(), result: null, resultText: null, error: '' };
    addLog('info', 'end', 'complete · ' + (result.verification?.status ?? result.status), result.timing?.totalMs ?? null);
    announce('Diagnosis finished: ' + (result.verification?.status ?? result.status));
  } catch (error) {
    if (id !== S.reqId) return;
    S.run = { ...S.run, error: error.message };
    S.banner = error.message; addLog('info', 'end', 'failed · ' + error.message); announce(error.message);
  }
  if (id === S.reqId) end();
}
async function runClaim(text) {
  if (S.busy || !S.run?.witness) return;
  const id = ++S.reqId;
  S.claim.error = ''; S.claim.result = null;
  const asOriginal = text === origText();
  S.run.verifyRows = [];
  if (asOriginal) {
    S.banner = S.run.source === 'saved' ? 'Saved witness loaded. Its recorded search count is historical.' : '';
    Object.assign(S.run, { verification: null, explanation: null, status: 'candidate' });
  }
  begin('verify'); renderAll(); announce('Replay started');
  try {
    const result = await call('/api/verify', { config: S.run.config, witnessText: text, trace: asOriginal }, id);
    if (id !== S.reqId) return;
    if (result.error) throw new Error('The server rejected this claim as invalid JSON or an invalid witness. Your text was kept.');
    if (asOriginal) {
      S.run = { ...S.run, verification: result, explanation: result.explanation ?? null, status: result.status, elapsedMs: performance.now() - S.startedAt };
    }
    S.claim.result = result;
    S.claim.resultText = text;
    announce('Replay finished: ' + result.status);
  } catch (error) {
    if (id !== S.reqId) return;
    S.claim.error = error.status === 400 ? 'The local server rejected this text as an invalid witness (malformed JSON, duplicate keys, -0, unknown fields or unknown factors). Your text was kept so you can correct it.' : error.message;
    if (asOriginal) S.banner = S.claim.error;
    addLog('info', 'end', 'failed · ' + S.claim.error);
  }
  if (id === S.reqId) end();
}
async function loadSaved() {
  if (S.busy) return;
  S.log.length = 0; renderLog();
  let saved;
  begin('loading');
  try {
    const response = await fetch('/api/saved');
    if (!response.ok) throw new Error();
    saved = await response.json();
    if (!saved.config || !saved.witness || saved.preset !== 'checkout') throw new Error();
  } catch { S.banner = 'Could not load the saved witness.'; end(); return; }
  S.busy = false;
  S.selFactor = null; S.selProbe = null;
  S.presetId = saved.preset; S.selected = new Set(seed());
  S.reqId++;
  S.run = { ...emptyRun(), config: saved.config, witness: saved.witness, verification: null, explanation: null, source: 'saved' };
  S.claim = { text: origText(), result: null, resultText: null, error: '' };
  S.banner = 'Saved witness loaded. Its recorded search count is historical.';
  $('preset').value = S.presetId; renderRail();
  await runClaim(S.claim.text);
}

// ---------- share ----------
function openShare() {
  const run = S.run;
  if (!run?.witness) return;
  const cfg = JSON.stringify(run.config, null, 2), wit = JSON.stringify(run.witness, null, 2);
  const md = buildReport({ config: run.config, witness: run.witness, verification: run.verification, explanation: run.explanation, origin: 'Results collected in this browser session' });
  const cmds = ['node src/cli.js verify config.json witness.json', 'node src/cli.js explain config.json witness.json',
    'node src/cli.js repro config.json witness.json repro.mjs', 'node repro.mjs', 'node src/cli.js report config.json witness.json'].join('\n');
  const cmdPre = h('pre', { class: 'block mono', text: cmds });
  const mdPre = h('pre', { class: 'block mono', text: md, tabindex: '0', 'aria-label': 'Markdown report preview' });
  const copyBtn = (label, text) => { const b = h('button', { class: 'btn small', text: label }); b.onclick = () => copy(text, b); return b; };
  $('shareBody').replaceChildren(
    h('h3', { text: 'Replayable case' }),
    h('div', { class: 'share-row' }, h('button', { class: 'btn', onclick: () => download('config.json', cfg + '\n', 'application/json') }, 'Download config.json'),
      h('button', { class: 'btn', onclick: () => download('witness.json', wit + '\n', 'application/json') }, 'Download witness.json')),
    h('p', { class: 'muted', text: 'config.json is the exact normalized configuration for this run' + (run.config.sequence.length + Object.keys(run.config.env).length < seed().length ? ' (your custom subset)' : '') + '. Run the commands from the matching project root. The generated repro module needs the same trusted suite at the same relative path. It exits 1 when the failure reproduces, 0 on a pass and 2 on anything unexpected. It does not prove minimality.' }),
    cmdPre, h('div', { class: 'share-row' }, copyBtn('Copy commands', cmds)),
    h('h3', { text: 'Bug report (Markdown)' }), mdPre,
    h('div', { class: 'share-row' }, copyBtn('Copy report', md), h('button', { class: 'btn', onclick: () => download('report.md', md, 'text/markdown') }, 'Download report.md')));
  $('shareDialog').showModal();
}

// ---------- views & wiring ----------
function setView(name, focus = false) {
  S.view = name;
  for (const id of ['investigate', 'evidence', 'challenge']) {
    const on = id === name;
    $('tab-' + id).setAttribute('aria-selected', String(on)); $('tab-' + id).tabIndex = on ? 0 : -1;
    $('panel-' + id).hidden = !on;
    if (on && focus) $('tab-' + id).focus();
  }
}
function renderAll() { renderRail(); renderHero(); renderMetrics(); renderHistory(); renderInspect(); renderEvidence(); renderChallenge(); renderLock(); }
function chooseFilter(f) { S.logFilter = f; for (const b of document.querySelectorAll('#logFilter button')) b.setAttribute('aria-pressed', String(b.dataset.f === f)); renderLog(); }

$('run').onclick = diagnose;
$('saved').onclick = loadSaved;
$('share').onclick = openShare;
$('preset').onchange = () => { S.presetId = $('preset').value; S.selected = new Set(seed()); invalidate('Scenario changed. Previous results were cleared.'); renderAll(); };
$('filter').oninput = e => { S.filter = e.target.value.trim().toLowerCase(); renderRail(); };
$('selAll').onclick = () => { S.selected = new Set(seed()); selectionChanged(); };
$('selNone').onclick = () => { S.selected = new Set(); selectionChanged(); };
$('selReset').onclick = () => { S.selected = new Set(seed()); S.filter = ''; $('filter').value = ''; selectionChanged(); };
$('reveal').onclick = () => { S.showEnv = !S.showEnv; renderRail(); };
$('mAccepted').onclick = () => { S.probeMode = 'accepted'; renderHistory(); };
$('mProbes').onclick = () => { S.probeMode = 'probes'; renderHistory(); };
$('claim').oninput = e => {
  S.claim.text = e.target.value; S.claim.error = '';
  claimChanged();
};
for (const b of document.querySelectorAll('#logFilter button')) b.onclick = () => chooseFilter(b.dataset.f);
$('follow').onclick = () => { S.follow = !S.follow; $('follow').textContent = S.follow ? 'Pause' : 'Follow'; $('follow').setAttribute('aria-pressed', String(S.follow)); if (S.follow) $('logBody').scrollTop = $('logBody').scrollHeight; };
$('copyLog').onclick = () => copy(visibleLogText(), $('copyLog'));
$('saveLog').onclick = () => download('flakewitness-log.txt', visibleLogText() + '\n');
$('clearLog').onclick = () => { S.log.length = 0; renderLog(); };
$('toggleLog').onclick = () => { S.logOpen = !S.logOpen; $('logBody').classList.toggle('collapsed', !S.logOpen); $('toggleLog').textContent = S.logOpen ? 'Collapse' : 'Expand'; $('toggleLog').setAttribute('aria-expanded', String(S.logOpen)); };
$('theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next; $('theme').textContent = next === 'dark' ? 'Light' : 'Dark';
  try { localStorage.setItem('fw-theme', next); } catch { /* storage unavailable */ }
};
const tabs = ['investigate', 'evidence', 'challenge'];
for (const id of tabs) {
  $('tab-' + id).onclick = () => setView(id);
  $('tab-' + id).onkeydown = e => {
    const i = tabs.indexOf(id);
    if (e.key === 'ArrowRight') { e.preventDefault(); setView(tabs[(i + 1) % 3], true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setView(tabs[(i + 2) % 3], true); }
  };
}
const closeRail = () => { document.body.classList.remove('rail-open'); $('railToggle').setAttribute('aria-expanded', 'false'); };
$('railToggle').onclick = () => { const open = document.body.classList.toggle('rail-open'); $('railToggle').setAttribute('aria-expanded', String(open)); if (open) $('preset').focus(); };
$('railClose').onclick = () => { closeRail(); $('railToggle').focus(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('rail-open')) { closeRail(); $('railToggle').focus(); } });

try { const t = localStorage.getItem('fw-theme'); if (t === 'light' || t === 'dark') { document.documentElement.dataset.theme = t; $('theme').textContent = t === 'dark' ? 'Light' : 'Dark'; } } catch { /* default theme */ }
try {
  S.presets = await (await fetch('/api/presets')).json();
  $('preset').replaceChildren(...S.presets.map(p => h('option', { value: p.id, text: names[p.id] ?? p.id })));
  S.presetId = S.presets.some(p => p.id === 'checkout') ? 'checkout' : S.presets[0].id;
  $('preset').value = S.presetId; S.selected = new Set(seed());
  renderAll(); renderLog();
} catch { $('title').textContent = 'Could not load local scenarios'; $('engine').textContent = 'Engine unreachable'; }
