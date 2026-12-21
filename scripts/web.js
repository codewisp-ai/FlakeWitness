import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { limit, parse, readDocument, configOf, claimOf, shape, valid, seedOf, subset } from '../src/config.js';

const assets = new Map([['/', ['index.html','text/html']], ['/app.js',['app.js','text/javascript']],
  ['/style.css',['style.css','text/css']]]);
const presets = ['order','timezone','checkout','stale-cache','stochastic'].map(id => ({
  id, config: configOf(readDocument('fixtures/configs/' + id + '.json'))
}));

function selected(base, ids) {
  const seed = seedOf(base);
  const factors = subset(ids ?? seed, seed);
  return configOf({ ...base, sequence: base.sequence.filter(name => factors.includes('step:' + name)),
    env: Object.fromEntries(Object.entries(base.env).filter(([key]) => factors.includes('env:' + key))) });
}

function requestJob(path, data) {
  if (path === '/api/diagnose') {
    shape(data, ['preset','factors']);
    const base = presets.find(p => p.id === data.preset);
    valid(base && data.factors !== null, 'preset');
    return { config: selected(base.config, data.factors) };
  }
  shape(data, ['config','witness']);
  valid(data.witness && typeof data.witness === 'object', 'witness');
  // Match a known suite before any filesystem lookup on client input.
  const base = presets.find(p => p.config.suite === data.config?.suite);
  valid(base, 'preset');
  const config = configOf(data.config);
  valid(JSON.stringify(selected(base.config, seedOf(config))) === JSON.stringify(config), 'preset subset');
  valid(data.witness.config?.suite === config.suite, 'witness suite');
  // Reject unknown or deep payloads before serializing them into the job pipe.
  claimOf(data.witness, config);
  return { config, witness: data.witness };
}

export function server() {
  let busy = false;
  return createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    function send(status, data, type = 'application/json') {
      res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' });
      res.end(type === 'application/json' ? JSON.stringify(data) : data);
    }
    try {
      const host = '127.0.0.1:' + req.socket.localPort;
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
        return send(403, { error: 'Loopback only' });
      const path = new URL(req.url, 'http://' + host).pathname;
      const post = ['/api/diagnose','/api/verify'].includes(path);
      if (!post && !assets.has(path) && path !== '/api/presets') return send(404, {});
      if (post ? req.method !== 'POST' : !['GET','HEAD'].includes(req.method)) return send(405, {});
      if (assets.has(path)) {
        const [name, type] = assets.get(path);
        return send(200, readFileSync(new URL('../web/' + name, import.meta.url)), type);
      }
      if (!post) return send(200, presets);
      if (Number(req.headers['content-length']) > limit) return send(413, {});
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, {});
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) return send(413, {});
        chunks.push(chunk);
      }
      if (busy) return send(409, { error: 'A run is already active' });
      const job = requestJob(path, parse(Buffer.concat(chunks)));
      const stream = req.headers.accept === 'application/x-ndjson';
      const child = spawn(process.execPath, [fileURLToPath(new URL('./job.js', import.meta.url))], {
        windowsHide: true, shell: false, timeout: 130000, killSignal: 'SIGKILL'
      });
      busy = true;
      let pending = '', final;
      child.stdin.on('error', () => {});
      child.on('error', () => {});
      child.stdin.end(JSON.stringify(job));
      child.stderr.resume();
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        pending += chunk;
        const lines = pending.split('\n');
        pending = lines.pop();
        for (const line of lines) {
          const event = JSON.parse(line);
          if (event.probe && stream) {
            if (!res.headersSent) res.writeHead(200, { 'Content-Type':'application/x-ndjson' });
            res.write(line + '\n');
          } else if (!event.probe) final = event;
        }
      });
      child.on('close', () => {
        busy = false;
        const result = final ?? { error: 'Job failed' };
        if (res.headersSent) return res.end(JSON.stringify(result) + '\n');
        send(result.error ? 400 : 200, result);
      });
    } catch {
      send(400, { error: 'Invalid request' });
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.FLAKEWITNESS_PORT ?? 4173);
  valid(Number.isInteger(port) && port > 0 && port <= 65535, 'port');
  server().listen(port, '127.0.0.1', () => console.log('FlakeWitness · http://127.0.0.1:' + port));
}
