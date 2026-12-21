import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { server } from '../scripts/web.js';

test('loopback assets, limits, live diagnosis and independent replay', async t => {
  const app = server();
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  function call(path, method = 'GET', body, headers = {}) {
    return new Promise((resolve,reject) => {
      const req = request({ host:'127.0.0.1', port:app.address().port, path, method,
        headers:{'Content-Type':'application/json',...headers} }, res => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', part => { text += part; });
        res.on('end', () => resolve({code:res.statusCode, text, headers:res.headers}));
      });
      req.on('error',reject);
      req.end(JSON.stringify(body));
    });
  }
  const home = await call('/?demo=1');
  assert.equal(home.code,200);
  assert.match(home.headers['content-security-policy'],/frame-ancestors 'none'/);
  assert.match(home.text,/FlakeWitness/);
  assert.equal((await call('/style.css','HEAD')).text,'');
  assert.equal((await call('/app.js?v=2')).code,200);
  assert.equal((await call('/src/worker.js')).code,404);
  assert.equal((await call('/','PUT')).code,405);
  assert.equal((await call('/api/diagnose')).code,405);
  assert.equal((await call('/api/diagnose','POST','x'.repeat(262144))).code,413);
  assert.equal((await call('/api/diagnose','POST',{}, {Origin:'https://example.test'})).code,403);
  assert.equal(JSON.parse((await call('/api/presets')).text).length,5);
  const diagnose = (body, headers) => call('/api/diagnose','POST',body,headers);
  assert.equal((await diagnose({preset:'order',factors:['step:unknown']})).code,400);
  const live = await diagnose({preset:'stochastic'}, {Accept:'application/x-ndjson'});
  const events = live.text.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(events[0].probe.verdict,'mixed');
  assert.equal(events.at(-1).status,'inconclusive');
  const response = await diagnose({preset:'order',factors:['step:createDuplicateUser']});
  assert.equal(response.code,200,response.text);
  const {config,witness,verification,explanation} = JSON.parse(response.text);
  assert.equal(explanation.reproducedInTrace,true);
  assert.ok(explanation.handoffs.some(h => h.key === 'users.json'));
  assert.equal(verification.status,'verified');
  const replay = patch => call('/api/verify','POST',{config,witness:{...witness,...patch}});
  assert.equal((await replay({command:'disallowed'})).code,400);
  assert.equal((await replay({retained:['step:unknown']})).code,400);
  assert.equal(JSON.parse((await replay({})).text).status,'verified');
  assert.equal(JSON.parse((await replay({retained:[]})).text).status,'rejected-reproduction');
  assert.equal(JSON.parse((await replay({suiteSha256:'bad'})).text).status,'rejected-suite-changed');
  assert.equal((await call('/api/verify','POST',{config:{...config,suite:'other.mjs'},witness})).code,400);
});
