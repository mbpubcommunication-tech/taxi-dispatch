// Données de démonstration : un espace « Taxi Démo » et 5 chauffeurs fictifs autour de Paris
export const DEMO_ORG = 'demo-org';
export const DEMO_ADMIN = { uid: 'demo-admin', email: 'admin@demo.fr', password: 'demo123' };
export const DEMO_DRIVER = { uid: 'demo-driver', email: 'chauffeur@demo.fr', password: 'demo123' };
export const SIM = [
  ['sim1', 'Karim Benali', 'Toyota C-HR', 'FG-482-KL', 48.8606, 2.3376],
  ['sim2', 'Sofiane Haddad', 'Mercedes Classe E', 'GT-119-MB', 48.8738, 2.2950],
  ['sim3', 'Yanis Morel', 'Tesla Model 3', 'HK-730-TS', 48.8417, 2.3197],
  ['sim4', 'Moussa Diallo', 'Skoda Superb', 'EZ-905-SK', 48.8826, 2.3700],
  ['sim5', 'Thomas Petit', 'Toyota Corolla', 'FD-224-TC', 48.8330, 2.3700]
];
export function seed() {
  const t0 = Date.now() - 86400000 * 3;
  const members = {}, presence = {}, userOrg = { [DEMO_ADMIN.uid]: DEMO_ORG };
  SIM.forEach(([uid, name, car, plate, lat, lng], i) => {
    members[uid] = { name, phone: `06 12 34 56 ${String(10 + i * 7)}`, email: `${uid}@demo.fr`, car, plate, approved: true, createdAt: t0 };
    presence[uid] = { online: i !== 4, lat, lng, accuracy: 8, updatedAt: Date.now() };
    userOrg[uid] = DEMO_ORG;
  });
  members[DEMO_DRIVER.uid] = { name: 'Chauffeur Démo', phone: '06 00 00 00 00', email: DEMO_DRIVER.email, car: 'Votre voiture', plate: 'AA-000-AA', approved: true, createdAt: t0 };
  presence[DEMO_DRIVER.uid] = { online: false, updatedAt: Date.now() };
  userOrg[DEMO_DRIVER.uid] = DEMO_ORG;
  // Un peu d'historique pour les statistiques
  const rides = {}, P = (s, lat, lng) => ({ label: s, short: s, lat, lng });
  const past = [
    ['Gare de Lyon', 48.8443, 2.3744, 'Aéroport d\'Orly', 48.7262, 2.3652, 48, 'sim1'],
    ['Opéra', 48.8719, 2.3316, 'La Défense', 48.8918, 2.2380, 32, 'sim2'],
    ['Montparnasse', 48.8414, 2.3209, 'Aéroport CDG T2', 49.0034, 2.5710, 65, 'sim1'],
    ['Bastille', 48.8532, 2.3691, 'Gare du Nord', 48.8809, 2.3553, 19, 'sim3'],
    ['Neuilly-sur-Seine', 48.8846, 2.2697, 'Orly', 48.7262, 2.3652, 55, 'sim4'],
    ['République', 48.8674, 2.3636, 'Saint-Germain-des-Prés', 48.8540, 2.3339, 17, 'sim2']
  ];
  past.forEach(([a, la, lo, b, lb, lob, price, d], i) => {
    const c = t0 + i * 36e5 * 9;
    rides[`demo-past-${i}`] = {
      pickup: P(a, la, lo), dropoff: P(b, lb, lob), price, passengers: 1, status: 'dropped', mode: 'manual', createdAt: c,
      assignedTo: d, assignedName: members[d].name, assignedAt: c + 60000,
      timeline: { enroute: c + 90000, arrived: c + 9 * 60000, onboard: c + 11 * 60000, dropped: c + 45 * 60000 },
      stepPos: { arrived: { lat: la, lng: lo, acc: 9, dist: 40 + i * 12 }, onboard: { lat: la, lng: lo, acc: 9, dist: 35 }, dropped: { lat: lb, lng: lob, acc: 9, dist: i === 4 ? 2300 : 60 } }
    };
  });
  return {
    config: { superUid: 'demo-owner' },
    licenses: { 'DEMO-2026': { createdAt: t0, note: 'Démo', usedBy: DEMO_ADMIN.uid, orgId: DEMO_ORG }, 'DEMO-ESSAI': { createdAt: t0, note: 'Essai' } },
    orgs: { [DEMO_ORG]: { name: 'Taxi Démo', ownerUid: DEMO_ADMIN.uid, license: 'DEMO-2026', active: true, createdAt: t0, ownerName: 'Dispatcheur Démo', ownerPhone: '0783562823' } },
    userOrg,
    orgData: { [DEMO_ORG]: { settings: { autoDelaySec: 30, defaultMode: 'manual' }, members, presence, rides } }
  };
}
