// Faux Realtime Database : lit/écrit via le serveur de test qui applique les VRAIES règles de sécurité
import { getAuth } from './auth.js';
const auth = getAuth();
const uid = () => auth.currentUser?.uid || '';
const subs = new Set();
let es;
function stream() {
  if (es) return;
  es = new EventSource('/__db/events');
  es.onmessage = () => subs.forEach((s) => s.refresh());
}
const norm = (p) => (p || '').split('/').filter(Boolean).join('/');
const PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
let lastT = 0, inc = 0;
function pushId() {
  let t = Date.now(); inc = t === lastT ? inc + 1 : 0; lastT = t;
  let s = ''; for (let i = 0; i < 8; i++) { s = PUSH[t % 64] + s; t = Math.floor(t / 64); }
  for (let i = 0; i < 12; i++) s += PUSH[Math.floor(Math.random() * 64)];
  return s + String(inc).padStart(2, '0');
}
class Ref {
  constructor(path) { this.path = norm(path); this.key = this.path.split('/').pop() || null; }
  toString() { return this.path; }
}
class Snap {
  constructor(key, v) { this.key = key; this._v = v ?? null; }
  val() { return this._v; }
  exists() { return this._v !== null; }
}
export const getDatabase = () => ({});
export const ref = (_db, path = '') => new Ref(path);
export const query = (r) => r;
export const orderByChild = () => null;
export const limitToLast = () => null;
export const serverTimestamp = () => ({ '.sv': 'timestamp' });
const deny = () => Object.assign(new Error('PERMISSION_DENIED: Permission denied'), { code: 'PERMISSION_DENIED' });

async function read(path) {
  const r = await fetch(`/__db/read?uid=${encodeURIComponent(uid())}&path=${encodeURIComponent(path)}`);
  if (r.status === 403) throw deny();
  return (await r.json()).value;
}
async function write(updates) {
  const r = await fetch('/__db/write', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: uid(), updates }) });
  if (r.status === 403) throw deny();
  if (!r.ok) throw new Error(await r.text());
}
export const get = async (r) => new Snap(r.key, await read(r.path));
export const set = (r, v) => write({ [r.path]: v });
export const remove = (r) => write({ [r.path]: null });
export const update = (r, vals) => write(Object.fromEntries(Object.entries(vals).map(([k, v]) => [norm(`${r.path}/${k}`), v])));
export function push(r, v) {
  const child = new Ref(`${r.path}/${pushId()}`);
  if (v === undefined) return child;
  const p = set(child, v).then(() => child);
  child.then = p.then.bind(p); child.catch = p.catch.bind(p);
  return child;
}
export function onValue(r, cb, err) {
  stream();
  let last, dead = false, n = 0;
  const sub = {
    async refresh() {
      const my = ++n;
      try {
        const v = await read(r.path);
        if (dead || my !== n) return;
        const j = JSON.stringify(v);
        if (j !== last) { last = j; cb(new Snap(r.key, v)); }
      } catch (e) {
        if (dead) return;
        dead = true; subs.delete(sub); err?.(e);
      }
    }
  };
  subs.add(sub);
  sub.refresh();
  return () => { dead = true; subs.delete(sub); };
}
