import { useEffect, useRef, useState } from 'react';
import { ask } from '../components/Confirm';
import { signOut } from 'firebase/auth';
import { ref, set, get, update, push, serverTimestamp } from 'firebase/database';
import { auth, db } from '../firebase';
import { useDbValue, useLatest, useNow, go, P } from '../lib/hooks';
import { STATUS, ACTIVE, NEXT, STEP_TARGET, MAX_DIST_M, TARGET_LABEL, fmtEur, fmtDate, rideTime } from '../lib/status';
import { haversineKm, eta, fmtKm, fmtMin, wazeUrl, gmapsUrl } from '../lib/geo';
import { alertBeep, localNotify, unlockAudio } from '../lib/share';
import { watchPosition, nativeGps, nativeWrite, askNotifications } from '../lib/native';
import LiveMap from '../components/LiveMap';
import { errMsg } from './Login';
import { Route } from './admin/RideDetail';

const TRACKING = ['enroute', 'arrived', 'onboard'];

/** GPS : actif seulement quand le chauffeur est en ligne ou en course. */
function useGps(org, uid, on, trackRide) {
  const [pos, setPos] = useState(null);
  const [err, setErr] = useState('');
  const last = useRef({ t: 0, p: null });
  const lastTrack = useRef({ t: 0, p: null });
  const trackRef = useRef(trackRide);
  trackRef.current = trackRide;

  useEffect(() => {
    if (!on) { setPos(null); return; }
    if (!nativeGps && !navigator.geolocation) { setErr("Ce téléphone ne donne pas sa position."); return; }
    setErr('');
    // Sur l'APK : écriture HTTP native, qui continue quand l'application est en arrière-plan
    const writePresence = (p) => (nativeGps
      ? nativeWrite('PUT', P(org, 'presence', uid), { online: true, ...p, updatedAt: { '.sv': 'timestamp' } })
      : set(ref(db, P(org, 'presence', uid)), { online: true, ...p, updatedAt: serverTimestamp() }));
    const writeTrack = (tr, p) => (nativeGps
      ? nativeWrite('POST', P(org, 'rideTrack', tr), { lat: p.lat, lng: p.lng, t: { '.sv': 'timestamp' } })
      : push(ref(db, P(org, 'rideTrack', tr)), { lat: p.lat, lng: p.lng, t: serverTimestamp() }));
    return watchPosition(
      (c) => {
        const p = { lat: c.lat, lng: c.lng, accuracy: Math.round(c.accuracy || 0) };
        if (c.heading != null && !Number.isNaN(c.heading)) p.heading = Math.round(c.heading);
        if (c.speed != null && !Number.isNaN(c.speed)) p.speed = Math.round(c.speed * 3.6);
        setPos(p); setErr('');
        const now = Date.now();
        const moved = last.current.p ? haversineKm(last.current.p, p) * 1000 : Infinity;
        if (now - last.current.t > 10000 || moved > 50) {
          last.current = { t: now, p };
          writePresence(p).catch(() => {});
        }
        const tr = trackRef.current;
        if (tr) {
          const m = lastTrack.current.p ? haversineKm(lastTrack.current.p, p) * 1000 : Infinity;
          if (now - lastTrack.current.t > 20000 || m > 150) {
            lastTrack.current = { t: now, p };
            writeTrack(tr, p).catch(() => {});
          }
        }
      },
      (code) => setErr(code === 'denied' ? (nativeGps ? 'Autorisez la localisation « Toujours » pour dispatcher. dans les réglages.' : 'Autorisez la localisation pour ce site dans les réglages du téléphone.') : 'Position GPS indisponible, réessai…')
    );
  }, [on, org, uid]);

  // Écran allumé pendant le service
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock, stop = false;
    const get = () => navigator.wakeLock.request('screen').then((l) => { if (stop) l.release(); else lock = l; }).catch(() => {});
    get();
    const vis = () => document.visibilityState === 'visible' && get();
    document.addEventListener('visibilitychange', vis);
    return () => { stop = true; lock?.release?.(); document.removeEventListener('visibilitychange', vis); };
  }, [on]);
  return { pos, err };
}

function currentPosition() {
  return new Promise((res, rej) => navigator.geolocation.getCurrentPosition(
    (g) => res({ lat: g.coords.latitude, lng: g.coords.longitude, acc: Math.round(g.coords.accuracy || 0) }), rej,
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
  ));
}

function ActiveRide({ org, id, ride, pos }) {
  const client = useDbValue(P(org, 'rideClients', id));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(null);
  const target = ride.status === 'onboard' ? ride.dropoff : ride.pickup;
  const next = NEXT[ride.status];
  const posKey = pos ? `${pos.lat.toFixed(3)},${pos.lng.toFixed(3)}` : '';
  useEffect(() => { let s = false; if (pos) eta(pos, target).then((r) => !s && setLeft(r)); return () => { s = true; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posKey, ride.status]);

  async function step() {
    setErr(''); setBusy(true);
    try {
      let p = null;
      try { p = await currentPosition(); } catch { p = pos ? { lat: pos.lat, lng: pos.lng, acc: pos.accuracy || 0 } : null; }
      const tk = STEP_TARGET[next.to];
      const dist = p && tk ? Math.round(haversineKm(p, ride[tk]) * 1000) : null;
      if (tk && !p && !(await ask({ big: 'GPS introuvable', title: 'Valider sans position ?', text: 'Le dispatcheur verra une alerte sur cette course.', ok: 'Valider quand même', cancel: 'Annuler' }))) { setBusy(false); return; }
      if (dist != null && dist > MAX_DIST_M && !(await ask({ big: <>{fmtKm(dist / 1000)}<small>{tk === 'dropoff' ? 'de la destination' : 'du client'}</small></>, title: tk === 'dropoff' ? "Vous n'êtes pas à destination" : "Vous n'êtes pas chez le client", text: "Si vous validez maintenant, le dispatcheur verra une alerte GPS sur cette course.", ok: 'Valider quand même', cancel: 'Attendre' }))) { setBusy(false); return; }
      const r = P(org, 'rides', id);
      const up = { [`${r}/status`]: next.to, [`${r}/timeline/${next.to}`]: serverTimestamp() };
      if (p) up[`${r}/stepPos/${next.to}`] = { lat: p.lat, lng: p.lng, acc: p.acc, ...(dist != null ? { dist } : {}) };
      else if (tk) up[`${r}/stepPos/${next.to}`] = { lat: ride[tk].lat, lng: ride[tk].lng, acc: 0, dist: 99999 };
      await update(ref(db), up);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }

  return (
    <div className="active-ride">
      <LiveMap className="driver-map" me={pos} points={[{ ...ride.pickup, kind: 'pickup' }, { ...ride.dropoff, kind: 'dropoff' }]} lines={pos ? [{ from: pos, to: target, color: '#ff3d1f' }] : []} fitKey={`${id}|${ride.status}|${pos ? 1 : 0}`} />
      <div className="sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="badge" style={{ '--c': STATUS[ride.status].color }}>{STATUS[ride.status].label}</span>
          <span className="price big">{fmtEur(ride.price)}</span>
        </div>
        <Route ride={ride} />
        {left && <div className="eta"><span className="mut small">{ride.status === 'onboard' ? 'Jusqu\'à la destination' : 'Jusqu\'au client'}</span><b>{fmtMin(left.min)} · {fmtKm(left.km)}</b></div>}
        {ride.notes && <div className="notes">{ride.notes}</div>}
        {client && (client.name || client.phone) && (
          <div className="client"><span><b>{client.name || 'Client'}</b></span>{client.phone && <a className="btn sm dark" href={`tel:${client.phone}`}>Appeler</a>}</div>
        )}
        <div className="two">
          <a className="btn" href={wazeUrl(target)} target="_blank" rel="noreferrer">Waze</a>
          <a className="btn" href={gmapsUrl(target)} target="_blank" rel="noreferrer">Google Maps</a>
        </div>
        {err && <div className="alert error">{err}</div>}
        {next && (
          <button className="btn go block" disabled={busy} onClick={step}>
            {busy ? 'Vérification GPS…' : next.label}
            <span className="arr"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></span>
          </button>
        )}
        <p className="mut small" style={{ margin: 0, textAlign: 'center' }}>Chaque étape est vérifiée par GPS.</p>
      </div>
    </div>
  );
}

function OpenRide({ org, id, ride, pos, mine, online, focus }) {
  const [left, setLeft] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const key = pos ? `${pos.lat.toFixed(2)},${pos.lng.toFixed(2)}` : '';
  useEffect(() => { let s = false; if (pos) eta(pos, ride.pickup).then((r) => !s && setLeft(r)); return () => { s = true; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, id]);
  async function accept() {
    setErr(''); setBusy(true);
    try {
      if (!pos) throw new Error('Passez en ligne pour envoyer votre position.');
      await set(ref(db, P(org, 'candidates', id, auth.currentUser.uid)), {
        at: serverTimestamp(), lat: pos.lat, lng: pos.lng,
        ...(left ? { etaMin: Math.round(left.min), km: Math.round(left.km * 10) / 10 } : {})
      });
      setDone(true);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }
  return (
    <div className={`rcard static ${focus ? 'hl' : ''}`} style={{ background: '#fff' }}>
      <div className="top"><span className="badge" style={{ '--c': STATUS.open.color }}>{rideTime(ride.scheduledAt)}</span><span className="price">{fmtEur(ride.price)}</span></div>
      <Route ride={ride} />
      <div className="meta">
        {left && <span><b style={{ color: 'var(--ink)' }}>{fmtMin(left.min)}</b> jusqu'au client ({fmtKm(left.km)})</span>}
        {ride.tripKm && <span>Trajet {fmtKm(ride.tripKm)}</span>}
        <span>{ride.passengers || 1} pass.</span>
      </div>
      {ride.notes && <div className="notes">{ride.notes}</div>}
      {err && <div className="alert error">{err}</div>}
      {mine || done
        ? <div className="accepted"><span>Vous êtes volontaire. Le dispatcheur choisit.</span></div>
        : <button className="btn red block" disabled={busy || !online} onClick={accept}>{online ? "J'accepte la course" : 'Passez en ligne pour accepter'}</button>}
    </div>
  );
}

export default function Driver({ s, route }) {
  const org = s.orgId;
  const uid = s.user.uid;
  const now = useNow(20000);
  const rides = useLatest(P(org, 'rides'), 300);
  const presence = useDbValue(P(org, 'presence', uid));
  const [tab, setTab] = useState('rides');
  const [myCands, setMyCands] = useState({});
  const online = !!presence?.online;
  const activeEntry = Object.entries(rides || {}).find(([, r]) => r.assignedTo === uid && ACTIVE.includes(r.status));
  const trackRide = activeEntry && TRACKING.includes(activeEntry[1].status) ? activeEntry[0] : null;
  const { pos, err } = useGps(org, uid, online || !!activeEntry, trackRide);
  const focus = route.startsWith(`/c/${org}/`) ? route.split('/')[3] : null;

  const open = Object.entries(rides || {}).filter(([, r]) => r.status === 'open')
    .sort((a, b) => (a[0] === focus ? -1 : b[0] === focus ? 1 : (b[1].createdAt || 0) - (a[1].createdAt || 0)));
  const history = Object.entries(rides || {}).filter(([, r]) => r.assignedTo === uid && (r.status === 'dropped' || r.status === 'cancelled')).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  const focusRide = focus && rides?.[focus];

  // Mes candidatures (lecture limitée à ma propre entrée par les règles)
  const openIds = open.map(([id]) => id).join(',');
  useEffect(() => {
    let stop = false;
    Promise.all(open.map(([id]) => get(ref(db, P(org, 'candidates', id, uid))).then((v) => [id, v.exists()]).catch(() => [id, false])))
      .then((l) => !stop && setMyCands(Object.fromEntries(l)));
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openIds, org, uid]);

  // Sons : nouvelle course (en ligne), course attribuée
  const seen = useRef(null);
  useEffect(() => {
    if (!rides) return;
    const openSet = new Set(open.map(([id]) => id));
    const act = activeEntry?.[0] || null;
    if (seen.current) {
      if (act && act !== seen.current.act) { alertBeep(true); localNotify('Course attribuée', `${activeEntry[1].pickup.short} → ${activeEntry[1].dropoff.short}`); }
      else if (online && [...openSet].some((id) => !seen.current.open.has(id))) { alertBeep(); localNotify('Nouvelle course', 'Une course est disponible'); }
    }
    seen.current = { open: openSet, act };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rides]);

  async function toggle() {
    unlockAudio();
    askNotifications();
    if (online) await set(ref(db, P(org, 'presence', uid)), { online: false, updatedAt: serverTimestamp() });
    else {
      try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch {}
      await set(ref(db, P(org, 'presence', uid)), { online: true, updatedAt: serverTimestamp() });
    }
  }
  // Un chauffeur « en ligne » qui ne donne plus de nouvelles depuis longtemps repasse hors ligne à la réouverture
  useEffect(() => {
    if (presence?.online && !activeEntry && now - (presence.updatedAt || 0) > 6 * 3600000) set(ref(db, P(org, 'presence', uid)), { online: false, updatedAt: serverTimestamp() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presence?.online]);

  return (
    <div className="driver">
      <header className="topbar">
        <span className="wm">dispatcher<span className="dot">.</span></span>
        <span className="org grow">{s.orgName}</span>
        <button className={`toggle ${online ? 'on' : ''}`} onClick={toggle} aria-pressed={online}>
          <span className="k" />{online ? 'En ligne' : 'Hors ligne'}
        </button>
      </header>
      {(online || activeEntry) && <div className="gps-note">{err || (pos ? `Position partagée avec ${s.orgName} · précision ${pos.accuracy} m` : 'Recherche du GPS…')}</div>}
      {!online && !activeEntry && <div className="gps-note" style={{ background: '#e9ecef', color: '#5b6168' }}>Hors ligne : votre position n'est pas partagée.</div>}
      <main className="driver-main">
        {activeEntry ? (
          <ActiveRide org={org} id={activeEntry[0]} ride={activeEntry[1]} pos={pos} />
        ) : (
          <>
            <nav className="tabs" style={{ background: '#fff' }}>
              <button className={tab === 'rides' ? 'on' : ''} onClick={() => setTab('rides')}>Courses{open.length ? <i>{open.length}</i> : null}</button>
              <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>Mes courses</button>
              <button className={tab === 'me' ? 'on' : ''} onClick={() => setTab('me')}>Profil</button>
            </nav>
            {tab === 'rides' && (
              <div className="list">
                {focus && focusRide && focusRide.status !== 'open' && (
                  <div className="alert info">Cette course n'est plus disponible ({focusRide.assignedTo === uid ? 'elle vous a été attribuée' : STATUS[focusRide.status]?.short.toLowerCase()}).</div>
                )}
                {rides === undefined && <div className="center-col"><span className="spinner" /></div>}
                {rides && !open.length && <p className="mut" style={{ textAlign: 'center', padding: 30 }}>Aucune course disponible.<br />{online ? 'Restez en ligne : vous serez prévenu par un son.' : 'Passez en ligne pour être prévenu.'}</p>}
                {open.map(([id, r]) => <OpenRide key={id} org={org} id={id} ride={r} pos={pos} online={online} mine={myCands[id]} focus={id === focus} />)}
              </div>
            )}
            {tab === 'history' && (
              <div className="list">
                <div className="kpis">
                  <div className="kpi"><small>Courses terminées</small><b>{history.filter(([, r]) => r.status === 'dropped').length}</b></div>
                  <div className="kpi"><small>Total</small><b>{fmtEur(history.filter(([, r]) => r.status === 'dropped').reduce((a, [, r]) => a + (Number(r.price) || 0), 0))}</b></div>
                </div>
                {history.map(([id, r]) => (
                  <div key={id} className="rcard static" style={{ background: '#fff' }}>
                    <div className="top"><span className="badge" style={{ '--c': STATUS[r.status].color }}>{STATUS[r.status].short}</span><span className="mut small">{fmtDate(r.createdAt)}</span><span className="price">{fmtEur(r.price)}</span></div>
                    <Route ride={r} />
                  </div>
                ))}
                {!history.length && <p className="mut" style={{ textAlign: 'center' }}>Pas encore de course.</p>}
              </div>
            )}
            {tab === 'me' && (
              <div className="pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="box">
                  <b style={{ fontSize: 20 }}>{s.member.name}</b>
                  <span className="mut">{[s.member.car, s.member.plate].filter(Boolean).join(' · ')}</span>
                  <span className="mut">{s.member.phone} · {s.user.email}</span>
                </div>
                <div className="alert info small">Votre position n'est envoyée qu'à {s.orgName}, et seulement quand vous êtes en ligne ou en course. Hors ligne, elle est effacée.</div>
                <button className="btn" onClick={async () => { if (online) await toggle(); signOut(auth); go('/'); }}>Se déconnecter</button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
