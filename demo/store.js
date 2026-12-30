// Base de démo dans le navigateur, avec les VRAIES règles de sécurité appliquées à chaque lecture/écriture
import rules from '../database.rules.json';
import { applyWrite, canRead, getAt, setAt } from '../test/fake/rules-engine.js';
import { seed } from './seed.js';

const KEY = 'dispatchDemoDb_v1';
const ch = 'BroadcastChannel' in window ? new BroadcastChannel('dispatch-demo') : null;
const listeners = new Set();
export function load() {
  let t = null;
  try { t = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  if (!t) { t = seed(); save(t, false); }
  return t;
}
function save(t, notify = true) {
  localStorage.setItem(KEY, JSON.stringify(t));
  if (notify) { ch?.postMessage(1); listeners.forEach((f) => f()); }
}
ch && (ch.onmessage = () => listeners.forEach((f) => f()));
window.addEventListener('storage', (e) => e.key === KEY && listeners.forEach((f) => f()));
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
export function read(path, uid) {
  const t = load();
  if (!canRead(rules, t, path, uid ? { uid } : null)) throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'PERMISSION_DENIED' });
  return getAt(t, path);
}
export function write(updates, uid) {
  const t = applyWrite(rules, load(), updates, uid ? { uid } : null) || {};
  save(t);
}
/** Écriture interne du simulateur (chauffeurs fictifs), sans passer par les règles */
export function writeRaw(updates) {
  let t = load();
  for (const [p, v] of Object.entries(updates)) t = setAt(t, p, v);
  save(t || {});
}
export function resetDemo() { localStorage.removeItem(KEY); localStorage.removeItem('dispatchDemoUsers_v1'); sessionStorage.clear(); location.hash = '/'; location.reload(); }
window.resetDemo = resetDemo;
