import { useEffect, useMemo, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { useDbValue, useLatest, useNow, go, P } from '../lib/hooks';
import { STATUS, ACTIVE, STEP_TARGET, TIMELINE_LABEL, stepAnomalies, rideTime, fmtEur } from '../lib/status';
import { fmtKm, haversineKm } from '../lib/geo';
import { alertBeep, localNotify } from '../lib/share';
import LiveMap from '../components/LiveMap';
import NewRide from './admin/NewRide';
import RideDetail, { Route, FRESH_MS, assignRide } from './admin/RideDetail';
import { Drivers, History, Stats, Settings } from './admin/Panels';

const firstName = (n = '') => n.split(' ')[0];

/** Attribution automatique : tourne dans le tableau de bord ouvert (pas de serveur sur l'offre gratuite). */
function useAutoAssign(org, rides, settings, members, now) {
  const cands = useDbValue(P(org, 'candidates'));
  const doing = useRef(new Set());
  useEffect(() => {
    const delay = (settings?.autoDelaySec || 60) * 1000;
    Object.entries(rides || {}).forEach(([id, r]) => {
      if (r.status !== 'open' || r.mode !== 'auto' || doing.current.has(id)) return;
      if (now - (r.createdAt || now) < delay) return;
      const list = Object.entries(cands?.[id] || {}).filter(([uid]) => members?.[uid]?.approved)
        .map(([uid, c]) => ({ uid, score: c.etaMin ?? (haversineKm(c, r.pickup) * 2) }))
        .sort((a, b) => a.score - b.score);
      if (!list.length) return;
      doing.current.add(id);
      assignRide(org, id, list[0].uid, members[list[0].uid].name).catch(() => doing.current.delete(id));
    });
  }, [org, rides, settings, members, cands, now]);
  return cands;
}

export default function Admin({ s, route }) {
  const org = s.orgId;
  const now = useNow(5000);
  const rides = useLatest(P(org, 'rides'), 500);
  const members = useDbValue(P(org, 'members'));
  const presence = useDbValue(P(org, 'presence'));
  const settings = useDbValue(P(org, 'settings'));
  const [tab, setTab] = useState('rides');
  const [preview, setPreview] = useState([]);
  const sel = route.startsWith(`/c/${org}/`) ? route.split('/')[3] : null;
  const creating = route === '/nouvelle';
  const cands = useAutoAssign(org, rides, settings, members, now);
  const track = useDbValue(sel ? P(org, 'rideTrack', sel) : null);

  const busy = useMemo(() => new Set(Object.values(rides || {}).filter((r) => ACTIVE.includes(r.status)).map((r) => r.assignedTo)), [rides]);
  const active = Object.entries(rides || {}).filter(([, r]) => r.status === 'open' || ACTIVE.includes(r.status))
    .sort((a, b) => (a[1].status === 'open' ? 0 : 1) - (b[1].status === 'open' ? 0 : 1) || (b[1].createdAt || 0) - (a[1].createdAt || 0));
  const pending = Object.values(members || {}).filter((m) => !m.approved).length;
  const ride = sel ? rides?.[sel] ?? (rides ? null : undefined) : undefined;

  // Alertes : nouveau volontaire, nouvelle inscription, étape validée loin du point prévu
  const seen = useRef(null);
  useEffect(() => {
    if (!rides || !members) return;
    const keys = new Set([
      ...Object.entries(cands || {}).flatMap(([rid, c]) => (rides[rid]?.status === 'open' ? Object.keys(c).map((u) => `c:${rid}:${u}`) : [])),
      ...Object.entries(members).filter(([, m]) => !m.approved).map(([u]) => `m:${u}`),
      ...Object.entries(rides).flatMap(([rid, r]) => stepAnomalies(r).map((st) => `g:${rid}:${st}`))
    ]);
    if (seen.current) {
      const fresh = [...keys].filter((k) => !seen.current.has(k));
      if (fresh.length) {
        const gps = fresh.find((k) => k.startsWith('g:'));
        alertBeep(!!gps);
        if (gps) { const [, rid, st] = gps.split(':'); localNotify('Alerte GPS', `${rides[rid]?.assignedName} : « ${TIMELINE_LABEL[st]} » loin du point prévu`); }
        else if (fresh.some((k) => k.startsWith('c:'))) localNotify('Chauffeur volontaire', 'Un chauffeur accepte une course');
        else localNotify('Nouvelle inscription', 'Un chauffeur attend votre validation');
      }
    }
    seen.current = keys;
  }, [cands, members, rides]);

  useEffect(() => { try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch {} }, []);
  useEffect(() => { if (sel || creating) setTab('rides'); }, [sel, creating]);
  useEffect(() => { if (!creating) setPreview([]); }, [creating]);

  // Carte
  const drivers = Object.entries(presence || {})
    .filter(([uid, p]) => p.online && p.lat != null && members?.[uid]?.approved && now - (p.updatedAt || 0) < 15 * 60000)
    .map(([uid, p]) => {
      const stale = now - (p.updatedAt || 0) > FRESH_MS;
      const mine = ride?.assignedTo === uid;
      const cand = ride?.status === 'open' && cands?.[sel]?.[uid];
      return { uid, lat: p.lat, lng: p.lng, name: members[uid].name, kind: stale ? 'stale' : mine ? 'best' : cand ? 'candidate' : busy.has(uid) ? 'busy' : 'free', label: mine || cand ? firstName(members[uid].name) : '', info: stale ? 'signal perdu' : busy.has(uid) ? 'en course' : 'libre' };
    });
  const points = creating ? preview : ride ? [{ ...ride.pickup, kind: 'pickup', label: 'Départ' }, { ...ride.dropoff, kind: 'dropoff', label: 'Destination' }] : [];
  const trackPts = Object.values(track || {}).sort((a, b) => a.t - b.t);
  const marks = ride?.stepPos ? Object.entries(ride.stepPos).filter(([k]) => STEP_TARGET[k]).map(([k, p]) => ({ ...p, warn: p.dist > 500, label: `${TIMELINE_LABEL[k]} · ${fmtKm(p.dist / 1000)} du point` })) : [];
  const dp = ride?.assignedTo && presence?.[ride.assignedTo];
  const lines = dp?.lat != null && ACTIVE.includes(ride.status) ? [{ from: dp, to: ride.status === 'onboard' ? ride.dropoff : ride.pickup, color: '#ff3d1f' }] : [];

  const tabs = [['rides', 'Courses', active.length], ['drivers', 'Chauffeurs', pending], ['history', 'Historique'], ['stats', 'Stats'], ['settings', 'Réglages']];
  const online = drivers.filter((d) => d.kind !== 'stale').length;

  return (
    <div className="admin">
      <header className="topbar">
        <span className="wm">dispatcher<span className="dot">.</span></span>
        <span className="org grow">{s.orgName}</span>
        <span className="pill hide-m">{online} en ligne</span>
        {s.isSuper && <a className="btn sm hide-m" href="#/super">Licences</a>}
        <button className="btn sm ghost" onClick={() => signOut(auth)}>Quitter</button>
      </header>
      <div className="admin-body">
        <aside className="side">
          <nav className="tabs">
            {tabs.map(([k, l, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (sel || creating) go('/'); }}>{l}{n ? <i>{n}</i> : null}</button>)}
          </nav>
          <div className="side-scroll">
            {tab === 'rides' && creating && <NewRide org={org} settings={settings} onPreview={setPreview} onCancel={() => go('/')} onCreated={(id) => go(`/c/${org}/${id}`)} />}
            {tab === 'rides' && !creating && sel && <RideDetail org={org} id={sel} ride={ride} presence={presence} members={members} busy={busy} settings={settings} onClose={() => go('/')} />}
            {tab === 'rides' && !creating && !sel && (
              <div className="list">
                <button className="btn go block" onClick={() => go('/nouvelle')}>Nouvelle course<span className="arr"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span></button>
                {rides === undefined && <div className="center-col"><span className="spinner" /></div>}
                {rides && !active.length && <p className="mut" style={{ textAlign: 'center', padding: 20 }}>Aucune course en cours.<br />Créez une course puis partagez-la dans votre groupe.</p>}
                {active.map(([id, r]) => {
                  const nc = r.status === 'open' ? Object.keys(cands?.[id] || {}).length : 0;
                  const al = stepAnomalies(r).length;
                  return (
                    <button key={id} className={`rcard ${nc || al ? 'hl' : ''}`} onClick={() => go(`/c/${org}/${id}`)}>
                      <div className="top">
                        <span className="badge" style={{ '--c': STATUS[r.status].color }}>{STATUS[r.status].short}</span>
                        {r.mode === 'auto' && r.status === 'open' && <span className="tag">Auto</span>}
                        {nc > 0 && <span className="tag red">{nc} volontaire{nc > 1 ? 's' : ''}</span>}
                        {al > 0 && <span className="tag red">Alerte GPS</span>}
                        <span className="price">{fmtEur(r.price)}</span>
                      </div>
                      <Route ride={r} />
                      <div className="meta"><span>{rideTime(r.scheduledAt)}</span>{r.assignedName && <span>{r.assignedName}</span>}</div>
                    </button>
                  );
                })}
              </div>
            )}
            {tab === 'drivers' && <Drivers org={org} orgName={s.orgName} members={members} presence={presence} busy={busy} rides={rides} now={now} />}
            {tab === 'history' && <History rides={rides} members={members} onOpen={(id) => go(`/c/${org}/${id}`)} />}
            {tab === 'stats' && <Stats rides={rides} />}
            {tab === 'settings' && <Settings org={org} settings={settings} orgName={s.orgName} isSuper={s.isSuper} key={settings ? 'l' : 'e'} />}
          </div>
        </aside>
        <section className="map-col">
          <LiveMap drivers={drivers} points={points} track={trackPts} marks={marks} lines={lines} fitKey={`${sel || ''}|${creating}|${points.length}|${drivers.length ? 1 : 0}`} />
          <div className="legend"><span><i style={{ background: '#111316' }} />Libre</span><span><i style={{ background: '#ff8a00' }} />En course</span><span><i style={{ background: '#ff3d1f' }} />Sélection</span><span><i style={{ background: '#b8bec4' }} />Signal perdu</span></div>
        </section>
      </div>
    </div>
  );
}
