// Serveur de test : sert l'app (build VITE_FAKE) + fausse base qui applique database.rules.json
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { applyWrite, canRead, getAt } from './fake/rules-engine.js';

const root = new URL('..', import.meta.url).pathname;
const rules = JSON.parse(readFileSync(join(root, 'database.rules.json')));
const dist = join(root, 'dist-test');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export function startServer(port = 5174) {
  let tree = {};
  const users = new Map();
  const clients = new Set();
  let n = 0;
  const body = (req) => new Promise((res) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => res(s ? JSON.parse(s) : {})); });
  const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (p === '/__db/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write('retry: 500\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (p === '/__db/read') {
        const uid = url.searchParams.get('uid');
        const path = url.searchParams.get('path');
        if (!canRead(rules, tree, path, uid ? { uid } : null)) return send(res, 403, { error: 'PERMISSION_DENIED' });
        return send(res, 200, { value: getAt(tree, path) });
      }
      if (p === '/__db/write' && req.method === 'POST') {
        const { uid, updates } = await body(req);
        try { tree = applyWrite(rules, tree, updates, uid ? { uid } : null) || {}; } catch (e) { return send(res, 403, { error: e.message }); }
        for (const c of clients) c.write(`data: ${++n}\n\n`);
        return send(res, 200, { ok: true });
      }
      if (p === '/__db/dump') return send(res, 200, tree);
      if (p.startsWith('/__auth/')) {
        const { email = '', password = '' } = await body(req);
        const e = email.trim().toLowerCase();
        if (p.endsWith('signup')) {
          if (!/^\S+@\S+\.\S+$/.test(e)) return send(res, 400, { code: 'auth/invalid-email' });
          if (users.has(e)) return send(res, 400, { code: 'auth/email-already-in-use' });
          if (password.length < 6) return send(res, 400, { code: 'auth/weak-password' });
          const u = { uid: `u${users.size + 1}${Math.random().toString(36).slice(2, 7)}`, email: e };
          users.set(e, { ...u, password });
          return send(res, 200, u);
        }
        if (p.endsWith('signin')) {
          const u = users.get(e);
          if (!u || u.password !== password) return send(res, 400, { code: 'auth/invalid-credential' });
          return send(res, 200, { uid: u.uid, email: u.email });
        }
        return send(res, 200, {});
      }
      let f = join(dist, decodeURIComponent(p));
      if (!f.startsWith(dist) || !existsSync(f) || statSync(f).isDirectory()) f = join(dist, 'index.html');
      res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' });
      res.end(readFileSync(f));
    } catch (e) {
      send(res, 500, { error: String(e) });
    }
  });
  return new Promise((r) => server.listen(port, () => r({ server, url: `http://localhost:${port}/`, dump: () => tree, close: () => { for (const c of clients) c.end(); server.close(); } })));
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const s = await startServer(Number(process.env.PORT) || 5174);
  console.log('Serveur de test :', s.url);
}
