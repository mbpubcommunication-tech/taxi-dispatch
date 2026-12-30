// Simulateur de la démo : les chauffeurs fictifs roulent, se portent volontaires et font leurs courses.
// Un seul onglet le fait tourner (verrou navigateur).
import { load, writeRaw } from './store.js';
import { DEMO_ORG, SIM } from './seed.js';

const O = `orgData/${DEMO_ORG}`;
const SIMS = new Set(SIM.map(([u]) => u));
const ACTIVE = ['assigned', 'enroute', 'arrived', 'onboard'];
const km = (a, b) => { const R = 6371, r = (d) => (d * Math.PI) / 180; const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const toward = (a, b, stepKm) => { const d = km(a, b); if (d <= stepKm) return { lat: b.lat, lng: b.lng }; const f = stepKm / d; return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f }; };
const state = {};

function tick() {
  const t = load();
  const d = t.orgData?.[DEMO_ORG];
  if (!d || !t.orgs?.[DEMO_ORG]?.active) return;
  const now = Date.now();
  const up = {};
  const rides = d.rides || {};
  const busy = new Map(Object.entries(rides).filter(([, r]) => ACTIVE.includes(r.status) && SIMS.has(r.assignedTo)).map(([id, r]) => [r.assignedTo, [id, r]]));

  SIM.forEach(([uid]) => {
    const p = d.presence?.[uid];
    if (!p?.online || p.lat == null) return;
    let pos = { lat: p.lat, lng: p.lng };
    const job = busy.get(uid);
    if (job) {
      const [id, r] = job;
      const st = (state[id] ||= { since: now });
      const target = r.status === 'onboard' ? r.dropoff : r.pickup;
      const R = `${O}/rides/${id}`;
      const step = (to, extra = {}) => { up[`${R}/status`] = to; up[`${R}/timeline/${to}`] = now; Object.assign(up, extra); st.since = now; };
      if (r.status === 'assigned' && now - st.since > 3000) step('enroute', { [`${R}/stepPos/enroute`]: { ...pos, acc: 8 } });
      else if (r.status === 'enroute' || r.status === 'onboard') {
        pos = toward(pos, target, 0.9);
        up[`${O}/rideTrack/${id}/t${now}`] = { ...pos, t: now };
        if (km(pos, target) < 0.03) {
          const to = r.status === 'enroute' ? 'arrived' : 'dropped';
          step(to, { [`${R}/stepPos/${to}`]: { ...pos, acc: 8, dist: Math.round(km(pos, target) * 1000) + 12 } });
        }
      } else if (r.status === 'arrived' && now - st.since > 5000) step('onboard', { [`${R}/stepPos/onboard`]: { ...pos, acc: 8, dist: 15 } });
    } else {
      const a = (state[uid] ||= { h: Math.random() * Math.PI * 2 });
      a.h += (Math.random() - 0.5) * 0.8;
      pos = { lat: pos.lat + Math.cos(a.h) * 0.0012, lng: pos.lng + Math.sin(a.h) * 0.0017 };
      if (km(pos, { lat: 48.8566, lng: 2.3522 }) > 9) a.h += Math.PI;
    }
    up[`${O}/presence/${uid}`] = { online: true, lat: pos.lat, lng: pos.lng, accuracy: 8, updatedAt: now };
  });

  // Volontaires sur les courses ouvertes
  Object.entries(rides).filter(([, r]) => r.status === 'open').forEach(([id, r]) => {
    const age = now - (r.createdAt || now);
    const free = SIM.map(([u]) => u).filter((u) => d.presence?.[u]?.online && !busy.has(u))
      .map((u) => ({ u, k: km(d.presence[u], r.pickup) })).sort((a, b) => a.k - b.k).slice(0, 2);
    free.forEach(({ u, k }, i) => {
      if (age > 5000 + i * 6000 && !d.candidates?.[id]?.[u]) {
        up[`${O}/candidates/${id}/${u}`] = { at: now, lat: d.presence[u].lat, lng: d.presence[u].lng, etaMin: Math.max(2, Math.round((k * 1.3 / 28) * 60)), km: Math.round(k * 13) / 10 };
      }
    });
  });
  if (Object.keys(up).length) writeRaw(up);
}

if (navigator.locks) navigator.locks.request('dispatch-demo-sim', () => new Promise(() => setInterval(tick, 2500)));
else setInterval(tick, 2500);
