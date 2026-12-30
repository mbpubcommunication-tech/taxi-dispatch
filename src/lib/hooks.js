import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ref, onValue, query, orderByChild, limitToLast } from 'firebase/database';
import { auth, db } from '../firebase';

/** Écoute en temps réel un chemin de la base (null = rien à écouter). */
export function useDbValue(path) {
  const [state, setState] = useState({ value: undefined, path });
  useEffect(() => {
    if (!path) { setState({ value: null, path }); return; }
    setState({ value: undefined, path });
    return onValue(ref(db, path), (s) => setState({ value: s.val(), path }), () => setState({ value: null, path }));
  }, [path]);
  return state.path === path ? state.value : undefined;
}

/** Les N dernières entrées d'une liste triée par date de création. */
export function useLatest(path, n = 400) {
  const [v, setV] = useState(undefined);
  useEffect(() => {
    if (!path) return;
    return onValue(query(ref(db, path), orderByChild('createdAt'), limitToLast(n)), (s) => setV(s.val() || {}), () => setV({}));
  }, [path, n]);
  return v;
}

/** Compte connecté, son espace et son rôle. */
export function useSession() {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u || null)), []);
  const uid = user?.uid;
  const superUid = useDbValue('config/superUid');
  const orgId = useDbValue(uid ? `userOrg/${uid}` : null);
  const orgName = useDbValue(orgId ? `orgs/${orgId}/name` : null);
  const orgActive = useDbValue(orgId ? `orgs/${orgId}/active` : null);
  const ownOrg = useDbValue(orgId ? `orgs/${orgId}` : null); // lisible seulement par le propriétaire
  const member = useDbValue(orgId && ownOrg === null ? `orgData/${orgId}/members/${uid}` : null);

  let role = 'loading';
  if (user === null) role = superUid === undefined ? 'loading' : 'anon';
  else if (user) {
    if (orgId === undefined) role = 'loading';
    else if (!orgId) role = 'noorg';
    else if (orgActive === undefined || ownOrg === undefined) role = 'loading';
    else if (orgActive === false) role = 'suspended';
    else if (ownOrg && ownOrg.ownerUid === uid) role = 'admin';
    else if (member === undefined) role = 'loading';
    else if (!member) role = 'noprofile';
    else role = member.approved ? 'driver' : 'pending';
  }
  return { user, role, superUid, orgId, orgName, org: ownOrg, member, isSuper: !!uid && superUid === uid };
}

export function useHashRoute() {
  const get = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => setRoute(get());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export const go = (path) => { window.location.hash = path; };

export function useNow(ms = 15000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
export const P = (org, ...parts) => ['orgData', org, ...parts].join('/');
