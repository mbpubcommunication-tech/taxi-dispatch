import { getAuth } from './auth.js';
import { read, write, onChange } from './store.js';
const auth = getAuth();
const uid = () => auth.currentUser?.uid || '';
const norm = (p) => (p || '').split('/').filter(Boolean).join('/');
const PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
function pushId() { let t = Date.now(), s = ''; for (let i = 0; i < 8; i++) { s = PUSH[t % 64] + s; t = Math.floor(t / 64); } for (let i = 0; i < 12; i++) s += PUSH[Math.floor(Math.random() * 64)]; return s; }
class Ref { constructor(p) { this.path = norm(p); this.key = this.path.split('/').pop() || null; } }
class Snap { constructor(k, v) { this.key = k; this._v = v ?? null; } val() { return this._v; } exists() { return this._v !== null; } }
export const getDatabase = () => ({});
export const ref = (_d, p = '') => new Ref(p);
export const query = (r) => r;
export const orderByChild = () => null;
export const limitToLast = () => null;
export const serverTimestamp = () => ({ '.sv': 'timestamp' });
export const get = async (r) => new Snap(r.key, read(r.path, uid()));
export const set = async (r, v) => write({ [r.path]: v }, uid());
export const remove = async (r) => write({ [r.path]: null }, uid());
export const update = async (r, vals) => write(Object.fromEntries(Object.entries(vals).map(([k, v]) => [norm(`${r.path}/${k}`), v])), uid());
export function push(r, v) {
  const c = new Ref(`${r.path}/${pushId()}`);
  if (v === undefined) return c;
  const p = set(c, v).then(() => c); c.then = p.then.bind(p); c.catch = p.catch.bind(p); return c;
}
export function onValue(r, cb, err) {
  let last, dead = false;
  const run = () => {
    if (dead) return;
    try { const v = read(r.path, uid()); const j = JSON.stringify(v); if (j !== last) { last = j; cb(new Snap(r.key, v)); } }
    catch (e) { dead = true; off(); err?.(e); }
  };
  const off = onChange(() => setTimeout(run, 0));
  setTimeout(run, 0);
  return () => { dead = true; off(); };
}
