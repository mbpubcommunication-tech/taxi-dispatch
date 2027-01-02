import { DEMO_ADMIN, DEMO_DRIVER, SIM } from './seed.js';
const USERS = 'dispatchDemoUsers_v1', KEY = 'dispatchDemoSession';
const listeners = new Set();
const auth = { currentUser: JSON.parse(sessionStorage.getItem(KEY) || 'null') };
// Fichier de test chauffeur : connecté directement comme « Chauffeur Démo »
const wanted = (() => { try { return new URLSearchParams(location.search).get('qui'); } catch { return null; } })();
if (wanted === 'dispatcheur') auth.currentUser = { uid: DEMO_ADMIN.uid, email: DEMO_ADMIN.email };
else if (wanted === 'chauffeur' || (import.meta.env.VITE_DEMO_ROLE === 'driver' && !auth.currentUser)) auth.currentUser = { uid: DEMO_DRIVER.uid, email: DEMO_DRIVER.email };
const users = () => {
  let u = null; try { u = JSON.parse(localStorage.getItem(USERS) || 'null'); } catch {}
  if (!u) {
    u = { [DEMO_ADMIN.email]: DEMO_ADMIN, [DEMO_DRIVER.email]: DEMO_DRIVER };
    SIM.forEach(([uid]) => { u[`${uid}@demo.fr`] = { uid, email: `${uid}@demo.fr`, password: 'demo123' }; });
    localStorage.setItem(USERS, JSON.stringify(u));
  }
  return u;
};
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const setUser = (u) => { auth.currentUser = u; u ? sessionStorage.setItem(KEY, JSON.stringify(u)) : sessionStorage.removeItem(KEY); listeners.forEach((f) => f(u)); };
export const getAuth = () => auth;
export function onAuthStateChanged(_a, cb) { listeners.add(cb); setTimeout(() => cb(auth.currentUser), 0); return () => listeners.delete(cb); }
export async function createUserWithEmailAndPassword(_a, email, password) {
  const e = email.trim().toLowerCase(), all = users();
  if (!/^\S+@\S+\.\S+$/.test(e)) fail('auth/invalid-email');
  if (all[e]) fail('auth/email-already-in-use');
  if (password.length < 6) fail('auth/weak-password');
  const u = { uid: `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, email: e };
  all[e] = { ...u, password }; localStorage.setItem(USERS, JSON.stringify(all));
  setUser(u); return { user: u };
}
export async function signInWithEmailAndPassword(_a, email, password) {
  const u = users()[email.trim().toLowerCase()];
  if (!u || u.password !== password) fail('auth/invalid-credential');
  setUser({ uid: u.uid, email: u.email }); return { user: auth.currentUser };
}
export async function sendPasswordResetEmail() {}
export async function signOut() { setUser(null); }
