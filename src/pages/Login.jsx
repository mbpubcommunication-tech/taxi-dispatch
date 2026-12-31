import { useEffect, useState } from 'react';
import { ask } from '../components/Confirm';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { ref, set, update, push, serverTimestamp } from 'firebase/database';
import { auth, db, DEMO } from '../firebase';
import { useDbValue, go } from '../lib/hooks';

const ERR = {
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'Mot de passe incorrect.',
  'auth/user-not-found': 'Aucun compte avec cet e-mail.',
  'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail : connectez-vous.',
  'auth/weak-password': 'Mot de passe trop court (6 caractères minimum).',
  'auth/invalid-email': 'Adresse e-mail invalide.',
  'auth/too-many-requests': 'Trop de tentatives, réessayez dans quelques minutes.',
  'auth/network-request-failed': 'Pas de connexion internet.'
};
export const errMsg = (e) => {
  if (ERR[e?.code]) return ERR[e.code];
  if (String(e?.message || e).includes('PERMISSION')) return 'Action refusée.';
  return e?.message || 'Erreur inconnue';
};
const ARR = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const GoBtn = ({ children, ...p }) => (
  <button className="btn go block" {...p}>{children}<span className="arr">{ARR}</span></button>
);

/** Lit l'identifiant d'espace dans un lien d'invitation collé (…#/rejoindre/<id>) ou un code seul */
export const parseInvite = (t = '') => { const m = t.trim().match(/rejoindre\/([A-Za-z0-9_-]+)/) || t.trim().match(/^([A-Za-z0-9_-]{6,})$/); return m ? m[1] : null; };
function InviteField({ value, onChange, name }) {
  return (
    <label className="field"><span>Lien d'invitation du dispatcheur</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Collez le lien reçu sur WhatsApp" />
      {value && name === null && <small style={{ color: '#b42318' }}>Lien non reconnu.</small>}
    </label>
  );
}

// Si le compte est créé mais le code refusé, l'écran suivant (NoOrg) reprend le formulaire et l'erreur
let carry = null;

/** Crée l'espace du dispatcheur avec un code de licence. */
export async function createOrg(uid, f) {
  const code = f.license.trim().toUpperCase();
  const id = push(ref(db, 'orgs')).key;
  await update(ref(db), {
    [`orgs/${id}`]: { name: f.company.trim(), ownerUid: uid, license: code, active: true, createdAt: serverTimestamp(), ownerName: f.name.trim(), ownerPhone: f.phone.trim() },
    [`licenses/${code}/usedBy`]: uid,
    [`licenses/${code}/orgId`]: id,
    [`userOrg/${uid}`]: id
  });
}
/** Inscrit un chauffeur dans un espace (non validé). */
export async function joinOrg(uid, orgId, f) {
  await update(ref(db), {
    [`userOrg/${uid}`]: orgId,
    [`orgData/${orgId}/members/${uid}`]: {
      name: f.name.trim(), phone: f.phone.trim(), email: (f.email || auth.currentUser?.email || '').trim(),
      car: (f.car || '').trim(), plate: (f.plate || '').trim().toUpperCase(), approved: false, createdAt: serverTimestamp()
    }
  });
}

function Hero({ sub }) {
  return (
    <div className="auth-hero">
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 500 }}><span>Plateforme de dispatch</span><span>Taxi &amp; VTC</span></div>
      <div>
        <h1>dispatcher<span className="dot">.</span></h1>
        <p style={{ marginTop: 18 }}>{sub || 'Chaque course au chauffeur vraiment le plus proche, vérifié par GPS.'}</p>
      </div>
      <div className="foot mut small">Une idée de <b style={{ color: 'var(--ink)' }}>digibaf@cherif</b></div>
    </div>
  );
}

export default function Login({ route, superUid }) {
  const linkOrgId = route.startsWith('/rejoindre/') ? route.split('/')[2] : null;
  const [invite, setInvite] = useState('');
  const joinOrgId = linkOrgId || parseInvite(invite);
  const wantSuper = route === '/super' && superUid === null;
  const joinName = useDbValue(joinOrgId ? `orgs/${joinOrgId}/name` : null);
  const initial = wantSuper ? 'super' : linkOrgId ? 'driver' : route === '/creer' ? 'admin' : 'login';
  const [mode, setMode] = useState(initial);
  const [f, setF] = useState({ email: '', password: '', name: '', phone: '', car: '', plate: '', company: '', license: '' });
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr(''); setInfo(''); setBusy(true);
    let created = null;
    try {
      if (mode === 'login') await signInWithEmailAndPassword(auth, f.email.trim(), f.password);
      else if (mode === 'reset') { await sendPasswordResetEmail(auth, f.email.trim()); setInfo('E-mail envoyé. Vérifiez aussi vos spams.'); }
      else {
        if (mode === 'driver' && (f.name.trim().length < 2 || f.phone.trim().length < 6)) throw new Error('Indiquez votre nom et votre téléphone.');
        if (mode === 'admin' && (f.company.trim().length < 2 || !f.license.trim())) throw new Error('Indiquez le nom de votre société et votre code de licence.');
        created = (await createUserWithEmailAndPassword(auth, f.email.trim(), f.password)).user;
        if (mode === 'super') await set(ref(db, 'config/superUid'), created.uid);
        if (mode === 'driver') await joinOrg(created.uid, joinOrgId, f);
        if (mode === 'admin') await createOrg(created.uid, f);
        if (mode === 'super') go('/super');
      }
    } catch (e2) {
      if (created && mode === 'admin') carry = { f, err: 'Code de licence invalide ou déjà utilisé. Vérifiez le code et réessayez.' };
      else setErr(errMsg(e2));
    }
    setBusy(false);
  }

  const titles = { login: 'Connexion', reset: 'Mot de passe oublié', driver: 'Inscription chauffeur', admin: 'Créer mon espace dispatcheur', super: 'Compte propriétaire' };
  return (
    <div className="auth">
      <Hero sub={joinOrgId && joinName ? `Vous rejoignez les chauffeurs de ${joinName}.` : undefined} />
      <div className="auth-side">
        <div className="auth-card">
          {joinOrgId && joinName && <div className="org-chip">● {joinName}</div>}
          {linkOrgId && joinName === null && <div className="alert error" style={{ marginBottom: 12 }}>Lien d'invitation invalide. Demandez un nouveau lien au dispatcheur.</div>}
          {DEMO && mode === 'login' && !linkOrgId && <DemoBox fill={(email) => setF({ ...f, email, password: 'demo123' })} />}
          <h2>{titles[mode]}</h2>
          {mode === 'driver' && <p className="mut small" style={{ margin: '0 0 12px' }}>Votre compte sera activé quand le dispatcheur l'aura validé.</p>}
          {mode === 'admin' && <p className="mut small" style={{ margin: '0 0 12px' }}>Votre espace est privé : vos chauffeurs et vos courses ne sont visibles que par vous.</p>}
          {mode === 'super' && <p className="mut small" style={{ margin: '0 0 12px' }}>Première installation : ce compte crée les codes de licence pour vos clients.</p>}
          <form className="form" onSubmit={submit}>
            {mode === 'driver' && !linkOrgId && <InviteField value={invite} onChange={setInvite} name={joinName} />}
            {mode === 'admin' && (
              <>
                <label className="field"><span>Nom de votre société / groupe</span><input value={f.company} onChange={up('company')} placeholder="Taxi Dupont" required /></label>
                <label className="field"><span>Code de licence</span><input value={f.license} onChange={up('license')} placeholder="DSP-XXXX-XXXX" style={{ textTransform: 'uppercase' }} required /></label>
              </>
            )}
            {(mode === 'driver' || mode === 'admin') && (
              <div className="row2">
                <label className="field"><span>Nom et prénom</span><input value={f.name} onChange={up('name')} required /></label>
                <label className="field"><span>Téléphone</span><input value={f.phone} onChange={up('phone')} type="tel" required /></label>
              </div>
            )}
            {mode === 'driver' && (
              <div className="row2">
                <label className="field"><span>Véhicule</span><input value={f.car} onChange={up('car')} placeholder="Toyota C-HR noire" /></label>
                <label className="field"><span>Plaque</span><input value={f.plate} onChange={up('plate')} placeholder="AB-123-CD" /></label>
              </div>
            )}
            <label className="field"><span>E-mail</span><input value={f.email} onChange={up('email')} type="email" autoComplete="email" required /></label>
            {mode !== 'reset' && (
              <label className="field"><span>Mot de passe</span><input value={f.password} onChange={up('password')} type="password" minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required /></label>
            )}
            {err && <div className="alert error">{err}</div>}
            {info && <div className="alert ok">{info}</div>}
            <GoBtn disabled={busy || (mode === 'driver' && !joinName)}>{busy ? '…' : mode === 'login' ? 'Se connecter' : mode === 'reset' ? 'Envoyer le lien' : 'Créer mon compte'}</GoBtn>
          </form>
          <div className="auth-links">
            {mode !== 'login' && <button type="button" onClick={() => setMode('login')}>J'ai déjà un compte</button>}
            {mode === 'login' && <button type="button" onClick={() => setMode('driver')}>Nouveau chauffeur : créer mon compte</button>}
            {mode === 'login' && !linkOrgId && <button type="button" onClick={() => setMode('admin')}>Je suis dispatcheur : créer mon espace</button>}
            {mode === 'login' && <button type="button" onClick={() => setMode('reset')}>Mot de passe oublié</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function DemoBox({ fill }) {
  return (
    <div className="box" style={{ marginBottom: 18, background: '#111316', color: '#fff' }}>
      <b>Version de démonstration</b>
      <span className="small" style={{ opacity: 0.8 }}>Les données restent dans ce navigateur. 5 chauffeurs fictifs roulent dans Paris et répondent aux courses.</span>
      <div className="share-btns">
        <button type="button" className="btn sm red" onClick={() => fill('admin@demo.fr')}>Dispatcheur</button>
        <button type="button" className="btn sm" onClick={() => fill('chauffeur@demo.fr')}>Chauffeur</button>
        <button type="button" className="btn sm ghost" style={{ color: '#fff' }} onClick={() => ask({ title: 'Remettre la démo à zéro ?', text: 'Toutes les courses de démonstration seront effacées.', ok: 'Réinitialiser' }).then((ok) => ok && window.resetDemo?.())}>Réinitialiser</button>
      </div>
      <span className="small" style={{ opacity: 0.7 }}>Astuce : ouvrez le dispatcheur et le chauffeur dans deux onglets. Code de licence d'essai : DEMO-ESSAI</span>
    </div>
  );
}

/** Compte connecté mais relié à aucun espace : rejoindre via un lien, ou créer son espace. */
export function NoOrg({ user, route }) {
  const linkOrgId = route.startsWith('/rejoindre/') ? route.split('/')[2] : null;
  const [invite, setInvite] = useState('');
  const joinOrgId = linkOrgId || parseInvite(invite);
  const joinName = useDbValue(joinOrgId ? `orgs/${joinOrgId}/name` : null);
  const [mode, setMode] = useState(linkOrgId ? 'driver' : carry || route === '/creer' ? 'admin' : 'choose');
  const [f, setF] = useState(carry?.f || { name: '', phone: '', car: '', plate: '', company: '', license: '' });
  const [err, setErr] = useState(carry?.err || '');
  useEffect(() => { carry = null; }, []);
  const [busy, setBusy] = useState(false);
  const up = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (mode === 'driver') await joinOrg(user.uid, joinOrgId, { ...f, email: user.email });
      else await createOrg(user.uid, f);
      go('/');
    } catch (e2) { setErr(mode === 'admin' ? 'Code de licence invalide ou déjà utilisé.' : errMsg(e2)); }
    setBusy(false);
  }
  return (
    <div className="auth">
      <Hero sub={joinName ? `Vous rejoignez les chauffeurs de ${joinName}.` : 'Votre compte n\'est relié à aucun espace pour l\'instant.'} />
      <div className="auth-side">
        <form className="auth-card form" onSubmit={submit}>
          {mode === 'choose' && (
            <>
              <h2>Bienvenue</h2>
              <button type="button" className="btn red block" onClick={() => setMode('driver')}>Je suis chauffeur : rejoindre mon dispatcheur</button>
              <button type="button" className="btn dark block" onClick={() => setMode('admin')}>Je suis dispatcheur : créer mon espace</button>
            </>
          )}
          {mode === 'driver' && (
            <>
              {joinName && <div className="org-chip">● {joinName}</div>}
              <h2>Mon profil chauffeur</h2>
              {!linkOrgId && <InviteField value={invite} onChange={setInvite} name={joinName} />}
              <div className="row2"><label className="field"><span>Nom et prénom</span><input value={f.name} onChange={up('name')} required /></label><label className="field"><span>Téléphone</span><input value={f.phone} onChange={up('phone')} type="tel" required /></label></div>
              <div className="row2"><label className="field"><span>Véhicule</span><input value={f.car} onChange={up('car')} /></label><label className="field"><span>Plaque</span><input value={f.plate} onChange={up('plate')} /></label></div>
              <GoBtn disabled={busy || !joinName}>Rejoindre</GoBtn>
            </>
          )}
          {mode === 'admin' && (
            <>
              <h2>Créer mon espace</h2>
              <label className="field"><span>Nom de votre société / groupe</span><input value={f.company} onChange={up('company')} required /></label>
              <label className="field"><span>Code de licence</span><input value={f.license} onChange={up('license')} style={{ textTransform: 'uppercase' }} required /></label>
              <div className="row2"><label className="field"><span>Nom et prénom</span><input value={f.name} onChange={up('name')} required /></label><label className="field"><span>Téléphone</span><input value={f.phone} onChange={up('phone')} type="tel" required /></label></div>
              <GoBtn disabled={busy}>Créer mon espace</GoBtn>
            </>
          )}
          {err && <div className="alert error">{err}</div>}
          <button type="button" className="btn ghost block" onClick={() => signOut(auth)}>Se déconnecter</button>
        </form>
      </div>
    </div>
  );
}
