// Tests des règles de sécurité multi-clients : node test/rules.test.mjs
import { readFileSync } from 'node:fs';
import { applyWrite, canRead } from './fake/rules-engine.js';

const rules = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url)));
const TS = { '.sv': 'timestamp' };
const SUP = { uid: 'cherif' }, A = { uid: 'adminA' }, B = { uid: 'adminB' }, D1 = { uid: 'd1' }, D2 = { uid: 'd2' }, DB = { uid: 'dB' }, X = null;
let db = {}, pass = 0, fail = 0;
const w = (auth, u) => { db = applyWrite(rules, db, u, auth); };
function ok(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('  ✗', name, '→', e.message); } }
function denied(name, fn) { const b = db; try { fn(); fail++; console.log('  ✗ (aurait dû être refusé)', name); } catch (e) { if (String(e.message).includes('PERMISSION')) pass++; else { fail++; console.log('  ✗', name, e.message); } } db = b; }
const read = (name, auth, path, exp) => { if (canRead(rules, db, path, auth) === exp) pass++; else { fail++; console.log('  ✗ lecture', name, 'attendu', exp); } };
const place = (s) => ({ label: s, short: s, lat: 48.7, lng: 2.2 });
const ride = { pickup: place('Palaiseau'), dropoff: place('Orly'), price: 35, status: 'open', mode: 'manual', createdAt: TS, notes: '' };
const member = (name) => ({ name, phone: '0612345678', email: `${name}@x.fr`, car: 'Clio', plate: 'AA-1', approved: false, createdAt: TS });
const org = (name, owner, lic) => ({ name, ownerUid: owner, license: lic, active: true, createdAt: TS });
const createOrg = (auth, id, name, lic) => w(auth, { [`orgs/${id}`]: org(name, auth.uid, lic), [`licenses/${lic}/usedBy`]: auth.uid, [`licenses/${lic}/orgId`]: id, [`userOrg/${auth.uid}`]: id });
const R = (o, ...p) => ['orgData', o, ...p].join('/');

// Super-admin et licences
ok('Cherif devient super-admin', () => w(SUP, { 'config/superUid': 'cherif' }));
denied('personne ne peut prendre sa place', () => w(A, { 'config/superUid': 'adminA' }));
ok('le super-admin crée 2 codes de licence', () => w(SUP, { 'licenses/LIC-A': { createdAt: TS, note: 'Taxi Dupont' }, 'licenses/LIC-B': { createdAt: TS } }));
denied('un inconnu ne crée pas de licence', () => w(A, { 'licenses/FREE': { createdAt: TS } }));
read('la liste des licences est réservée au super-admin', A, 'licenses', false);
read('le super-admin voit les licences', SUP, 'licenses', true);

// Création des espaces clients
denied('pas d’espace sans code valable', () => createOrg(A, 'orgA', 'Taxi Dupont', 'FAUX'));
ok('l’admin A crée son espace avec LIC-A', () => createOrg(A, 'orgA', 'Taxi Dupont', 'LIC-A'));
denied('LIC-A ne peut pas servir deux fois', () => createOrg(B, 'orgB', 'VTC Express', 'LIC-A'));
ok('l’admin B crée son espace avec LIC-B', () => createOrg(B, 'orgB', 'VTC Express', 'LIC-B'));
denied('un admin ne peut pas se donner l’espace d’un autre', () => w(B, { 'orgs/orgA/ownerUid': 'adminB' }));
denied('un admin ne peut pas réactiver/suspendre lui-même', () => w(A, { 'orgs/orgA/active': false }));
read('le nom d’un espace est public (page d’invitation)', X, 'orgs/orgA/name', true);
read('A ne lit pas la fiche de B', A, 'orgs/orgB', false);

// Chauffeurs qui rejoignent un espace
ok('d1 rejoint l’espace A', () => w(D1, { 'userOrg/d1': 'orgA', [R('orgA', 'members/d1')]: member('Karim') }));
ok('d2 rejoint l’espace A', () => w(D2, { 'userOrg/d2': 'orgA', [R('orgA', 'members/d2')]: member('Sofiane') }));
ok('dB rejoint l’espace B', () => w(DB, { 'userOrg/dB': 'orgB', [R('orgB', 'members/dB')]: member('Paul') }));
denied('un chauffeur ne change pas d’espace tout seul', () => w(D1, { 'userOrg/d1': 'orgB' }));
denied('d1 ne peut pas s’inscrire chez B sans y appartenir', () => w(D1, { [R('orgB', 'members/d1')]: member('Karim') }));
denied('d1 ne se valide pas lui-même', () => w(D1, { [R('orgA', 'members/d1/approved')]: true }));
denied('l’admin B ne valide pas un chauffeur de A', () => w(B, { [R('orgA', 'members/d1/approved')]: true }));
ok('l’admin A valide d1 et d2', () => w(A, { [R('orgA', 'members/d1/approved')]: true, [R('orgA', 'members/d2/approved')]: true }));
ok('l’admin B valide dB', () => w(B, { [R('orgB', 'members/dB/approved')]: true }));
read('A voit ses chauffeurs', A, R('orgA', 'members'), true);
read('B ne voit PAS les chauffeurs de A', B, R('orgA', 'members'), false);
read('le super-admin ne voit pas les données des clients', SUP, R('orgA', 'members'), false);

// Positions
ok('d1 publie sa position', () => w(D1, { [R('orgA', 'presence/d1')]: { online: true, lat: 48.71, lng: 2.24, updatedAt: TS } }));
denied('dB ne publie pas chez A', () => w(DB, { [R('orgA', 'presence/dB')]: { online: true, lat: 48.7, lng: 2.2, updatedAt: TS } }));
read('A voit les positions de son espace', A, R('orgA', 'presence'), true);
read('B ne voit pas les positions de A', B, R('orgA', 'presence'), false);
read('d2 ne voit pas la position de d1', D2, R('orgA', 'presence/d1'), false);

// Courses
ok('A crée une course', () => w(A, { [R('orgA', 'rides/r1')]: ride, [R('orgA', 'rideClients/r1')]: { name: 'Mme Martin', phone: '0601020304' } }));
denied('B ne crée pas de course chez A', () => w(B, { [R('orgA', 'rides/r2')]: ride }));
denied('un chauffeur ne crée pas de course', () => w(D1, { [R('orgA', 'rides/r3')]: ride }));
read('d1 (validé chez A) lit les courses de A', D1, R('orgA', 'rides'), true);
read('dB ne lit pas les courses de A', DB, R('orgA', 'rides'), false);
read('B ne lit pas les courses de A', B, R('orgA', 'rides'), false);
ok('d1 accepte r1', () => w(D1, { [R('orgA', 'candidates/r1/d1')]: { at: TS, lat: 48.71, lng: 2.24, etaMin: 4, km: 2 } }));
denied('dB n’accepte pas une course de A', () => w(DB, { [R('orgA', 'candidates/r1/dB')]: { at: TS, lat: 48.7, lng: 2.2 } }));
denied('d1 ne s’attribue pas la course', () => w(D1, { [R('orgA', 'rides/r1/assignedTo')]: 'd1', [R('orgA', 'rides/r1/status')]: 'assigned' }));
denied('A n’attribue pas à un chauffeur de B', () => w(A, { [R('orgA', 'rides/r1/assignedTo')]: 'dB', [R('orgA', 'rides/r1/status')]: 'assigned' }));
ok('A attribue r1 à d1', () => w(A, { [R('orgA', 'rides/r1/assignedTo')]: 'd1', [R('orgA', 'rides/r1/status')]: 'assigned', [R('orgA', 'rides/r1/assignedAt')]: TS }));
denied('réattribution directe refusée', () => w(A, { [R('orgA', 'rides/r1/assignedTo')]: 'd2' }));
read('d1 voit le client', D1, R('orgA', 'rideClients/r1'), true);
read('d2 ne voit pas le client', D2, R('orgA', 'rideClients/r1'), false);

// Étapes + preuve GPS
denied('d1 ne saute pas d’étape', () => w(D1, { [R('orgA', 'rides/r1/status')]: 'dropped' }));
ok('d1 : en route', () => w(D1, { [R('orgA', 'rides/r1/status')]: 'enroute', [R('orgA', 'rides/r1/timeline/enroute')]: TS, [R('orgA', 'rides/r1/stepPos/enroute')]: { lat: 48.72, lng: 2.25 } }));
ok('d1 ajoute un point de trajet', () => w(D1, { [R('orgA', 'rideTrack/r1/p1')]: { lat: 48.71, lng: 2.24, t: TS } }));
denied('d2 n’ajoute pas de trajet', () => w(D2, { [R('orgA', 'rideTrack/r1/p2')]: { lat: 48.7, lng: 2.2, t: TS } }));
ok('d1 : arrivé (preuve)', () => w(D1, { [R('orgA', 'rides/r1/status')]: 'arrived', [R('orgA', 'rides/r1/timeline/arrived')]: TS, [R('orgA', 'rides/r1/stepPos/arrived')]: { lat: 48.71, lng: 2.24, dist: 30 } }));
denied('d1 ne réécrit pas sa preuve', () => w(D1, { [R('orgA', 'rides/r1/stepPos/arrived/dist')]: 0 }));
ok('d1 : à bord', () => w(D1, { [R('orgA', 'rides/r1/status')]: 'onboard', [R('orgA', 'rides/r1/timeline/onboard')]: TS }));
ok('d1 : déposé', () => w(D1, { [R('orgA', 'rides/r1/status')]: 'dropped', [R('orgA', 'rides/r1/timeline/dropped')]: TS }));
read('le trajet est réservé à l’admin', D1, R('orgA', 'rideTrack/r1'), false);

// Réglages, suppression, suspension
ok('A enregistre ses réglages', () => w(A, { [R('orgA', 'settings')]: { whatsappGroup: 'https://chat.whatsapp.com/x', telegramGroup: '', autoDelaySec: 60, defaultMode: 'manual' } }));
denied('B ne touche pas aux réglages de A', () => w(B, { [R('orgA', 'settings/autoDelaySec')]: 10 }));
ok('A retire d2 de son espace', () => w(A, { 'userOrg/d2': null, [R('orgA', 'members/d2')]: null }));
denied('B ne retire pas d1 de l’espace A', () => w(B, { 'userOrg/d1': null }));
ok('le super-admin suspend l’espace B (impayé)', () => w(SUP, { 'orgs/orgB/active': false }));
denied('espace suspendu : B ne crée plus de course', () => w(B, { [R('orgB', 'rides/r9')]: ride }));
read('espace suspendu : dB ne lit plus les courses', DB, R('orgB', 'rides'), false);
ok('le super-admin réactive B', () => w(SUP, { 'orgs/orgB/active': true }));
ok('B recrée une course après réactivation', () => w(B, { [R('orgB', 'rides/r9')]: ride }));

console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
