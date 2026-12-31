// Simulateur de la démo : les chauffeurs fictifs roulent, se portent volontaires et font leurs courses.
// Un seul onglet le fait tourner (verrou navigateur).
import { load, writeRaw } from './store.js';
import { DEMO_ORG, SIM, DEMO_DRIVER } from './seed.js';
import { demoDriverPos } from './gps.js';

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

  autoDispatch(d, rides, now, up);

  // Volontaires sur les courses ouvertes (pas sur celles envoyées au chauffeur démo)
  Object.entries(rides).filter(([id, r]) => r.status === 'open' && !id.startsWith('auto-')).forEach(([id, r]) => {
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

// Le « dispatcheur » de la démo envoie des courses au Chauffeur Démo quand il est en ligne
const DEST = [['Aéroport d\'Orly', 48.7262, 2.3652], ['Gare de Lyon', 48.8443, 2.3744], ['Gare du Nord', 48.8809, 2.3553], ['La Défense', 48.8918, 2.2380], ['Tour Eiffel', 48.8584, 2.2945], ['Gare Montparnasse', 48.8414, 2.3209], ['Aéroport Charles de Gaulle T2', 49.0034, 2.5710]];
const STREETS = ['12 rue de Rivoli', '45 boulevard Haussmann', '8 rue Lafayette', '3 place de la Madeleine', '27 avenue de l\'Opéra', '60 rue de Richelieu', '14 rue Saint-Honoré'];
const CLIENTS = [['Mme Laurent', '06 45 12 78 90'], ['M. Bernard', '07 61 23 45 98'], ['Mme Nguyen', '06 12 98 76 54'], ['M. Diallo', '06 77 34 21 09']];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function autoDispatch(d, rides, now, up) {
  const me = DEMO_DRIVER.uid;
  const online = d.presence?.[me]?.online;
  const mine = Object.entries(rides).some(([, r]) => r.assignedTo === me && ACTIVE.includes(r.status));
  const open = Object.entries(rides).filter(([id, r]) => id.startsWith('auto-') && r.status === 'open');
  const st = (state.auto ||= { next: 0 });
  // Le chauffeur a accepté : on lui attribue
  open.forEach(([id, r]) => {
    if (d.candidates?.[id]?.[me]) {
      Object.assign(up, { [`${O}/rides/${id}/status`]: 'assigned', [`${O}/rides/${id}/assignedTo`]: me, [`${O}/rides/${id}/assignedName`]: d.members[me].name, [`${O}/rides/${id}/assignedAt`]: now });
    } else if (now - r.createdAt > 120000) up[`${O}/rides/${id}/status`] = 'cancelled';
  });
  if (!online || mine || open.length) { st.next = 0; return; }
  if (!st.next) { st.next = now + 5000; return; }
  if (now < st.next) return;
  st.next = 0;
  const p = demoDriverPos();
  const a = Math.random() * Math.PI * 2, k = 0.8 + Math.random() * 1.2;
  const pickup = { lat: p.lat + Math.cos(a) * k / 111, lng: p.lng + Math.sin(a) * k / 73 };
  const [dn, dlat, dlng] = pick(DEST);
  const street = pick(STREETS), [cn, cp] = pick(CLIENTS);
  const trip = km(pickup, { lat: dlat, lng: dlng });
  const id = `auto-${now}`;
  up[`${O}/rides/${id}`] = {
    pickup: { label: `${street}, Paris`, short: `${street}, Paris`, ...pickup }, dropoff: { label: `${dn}, Paris`, short: dn, lat: dlat, lng: dlng },
    price: Math.max(15, Math.round(10 + trip * 2.1)), passengers: 1 + Math.floor(Math.random() * 3), status: 'open', mode: 'manual', createdAt: now,
    tripKm: Math.round(trip * 13) / 10, tripMin: Math.round((trip * 1.3 / 28) * 60), notes: pick(['1 valise', '2 bagages', 'Client à l\'accueil', 'Siège enfant'])
  };
  up[`${O}/rideClients/${id}`] = { name: cn, phone: cp };
}

if (navigator.locks) navigator.locks.request('dispatch-demo-sim', () => new Promise(() => setInterval(tick, 2500)));
else setInterval(tick, 2500);
