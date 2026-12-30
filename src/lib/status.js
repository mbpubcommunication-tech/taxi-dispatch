export const STATUS = {
  open: { label: 'En attente de chauffeur', short: 'En attente', color: '#8a9097' },
  assigned: { label: 'Attribuée', short: 'Attribuée', color: '#111316' },
  enroute: { label: 'En route vers le client', short: 'En route', color: '#ff8a00' },
  arrived: { label: 'Chauffeur arrivé', short: 'Arrivé', color: '#2563eb' },
  onboard: { label: 'Client à bord', short: 'À bord', color: '#ff3d1f' },
  dropped: { label: 'Client déposé', short: 'Terminée', color: '#14833f' },
  cancelled: { label: 'Annulée', short: 'Annulée', color: '#b42318' }
};
export const ACTIVE = ['assigned', 'enroute', 'arrived', 'onboard'];
export const NEXT = {
  assigned: { to: 'enroute', label: 'Je pars chercher le client' },
  enroute: { to: 'arrived', label: 'Je suis arrivé' },
  arrived: { to: 'onboard', label: 'Client à bord' },
  onboard: { to: 'dropped', label: 'Client déposé' }
};
export const TIMELINE = ['createdAt', 'assignedAt', 'enroute', 'arrived', 'onboard', 'dropped'];
export const TIMELINE_LABEL = { createdAt: 'Course créée', assignedAt: 'Attribuée', enroute: 'En route', arrived: 'Arrivé au départ', onboard: 'Client à bord', dropped: 'Client déposé' };
// Contrôle GPS : où le chauffeur doit être quand il appuie sur chaque étape
export const STEP_TARGET = { arrived: 'pickup', onboard: 'pickup', dropped: 'dropoff' };
export const MAX_DIST_M = 500;
export const TARGET_LABEL = { pickup: 'du départ', dropoff: 'de la destination' };
export const stepAnomalies = (ride) => Object.keys(STEP_TARGET).filter((s) => (ride?.stepPos?.[s]?.dist ?? 0) > MAX_DIST_M);

export const fmtTime = (ts) => (ts ? new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtDate = (ts) => (ts ? new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtEur = (n) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
export const rideTime = (ts) => (ts ? new Date(ts).toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Dès que possible');
