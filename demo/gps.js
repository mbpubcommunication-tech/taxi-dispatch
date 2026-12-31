// GPS simulé de la démo : le « Chauffeur Démo » part de l'Opéra et roule vers le client puis la destination.
import { load } from './store.js';
import { DEMO_ORG, DEMO_DRIVER } from './seed.js';

const KEY = 'dispatchDemoGps';
const ACTIVE = ['enroute', 'onboard'];
const km = (a, b) => { const R = 6371, r = (d) => (d * Math.PI) / 180; const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
let pos = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } })() || { lat: 48.8719, lng: 2.3316 };
export const demoDriverPos = () => pos;

function step() {
  const rides = load().orgData?.[DEMO_ORG]?.rides || {};
  const r = Object.values(rides).find((x) => x.assignedTo === DEMO_DRIVER.uid && ACTIVE.includes(x.status));
  if (r) {
    const t = r.status === 'onboard' ? r.dropoff : r.pickup;
    const d = km(pos, t), s = Math.max(0.35, d / 5); // démo accélérée : arrivée en ~20-30 s
    pos = d <= s ? { lat: t.lat, lng: t.lng } : { lat: pos.lat + (t.lat - pos.lat) * (s / d), lng: pos.lng + (t.lng - pos.lng) * (s / d) };
    localStorage.setItem(KEY, JSON.stringify(pos));
  }
}
const coords = () => ({ coords: { latitude: pos.lat, longitude: pos.lng, accuracy: 8, heading: null, speed: null }, timestamp: Date.now() });
const watchers = new Map();
let n = 0;
setInterval(() => { step(); watchers.forEach((cb) => cb(coords())); }, 2000);
try {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
    getCurrentPosition: (ok) => setTimeout(() => ok(coords()), 200),
    watchPosition: (ok) => { const id = ++n; watchers.set(id, ok); setTimeout(() => ok(coords()), 200); return id; },
    clearWatch: (id) => watchers.delete(id)
  } });
} catch {}
