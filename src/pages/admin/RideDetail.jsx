import { useEffect, useRef, useState } from 'react';
import { ask } from '../../components/Confirm';
import { ref, update, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { P, useDbValue } from '../../lib/hooks';
import { etaMany, fmtKm, fmtMin, haversineKm } from '../../lib/geo';
import { STATUS, ACTIVE, TIMELINE, TIMELINE_LABEL, STEP_TARGET, MAX_DIST_M, TARGET_LABEL, stepAnomalies, fmtTime, fmtEur, rideTime } from '../../lib/status';
import { rideMessage, rideLink, whatsappShare, telegramShare, copyText, nativeShare } from '../../lib/share';
import { errMsg } from '../Login';

export const FRESH_MS = 3 * 60 * 1000;
const initials = (n = '') => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2);

export function Route({ ride }) {
  return (
    <>
      <div className="rline"><span className="pt a">A</span><div>{ride.pickup.short}</div></div>
      <div className="rline"><span className="pt b">B</span><div>{ride.dropoff.short}</div></div>
    </>
  );
}

export function ShareBox({ org, id, ride, settings }) {
  const msg = rideMessage(ride, org, id);
  const link = rideLink(org, id);
  const [copied, setCopied] = useState(false);
  return (
    <div className="box">
      <b>Partager dans vos groupes</b>
      <pre className="share-msg">{msg}</pre>
      <div className="share-btns">
        <a className="btn sm wa" href={whatsappShare(msg)} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="btn sm tg" href={telegramShare(msg, link)} target="_blank" rel="noreferrer">Telegram</a>
        <button className="btn sm" onClick={async () => { if (await copyText(msg)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}>{copied ? 'Copié' : 'Copier'}</button>
        {navigator.share && <button className="btn sm" onClick={() => nativeShare(msg)}>Autre…</button>}
      </div>
      {(settings?.whatsappGroup || settings?.telegramGroup) && (
        <div className="share-btns small">
          {settings.whatsappGroup && <a className="btn sm ghost" href={settings.whatsappGroup} target="_blank" rel="noreferrer">Ouvrir le groupe WhatsApp</a>}
          {settings.telegramGroup && <a className="btn sm ghost" href={settings.telegramGroup} target="_blank" rel="noreferrer">Ouvrir le groupe Telegram</a>}
        </div>
      )}
    </div>
  );
}

/** Classement des chauffeurs disponibles par temps de trajet réel jusqu'au client. */
export function useRanking(ride, presence, members, busy, candidates) {
  const [rank, setRank] = useState(null);
  const last = useRef({ key: '', at: 0 });
  useEffect(() => {
    if (!ride || ride.status !== 'open') { setRank(null); return; }
    const now = Date.now();
    const list = Object.entries(presence || {})
      .filter(([uid, p]) => p.online && p.lat != null && now - (p.updatedAt || 0) < FRESH_MS && members?.[uid]?.approved && !busy.has(uid))
      .map(([uid, p]) => ({ uid, lat: p.lat, lng: p.lng, name: members[uid].name, car: members[uid].car }));
    const cands = Object.keys(candidates || {}).sort().join(',');
    const key = `${ride.pickup.lat},${ride.pickup.lng}|${list.map((d) => d.uid).join(',')}|${cands}`;
    if (key === last.current.key && now - last.current.at < 30000) return;
    last.current = { key, at: now };
    let stop = false;
    (async () => {
      const res = await etaMany(list, ride.pickup);
      if (stop) return;
      setRank(list.map((d, i) => ({ ...d, ...res[i], candidate: !!candidates?.[d.uid] })).sort((a, b) => a.min - b.min));
    })();
    return () => { stop = true; };
  }, [ride, presence, members, busy, candidates]);
  return rank;
}

export async function assignRide(org, id, uid, name) {
  await update(ref(db, P(org, 'rides', id)), { status: 'assigned', assignedTo: uid, assignedName: name, assignedAt: serverTimestamp() });
}

export default function RideDetail({ org, id, ride, presence, members, busy, settings, onClose }) {
  const client = useDbValue(P(org, 'rideClients', id));
  const allCands = useDbValue(P(org, 'candidates', id));
  const candidates = ride?.status === 'open' ? allCands : null;
  const rank = useRanking(ride, presence, members, busy, candidates);
  const [err, setErr] = useState('');
  const [busyBtn, setBusyBtn] = useState(false);
  if (!ride) return <div className="pad"><div className="head"><h3>Course</h3><button className="btn sm ghost" onClick={onClose}>Fermer</button></div><p className="mut">{ride === null ? 'Course introuvable.' : 'Chargement…'}</p></div>;

  const st = STATUS[ride.status] || STATUS.open;
  const anomalies = stepAnomalies(ride);
  const run = async (fn) => { setErr(''); setBusyBtn(true); try { await fn(); } catch (e) { setErr(errMsg(e)); } setBusyBtn(false); };
  const assign = (uid) => run(() => assignRide(org, id, uid, members?.[uid]?.name || 'Chauffeur'));
  const cancel = async () => (await ask({ title: 'Annuler cette course ?', ok: 'Annuler la course', cancel: 'Retour' })) && run(() => update(ref(db, P(org, 'rides', id)), { status: 'cancelled', cancelledAt: serverTimestamp() }));
  const unassign = async () => (await ask({ title: `Retirer la course à ${ride.assignedName} ?`, text: 'Elle sera remise en attente pour un autre chauffeur.', ok: 'Retirer' })) && run(async () => {
    const r = P(org, 'rides', id);
    await update(ref(db), {
      [`${r}/status`]: 'open', [`${r}/assignedTo`]: null, [`${r}/assignedName`]: null, [`${r}/assignedAt`]: null,
      [`${r}/timeline`]: null, [`${r}/stepPos`]: null, [P(org, 'rideTrack', id)]: null,
      ...Object.fromEntries(Object.keys(allCands || {}).map((u) => [P(org, 'candidates', id, u), null]))
    });
  });
  const driverPos = ride.assignedTo && presence?.[ride.assignedTo];
  const candList = Object.entries(candidates || {}).filter(([uid]) => !rank?.some((r) => r.uid === uid));

  return (
    <div className="pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="head" style={{ marginBottom: 0 }}>
        <span className="badge" style={{ '--c': st.color }}>{st.label}</span>
        <button className="btn sm ghost" onClick={onClose}>Fermer</button>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
        <div className="mut small">{rideTime(ride.scheduledAt)}{ride.tripKm ? ` · ${fmtKm(ride.tripKm)} · ${fmtMin(ride.tripMin)}` : ''} · {ride.passengers || 1} pass.</div>
        <span className="price big">{fmtEur(ride.price)}</span>
      </div>
      <Route ride={ride} />
      {ride.notes && <div className="notes">{ride.notes}</div>}
      {client && (client.name || client.phone) && (
        <div className="client"><span><b>{client.name || 'Client'}</b> {client.phone && <span className="mut">· {client.phone}</span>}</span>{client.phone && <a className="btn sm" href={`tel:${client.phone}`}>Appeler</a>}</div>
      )}
      {anomalies.length > 0 && (
        <div className="alert red">Contrôle GPS : étape « {anomalies.map((s) => TIMELINE_LABEL[s]).join(', ')} » validée à plus de {MAX_DIST_M} m du point prévu.</div>
      )}

      {ride.status === 'open' && (
        <>
          <ShareBox org={org} id={id} ride={ride} settings={settings} />
          <div>
            <div className="head" style={{ marginBottom: 8 }}><b>Chauffeurs les plus proches</b>{ride.mode === 'auto' && <span className="tag red">Auto</span>}</div>
            {rank === null && <div className="mut small"><span className="spinner sm" /> Calcul des temps de trajet…</div>}
            {rank && !rank.length && !candList.length && <div className="alert info">Aucun chauffeur en ligne et libre. Partagez la course dans vos groupes.</div>}
            {rank?.map((d, i) => (
              <div key={d.uid} className={`drow ${i === 0 ? 'best' : ''} ${d.candidate ? 'pending' : ''}`}>
                <span className="av on">{initials(d.name)}</span>
                <div className="grow"><b>{d.name}</b><small>{d.car || ''} {d.candidate ? '· volontaire' : ''}</small></div>
                <div style={{ textAlign: 'right' }}><div className="tm">{fmtMin(d.min)}</div><small className="mut">{fmtKm(d.km)}</small></div>
                <button className="btn sm dark" disabled={busyBtn} onClick={() => assign(d.uid)}>Attribuer</button>
              </div>
            ))}
            {candList.map(([uid, c]) => (
              <div key={uid} className="drow pending">
                <span className="av">{initials(members?.[uid]?.name)}</span>
                <div className="grow"><b>{members?.[uid]?.name || 'Chauffeur'}</b><small>Volontaire · {c.etaMin != null ? fmtMin(c.etaMin) : fmtKm(haversineKm(c, ride.pickup))}</small></div>
                <button className="btn sm dark" disabled={busyBtn || !members?.[uid]?.approved} onClick={() => assign(uid)}>Attribuer</button>
              </div>
            ))}
          </div>
        </>
      )}

      {ride.assignedTo && (
        <div className="box">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="av on">{initials(ride.assignedName)}</span>
            <div className="grow"><b>{ride.assignedName}</b><small className="mut" style={{ display: 'block' }}>{members?.[ride.assignedTo]?.car} {members?.[ride.assignedTo]?.plate}</small></div>
            {members?.[ride.assignedTo]?.phone && <a className="btn sm" href={`tel:${members[ride.assignedTo].phone}`}>Appeler</a>}
          </div>
          {driverPos?.lat != null && ACTIVE.includes(ride.status) && (
            <div className="mut small">Position mise à jour à {fmtTime(driverPos.updatedAt)} · à {fmtKm(haversineKm(driverPos, ride.status === 'onboard' ? ride.dropoff : ride.pickup))} {ride.status === 'onboard' ? 'de la destination' : 'du client'}</div>
          )}
          <ul className="timeline">
            {TIMELINE.map((k) => {
              const t = k === 'createdAt' || k === 'assignedAt' ? ride[k] : ride.timeline?.[k];
              const pos = ride.stepPos?.[k];
              const bad = pos?.dist > MAX_DIST_M;
              return (
                <li key={k} className={`${t ? 'done' : ''} ${bad ? 'bad' : ''}`}>
                  <span>{TIMELINE_LABEL[k]}{pos && STEP_TARGET[k] && <em className={bad ? 'bad' : 'ok'}>{bad ? 'Alerte · ' : ''}GPS à {fmtKm(pos.dist / 1000)} {TARGET_LABEL[STEP_TARGET[k]]}</em>}</span>
                  <span>{t ? fmtTime(t) : ''}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {err && <div className="alert error">{err}</div>}
      <div className="actions">
        {ACTIVE.includes(ride.status) && <button className="btn sm" disabled={busyBtn} onClick={unassign}>Retirer au chauffeur</button>}
        {(ride.status === 'open' || ACTIVE.includes(ride.status)) && <button className="btn sm danger" disabled={busyBtn} onClick={cancel}>Annuler la course</button>}
      </div>
    </div>
  );
}
