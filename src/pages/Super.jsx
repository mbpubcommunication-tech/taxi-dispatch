import { useState } from 'react';
import { ask } from '../components/Confirm';
import { ref, set, update, remove, serverTimestamp } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { useDbValue, go } from '../lib/hooks';
import { fmtDate } from '../lib/status';
import { copyText, appUrl, whatsappShare } from '../lib/share';
import { errMsg } from './Login';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => {
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = [...b].map((x) => ALPHA[x % ALPHA.length]).join('');
  return `DSP-${s.slice(0, 4)}-${s.slice(4)}`;
};

/** Espace du propriétaire de la plateforme : codes de licence et clients. */
export default function Super({ user, superUid }) {
  const licenses = useDbValue(superUid === user.uid ? 'licenses' : null);
  const orgs = useDbValue(superUid === user.uid ? 'orgs' : null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');

  if (superUid === null) {
    return (
      <div className="super">
        <div className="panel form">
          <h2>Compte propriétaire</h2>
          <p className="mut">Faire de ce compte ({user.email}) le propriétaire de la plateforme. Il crée les codes de licence pour vos clients. Ce choix est définitif.</p>
          {err && <div className="alert error">{err}</div>}
          <button className="btn dark" onClick={() => set(ref(db, 'config/superUid'), user.uid).catch((e) => setErr(errMsg(e)))}>Devenir propriétaire</button>
        </div>
      </div>
    );
  }
  if (superUid !== user.uid) {
    return <div className="super"><div className="panel"><h2>Accès réservé</h2><p className="mut">Cette page est réservée au propriétaire de la plateforme.</p><button className="btn" onClick={() => go('/')}>Retour</button></div></div>;
  }

  const lic = Object.entries(licenses || {}).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  const orgList = Object.entries(orgs || {}).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  const msg = (code) => `Bonjour ! Voici votre accès à dispatcher. :\n1) Ouvrez ${appUrl()}#/creer\n2) Créez votre compte avec le code de licence : ${code}\nVotre espace est privé : vos chauffeurs et vos courses ne sont visibles que par vous.`;
  const copy = async (code) => { if (await copyText(msg(code))) { setCopied(code); setTimeout(() => setCopied(''), 2000); } };

  return (
    <div style={{ minHeight: '100%' }}>
      <header className="topbar">
        <span className="wm">dispatcher<span className="dot">.</span></span>
        <span className="org grow">Propriétaire · {user.email}</span>
        <button className="btn sm" onClick={() => go('/')}>Mon espace</button>
        <button className="btn sm ghost" onClick={() => signOut(auth)}>Quitter</button>
      </header>
      <div className="super">
        <div className="panel">
          <div className="head"><h3>Codes de licence</h3><span className="pill">{lic.filter(([, l]) => !l.usedBy).length} disponible(s)</span></div>
          <form className="row2" onSubmit={async (e) => {
            e.preventDefault(); setErr('');
            try { await set(ref(db, `licenses/${newCode()}`), { createdAt: serverTimestamp(), note: note.trim() }); setNote(''); } catch (e2) { setErr(errMsg(e2)); }
          }}>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Pour qui ? (ex. Taxi Dupont)" maxLength={120} />
            <button className="btn dark">Créer un code</button>
          </form>
          {err && <div className="alert error" style={{ marginTop: 10 }}>{err}</div>}
          <table className="tbl" style={{ marginTop: 14 }}>
            <thead><tr><th>Code</th><th>Pour</th><th className="hide-m">Créé</th><th>État</th><th></th></tr></thead>
            <tbody>
              {lic.map(([code, l]) => (
                <tr key={code}>
                  <td className="code">{code}</td>
                  <td>{l.note || '—'}</td>
                  <td className="hide-m mut">{fmtDate(l.createdAt)}</td>
                  <td>{l.usedBy ? <span className="tag dark">Utilisé · {orgs?.[l.orgId]?.name || 'espace'}</span> : <span className="tag red">Libre</span>}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {!l.usedBy && <button className="btn sm" onClick={() => copy(code)}>{copied === code ? 'Copié' : 'Copier le message'}</button>}{' '}
                    {!l.usedBy && <a className="btn sm wa" href={whatsappShare(msg(code))} target="_blank" rel="noreferrer">WhatsApp</a>}{' '}
                    {!l.usedBy && <button className="btn sm danger" onClick={() => ask({ title: `Supprimer le code ${code} ?`, ok: 'Supprimer' }).then((ok) => ok && remove(ref(db, `licenses/${code}`)))}>Supprimer</button>}
                  </td>
                </tr>
              ))}
              {!lic.length && <tr><td colSpan={5} className="mut">Aucun code. Créez-en un pour chaque client.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <div className="head"><h3>Clients</h3><span className="pill">{orgList.length} espace(s)</span></div>
          <table className="tbl">
            <thead><tr><th>Société</th><th className="hide-m">Responsable</th><th className="hide-m">Depuis</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {orgList.map(([id, o]) => (
                <tr key={id}>
                  <td><b>{o.name}</b><div className="mut small code">{o.license}</div></td>
                  <td className="hide-m">{o.ownerName || '—'}<div className="mut small">{o.ownerPhone}</div></td>
                  <td className="hide-m mut">{fmtDate(o.createdAt)}</td>
                  <td>{o.active ? <span className="badge" style={{ '--c': '#14833f' }}>Actif</span> : <span className="badge" style={{ '--c': '#b42318' }}>Suspendu</span>}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className={`btn sm ${o.active ? 'danger' : 'dark'}`} onClick={async () => (!o.active || (await ask({ title: `Suspendre ${o.name} ?`, text: "Son espace (dispatcheur et chauffeurs) sera bloqué jusqu'à réactivation.", ok: 'Suspendre' }))) && update(ref(db, `orgs/${id}`), { active: !o.active })}>
                      {o.active ? 'Suspendre' : 'Réactiver'}
                    </button>
                  </td>
                </tr>
              ))}
              {!orgList.length && <tr><td colSpan={5} className="mut">Aucun client pour l'instant.</td></tr>}
            </tbody>
          </table>
          <p className="mut small" style={{ marginTop: 12 }}>Vous ne voyez pas les courses ni les chauffeurs de vos clients : leurs données restent privées.</p>
        </div>
      </div>
    </div>
  );
}
