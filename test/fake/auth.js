// Faux Firebase Auth : comptes sur le serveur de test, session par onglet
const KEY = 'fakeAuthUser';
const listeners = new Set();
const auth = { currentUser: JSON.parse(sessionStorage.getItem(KEY) || 'null') };
const emit = () => listeners.forEach((f) => f(auth.currentUser));
const setUser = (u) => { auth.currentUser = u; u ? sessionStorage.setItem(KEY, JSON.stringify(u)) : sessionStorage.removeItem(KEY); emit(); };
async function call(path, body) {
  const r = await fetch(`/__auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.code), { code: j.code });
  return j;
}
export const getAuth = () => auth;
export function onAuthStateChanged(_a, cb) { listeners.add(cb); setTimeout(() => cb(auth.currentUser), 0); return () => listeners.delete(cb); }
export async function createUserWithEmailAndPassword(_a, email, password) { const u = await call('signup', { email, password }); setUser(u); return { user: u }; }
export async function signInWithEmailAndPassword(_a, email, password) { const u = await call('signin', { email, password }); setUser(u); return { user: u }; }
export async function sendPasswordResetEmail(_a, email) { await call('reset', { email }); }
export async function signOut() { setUser(null); }
