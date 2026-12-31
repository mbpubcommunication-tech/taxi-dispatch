import { useState } from 'react';
import { ask } from '../../components/Confirm';
import { ref, update, set } from 'firebase/database';
import { db } from '../../firebase';
import { P } from '../../lib/hooks';
import { fmtTime, fmtDate, fmtEur, STATUS, stepAnomalies } from '../../lib/status';
import { inviteLink, whatsappShare, copyText } from '../../lib/share';
import { errMsg } from '../Login';
import { FRESH_MS, Route } from './RideDetail';

const initials = (n = '') => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2);

export function driverState(uid, presence, busy, now) {
  const p = presence?.[uid];
  if (busy.has(uid)) return { label: 'En course', c: '#ff8a00', on: true };
  if (p?.online && now - (p.updatedAt || 0) < FRESH_MS) return { label: 'Disponible', c: '#14833f', on: true };
  if (p?.online) return { label: 'Signal perdu', c: '#b8bec4', on: false };
  return { label: 'Hors ligne', c: '#8a9097', on: false };
}

export function Drivers({ org, orgName, members, presence, busy, rides, now }) {
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const list = Object.entries(members || {}).sort((a, b) => (a[1].approved === b[1].approved ? a[1].name.localeCompare(b[1].name) : a[1].approved ? 1 : -1));
  const done = (uid) => Object.values(rides || {}).filter((r) => r.assignedTo === uid && r.status === 'dropped').length;
  const run = (fn) => { setErr(''); fn().catch((e) => setErr(errMsg(e))); };
  const approve = (uid, v) => run(() => update(ref(db, P(org, 'members', uid)), { approved: v }));
  const removeDriver = async (uid, name) => (await ask({ title: `Retirer ${name} de votre équipe ?`, text: 'Il ne verra plus vos courses.', ok: 'Retirer' })) &&
    run(() => update(ref(db), { [P(org, 'members', uid)]: null, [P(org, 'presence', uid)]: null, [`userOrg/${uid}`]: null }));
  const msg = `Rejoignez les chauffeurs de ${orgName} sur dispatcher. :\n${inviteLink(org)}\nCréez votre compte, je le valide ensuite.`;

  return (
    <div className="pad">
      <div className="head"><h3>Chauffeurs</h3><span className="pill">{list.filter(([, m]) => m.approved).length} validé(s)</span></div>
      <div className="box" style={{ marginBottom: 14 }}>
        <b>Inviter des chauffeurs</b>
        <span className="mut small">Envoyez ce lien dans votre groupe. Chaque inscription arrive ici, à valider.</span>
        <div className="share-btns">
          <a className="btn sm wa" href={whatsappShare(msg)} target="_blank" rel="noreferrer">WhatsApp</a>
          <button className="btn sm" onClick={async () => { if (await copyText(msg)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}>{copied ? 'Copié' : 'Copier le lien'}</button>
        </div>
      </div>
      {err && <div className="alert error" style={{ marginBottom: 10 }}>{err}</div>}
      {!list.length && <p className="mut">Aucun chauffeur pour l'instant.</p>}
      {list.map(([uid, m]) => {
        const s = driverState(uid, presence, busy, now);
        return (
          <div key={uid} className={`drow ${m.approved ? '' : 'pending'}`} style={{ flexWrap: 'wrap' }}>
            <span className={`av ${s.on && m.approved ? 'on' : ''}`}>{initials(m.name)}</span>
            <div className="grow">
              <b>{m.name}</b>
              <small>{[m.car, m.plate, m.phone].filter(Boolean).join(' · ')}</small>
              {m.approved
                ? <small><span className="badge" style={{ '--c': s.c }}>{s.label}</span> · {done(uid)} course(s){presence?.[uid]?.updatedAt ? ` · vu à ${fmtTime(presence[uid].updatedAt)}` : ''}</small>
                : <small><b style={{ color: '#b45309' }}>Nouvelle inscription à valider</b></small>}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {m.phone && <a className="btn sm" href={`tel:${m.phone}`}>Appeler</a>}
              {m.approved
                ? <button className="btn sm" onClick={() => approve(uid, false)}>Bloquer</button>
                : <button className="btn sm dark" onClick={() => approve(uid, true)}>Valider</button>}
              <button className="btn sm danger" onClick={() => removeDriver(uid, m.name)}>Retirer</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function History({ rides, members, onOpen }) {
  const [f, setF] = useState('all');
  const [q, setQ] = useState('');
  const list = Object.entries(rides || {})
    .filter(([, r]) => r.status === 'dropped' || r.status === 'cancelled')
    .filter(([, r]) => f === 'all' || (f === 'alert' ? stepAnomalies(r).length : r.status === f))
    .filter(([, r]) => !q || `${r.pickup.short} ${r.dropoff.short} ${r.assignedName || ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  return (
    <div className="pad">
      <div className="head"><h3>Historique</h3><span className="pill">{list.length}</span></div>
      <div className="chips">
        {[['all', 'Toutes'], ['dropped', 'Terminées'], ['cancelled', 'Annulées'], ['alert', 'Alertes GPS']].map(([k, l]) => (
          <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>
        ))}
      </div>
      <input placeholder="Rechercher une adresse, un chauffeur…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map(([id, r]) => (
          <button key={id} className="rcard" onClick={() => onOpen(id)}>
            <div className="top"><span className="badge" style={{ '--c': STATUS[r.status].color }}>{STATUS[r.status].short}</span>{stepAnomalies(r).length > 0 && <span className="tag red">Alerte GPS</span>}<span className="price">{fmtEur(r.price)}</span></div>
            <Route ride={r} />
            <div className="meta"><span>{fmtDate(r.createdAt)}</span>{r.assignedName && <span>{r.assignedName}</span>}{r.assignedTo && !members?.[r.assignedTo] && <span>(retiré)</span>}</div>
          </button>
        ))}
        {!list.length && <p className="mut">Aucune course.</p>}
      </div>
    </div>
  );
}

export function Stats({ rides }) {
  const [period, setPeriod] = useState('7');
  const since = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
  const all = Object.values(rides || {}).filter((r) => (r.createdAt || 0) >= since);
  const done = all.filter((r) => r.status === 'dropped');
  const cancelled = all.filter((r) => r.status === 'cancelled');
  const ca = done.reduce((s, r) => s + (Number(r.price) || 0), 0);
  const delays = done.filter((r) => r.timeline?.arrived && r.assignedAt).map((r) => (r.timeline.arrived - r.assignedAt) / 60000);
  const avg = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null;
  const alerts = all.filter((r) => stepAnomalies(r).length).length;
  const by = {};
  done.forEach((r) => { if (r.assignedName) by[r.assignedName] = (by[r.assignedName] || 0) + 1; });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = top[0]?.[1] || 1;
  return (
    <div className="pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="head" style={{ marginBottom: 0 }}><h3>Statistiques</h3></div>
      <div className="chips" style={{ marginBottom: 0 }}>
        {[['1', "Aujourd'hui"], ['7', '7 jours'], ['30', '30 jours'], ['all', 'Tout']].map(([k, l]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{l}</button>)}
      </div>
      <div className="kpis">
        <div className="kpi"><small>Courses terminées</small><b>{done.length}</b></div>
        <div className="kpi"><small>Chiffre d'affaires</small><b>{fmtEur(ca)}</b></div>
        <div className="kpi"><small>Délai moyen d'arrivée</small><b>{avg == null ? '—' : `${Math.round(avg)} min`}</b></div>
        <div className="kpi"><small>Annulées · alertes GPS</small><b>{cancelled.length} · <span style={{ color: alerts ? 'var(--red)' : 'inherit' }}>{alerts}</span></b></div>
      </div>
      <div>
        <b>Courses par chauffeur</b>
        <div className="bars" style={{ marginTop: 10 }}>
          {top.map(([n, c]) => <div key={n}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n}</span><span className="b"><i style={{ width: `${(c / max) * 100}%` }} /></span><b>{c}</b></div>)}
          {!top.length && <span className="mut small">Pas encore de course terminée sur la période.</span>}
        </div>
      </div>
    </div>
  );
}

export function Settings({ org, settings, orgName, isSuper }) {
  const [f, setF] = useState({ whatsappGroup: settings?.whatsappGroup || '', telegramGroup: settings?.telegramGroup || '', autoDelaySec: settings?.autoDelaySec || 60, defaultMode: settings?.defaultMode || 'manual' });
  const [name, setName] = useState(orgName || '');
  const [msg, setMsg] = useState(null);
  async function save(e) {
    e.preventDefault(); setMsg(null);
    try {
      const d = Math.min(600, Math.max(10, Number(f.autoDelaySec) || 60));
      await set(ref(db, P(org, 'settings')), {
        ...(f.whatsappGroup.trim() ? { whatsappGroup: f.whatsappGroup.trim() } : {}),
        ...(f.telegramGroup.trim() ? { telegramGroup: f.telegramGroup.trim() } : {}),
        autoDelaySec: d, defaultMode: f.defaultMode
      });
      if (name.trim() !== orgName) await set(ref(db, `orgs/${org}/name`), name.trim());
      setMsg({ ok: true, t: 'Réglages enregistrés.' });
    } catch (e2) { setMsg({ ok: false, t: errMsg(e2) }); }
  }
  return (
    <form className="pad form" onSubmit={save}>
      <div className="head" style={{ marginBottom: 0 }}><h3>Réglages</h3></div>
      <label className="field"><span>Nom de votre société (vu par vos chauffeurs)</span><input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} /></label>
      <label className="field"><span>Lien du groupe WhatsApp</span><input value={f.whatsappGroup} onChange={(e) => setF({ ...f, whatsappGroup: e.target.value })} placeholder="https://chat.whatsapp.com/…" /></label>
      <label className="field"><span>Lien du groupe Telegram</span><input value={f.telegramGroup} onChange={(e) => setF({ ...f, telegramGroup: e.target.value })} placeholder="https://t.me/…" /></label>
      <div className="field">
        <span>Attribution par défaut</span>
        <div className="seg">
          <button type="button" className={f.defaultMode === 'manual' ? 'on' : ''} onClick={() => setF({ ...f, defaultMode: 'manual' })}>Je choisis</button>
          <button type="button" className={f.defaultMode === 'auto' ? 'on' : ''} onClick={() => setF({ ...f, defaultMode: 'auto' })}>Automatique</button>
        </div>
      </div>
      <label className="field"><span>Délai avant attribution automatique (secondes)</span><input type="number" min={10} max={600} value={f.autoDelaySec} onChange={(e) => setF({ ...f, autoDelaySec: e.target.value })} /></label>
      {msg && <div className={`alert ${msg.ok ? 'ok' : 'error'}`}>{msg.t}</div>}
      <button className="btn dark">Enregistrer</button>
      {isSuper && <a className="btn" href="#/super">Espace propriétaire (licences)</a>}
    </form>
  );
}
