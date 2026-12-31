import { signOut } from 'firebase/auth';
import { auth, configured } from './firebase';
import { useSession, useHashRoute, go } from './lib/hooks';
import Login, { NoOrg } from './pages/Login';
import Super from './pages/Super';
import Admin from './pages/Admin';
import Driver from './pages/Driver';

function Screen({ title, children, user }) {
  return (
    <div className="auth">
      <div className="auth-hero"><div /><div><h1>dispatcher<span className="dot">.</span></h1></div><div /></div>
      <div className="auth-side">
        <div className="auth-card form">
          <h2>{title}</h2>
          {children}
          {user && <button className="btn ghost block" onClick={() => signOut(auth)}>Se déconnecter</button>}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const route = useHashRoute();
  const s = useSession();

  if (!configured) {
    return (
      <Screen title="Configuration requise">
        <p className="mut">Ajoutez la configuration Firebase dans <code>src/firebase-config.js</code> puis redéployez. Voir le guide d'installation.</p>
        <a className="btn dark block" href="demo/">Essayer la démo</a>
      </Screen>
    );
  }
  if (s.role === 'loading') return <div className="center-col" style={{ height: '100%', justifyContent: 'center' }}><span className="spinner" /></div>;
  if (s.role === 'anon') return <Login route={route} superUid={s.superUid} />;
  if (route === '/super' && (s.isSuper || s.superUid === null)) return <Super user={s.user} superUid={s.superUid} />;
  if (s.role === 'noorg') {
    if (s.isSuper && !route.startsWith('/rejoindre/') && route !== '/creer') return <Super user={s.user} superUid={s.superUid} />;
    return <NoOrg user={s.user} route={route} />;
  }
  if (s.role === 'suspended') {
    return (
      <Screen title="Espace suspendu" user={s.user}>
        <p className="mut">L'espace <b>{s.orgName}</b> est suspendu. Contactez le fournisseur de la plateforme pour le réactiver.</p>
      </Screen>
    );
  }
  if (s.role === 'noprofile') return <NoOrg user={s.user} route={`/rejoindre/${s.orgId}`} />;
  if (s.role === 'pending') {
    return (
      <Screen title="En attente de validation" user={s.user}>
        <div className="org-chip">● {s.orgName}</div>
        <p className="mut">Bonjour {s.member?.name}, votre compte a bien été créé. Le dispatcheur doit maintenant le valider. Cette page s'ouvrira automatiquement ensuite.</p>
        <div className="center-col" style={{ padding: 10 }}><span className="spinner" /></div>
      </Screen>
    );
  }
  if (s.role === 'admin') return <Admin s={s} route={route} />;
  if (s.role === 'driver') {
    if (s.member?.blocked) {
      return <Screen title="Compte bloqué" user={s.user}><p className="mut">Votre compte a été bloqué par le dispatcheur de {s.orgName}.</p></Screen>;
    }
    return <Driver s={s} route={route} />;
  }
  go('/');
  return null;
}
