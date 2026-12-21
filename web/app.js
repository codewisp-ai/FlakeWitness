const $ = id => document.getElementById(id);
const names = { checkout:'Compound checkout', order:'Welcome email', timezone:'Invoice time zone', stochastic:'Cyclic failure', 'stale-cache':'Stale cache' };
const node = (tag,text,cls='') => {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
};
const color = verdict => ['fail','pass'].includes(verdict) ? verdict : 'other';
let presets, config, rows = [], total = 0;
function lock(busy) {
  for (const el of document.querySelectorAll('button, input, select, textarea')) el.disabled = busy;
  for (const id of ['verify','tamper','save']) $(id).disabled = busy || !config;
}
function clear() {
  config = null;
  rows = [];
  $('timeline').replaceChildren();
  $('matrix').textContent = 'Run a diagnosis to compare the witness with each removal.';
  $('fingerprint').textContent = $('claim').value = '';
  $('why').textContent = 'Run a diagnosis to see which state each retained factor hands to the target.';
  $('status').textContent = 'Ready';
  total = document.querySelectorAll('input:checked').length;
  $('summary').textContent = total + ' factors selected';
  lock(false);
}
function choose() {
  const base = presets.find(p => p.id === $('preset').value).config;
  $('target').textContent = base.target + ' · ' + base.repeats + ' runs per probe';
  $('factors').replaceChildren();
  for (const [type,keys] of [['step',base.sequence],['env',Object.keys(base.env).sort()]]) {
    if (keys.length) $('factors').append(node('h3',type === 'step' ? 'Ordered steps' : 'Environment'));
    for (const key of keys) {
      const label = node('label','');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = true;
      box.value = type + ':' + key;
      box.onchange = clear;
      label.append(box,type === 'step' ? key : key + '=' + base.env[key]);
      $('factors').append(label);
    }
  }
  clear();
}
function probe(item) {
  rows.push(item);
  const row = node('div','','row');
  const bar = node('meter','',color(item.verdict));
  bar.max = Math.max(total,1);
  bar.value = item.factors.length;
  row.title = item.factors.join(', ');
  row.append(node('span','#' + rows.length + ' · ' + bar.value + ' factors'),bar,
    node('b',item.verdict,color(item.verdict) + ' pill'));
  $('timeline').append(row);
  $('timeline').scrollTop = $('timeline').scrollHeight;
  const sizes = [total];
  for (const r of rows) if (r.verdict === 'fail' && r.factors.length < sizes.at(-1)) sizes.push(r.factors.length);
  $('summary').textContent = sizes.join(' → ') + ' factors · ' + rows.reduce((n,r)=>n+r.runs,0) + ' trials';
}
function why(explanation) {
  const box = $('why');
  box.replaceChildren();
  if (!explanation?.supported) {
    box.textContent = explanation?.reason ?? 'No explanation available.';
    return;
  }
  const list = document.createElement('ul');
  for (const line of explanation.lines) list.append(node('li',line));
  box.append(list,node('small',explanation.caveat));
}
function matrix(report) {
  $('status').textContent = report.status;
  $('matrix').replaceChildren(node('p', report.expectedError || report.status));
  $('fingerprint').textContent = 'Suite SHA-256  ' + report.suiteSha256 +
    (report.graphSha256 ? ' · Static graph SHA-256  ' + report.graphSha256 : '');
  if (!report.reproduction) return;
  for (const item of [report.reproduction,...report.removals]) {
    const row = node('div','','row');
    row.append(node('span',item.removed ? 'Without ' + item.removed : 'Witness'));
    for (const outcome of item.outcomes) row.append(node('b',outcome.toUpperCase(),'pill ' + color(outcome)));
    row.append(node('b',item.runs + '/' + report.plannedPerRow + ' ' + item.verdict));
    if (item.verdict === 'pass') {
      row.append(node('small','95% upper bound · ' + (100 * item.failureRateUpperBound95).toFixed(1) + '%'));
    }
    $('matrix').append(row);
  }
}
async function post(action,payload,stream=false) {
  const response = await fetch('/api/' + action,{method:'POST',headers:{
    'Content-Type':'application/json',Accept:stream?'application/x-ndjson':'application/json'
  },body:JSON.stringify(payload)});
  if (!response.ok) throw Error('Request rejected · ' + response.status);
  if (!stream) return response.json();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = '', result;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    text += value;
    const lines = text.split('\n');
    text = lines.pop();
    for (const line of lines) {
      const event = JSON.parse(line);
      if (event.probe) probe(event.probe);
      else result = event;
    }
  }
  if (!result || result.error) throw Error('Diagnosis incomplete');
  return result;
}
async function run(work) {
  lock(true);
  $('status').textContent = 'Running…';
  try { await work(); } catch (error) { $('status').textContent = error.message; }
  finally { lock(false); }
}
$('find').onclick = () => {
  clear();
  run(async () => {
    const factors = [...document.querySelectorAll('input:checked')].map(box=>box.value);
    const result = await post('diagnose',{preset:$('preset').value,factors},true);
    if (!result.witness) {
      $('status').textContent = result.status;
      $('matrix').textContent = 'No witness. Check the seed outcomes above.';
      return;
    }
    config = result.config;
    $('claim').value = JSON.stringify(result.witness,null,2);
    matrix(result.verification);
    why(result.explanation);
  });
};
$('verify').onclick = () => run(async () => {
  matrix(await post('verify',{config,witness:JSON.parse($('claim').value)}));
});
$('claim').oninput = () => {
  $('why').textContent = 'Witness edited. Run a new diagnosis for a fresh trace.';
  $('status').textContent = 'Edited · replay needed';
  $('matrix').textContent = 'Awaiting independent verification.';
  $('fingerprint').textContent = '';
};
$('tamper').onclick = () => {
  try {
    const claim = JSON.parse($('claim').value);
    if (claim.retained.length) claim.retained.pop();
    else claim.suiteSha256 = '0'.repeat(64);
    $('claim').value = JSON.stringify(claim,null,2);
    $('claim').oninput();
  } catch { $('status').textContent = 'Invalid witness'; }
};
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([$('claim').value],{type:'application/json'}));
  a.download = 'witness.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
lock(true);
try {
  presets = await (await fetch('/api/presets')).json();
  for (const {id} of presets) $('preset').add(new Option(names[id],id));
  $('preset').value = 'checkout';
  $('preset').onchange = choose;
  choose();
} catch { $('status').textContent = 'Could not load local presets'; }
