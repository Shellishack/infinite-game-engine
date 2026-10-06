import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const send = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };

export function createGameServer({ engine, publicDir, port = 8788 }) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/api/status') return send(res, 200, engine.status());
      if (req.method === 'POST' && url.pathname === '/api/runs') {
        const body = await readBody(req); return send(res, 201, await engine.start(body));
      }
      const match = url.pathname.match(/^\/api\/runs\/([a-f0-9-]{36})(?:\/actions)?$/);
      if (match && req.method === 'GET' && !url.pathname.endsWith('/actions')) {
        const run = await engine.get(match[1]); return send(res, run ? 200 : 404, run || { error: 'Run not found' });
      }
      if (match && req.method === 'POST' && url.pathname.endsWith('/actions')) return send(res, 200, await engine.act(match[1], await readBody(req)));
      if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (!/^[a-zA-Z0-9_.-]+$/.test(name)) return send(res, 404, { error: 'Not found' });
      let file;
      try { file = await readFile(join(publicDir, name)); }
      catch (error) { if (error.code === 'ENOENT') return send(res, 404, { error: 'Not found' }); throw error; }
      res.writeHead(200, { 'Content-Type': types[extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(file);
    } catch (error) { send(res, /invalid|not found|seed|vibe|choice|option|tower|cell|wave|phase|action/i.test(error.message) ? 400 : 500, { error: error.message }); }
  });
  return { server, start: () => new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server.address()))), close: () => new Promise(resolve => server.close(resolve)) };
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > 8192) throw new Error('Invalid action: request too large'); }
  return JSON.parse(body || '{}');
}
