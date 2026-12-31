// Test complet de bout en bout (navigateur réel, fausse base appliquant les vraies règles)
// VITE_FAKE=1 npx vite build --outDir dist-test && node test/e2e.mjs
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { startServer } from './server.mjs';

const SHOTS = new URL('./shots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const srv = await startServer(5174);
const BASE = srv.url;
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']
});
let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 10000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch {} await sleep(150); }
  throw new Error(`timeout: ${label}`);
}
const dump = () => srv.dump();

async function openUser(name, { mobile = false, geo } = {}) {
  const ctx = await browser.createBrowserContext();
  await ctx.overridePermissions(BASE, ['geolocation', 'notifications']);
  const page = await ctx.newPage();
  await page.setRequestInterception(true);
  page.on('request', (r) => (r.url().startsWith(BASE) ? r.continue() : r.respond({ status: 404, body: '' })));
  await page.setViewport(mobile ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1366, height: 820 });
  if (geo) await page.setGeolocation({ ...geo, accuracy: 12 });
  page.on('dialog', (d) => d.accept());
await page.evaluateOnNewDocument(() => { new MutationObserver(() => document.querySelector('.modal .modal-btns button:last-child')?.click()).observe(document, { childList: true, subtree: true }); });
  page.on('pageerror', (e) => console.log(`  [${name}] erreur page:`, e.message));
  page.name = name;
  return page;
}
const text = (page) => page.evaluate(() => document.body.innerText);
const hasText = (page, t, ms = 10000) => until(async () => (await text(page)).includes(t), ms, `${page.name}: « ${t} »`);
async function click(page, label, scope = 'button, a') {
  await page.bringToFront();
  const h = await until(() => page.evaluateHandle((label, scope) => [...document.querySelectorAll(scope)].find((b) => b.innerText.trim().startsWith(label) && !b.disabled && b.offsetParent) || null, label, scope).then((x) => (x.asElement() ? x : null)), 10000, `${page.name}: bouton « ${label} »`);
  await h.click();
}
async function fill(page, label, value) {
  const h = await until(() => page.evaluateHandle((label) => {
    const l = [...document.querySelectorAll('label.field')].find((x) => x.querySelector('span')?.innerText.trim() === label);
    return l?.querySelector('input, textarea') || null;
  }, label).then((x) => (x.asElement() ? x : null)), 10000, `${page.name}: champ « ${label} »`);
  await h.click({ clickCount: 3 });
  await h.type(String(value));
}
async function pickAddress(page, label, q) {
  await fill(page, label, q);
  const li = await until(() => page.$('.suggest li'), 8000, 'suggestion adresse');
  await sleep(100);
  await li.click();
  await until(() => page.evaluate(() => !document.querySelector('.suggest')), 3000, 'fermeture suggestions');
}

const MASSY = { latitude: 48.7257, longitude: 2.2611 };
const NEAR = { latitude: 48.7200, longitude: 2.2500 }; // ~1 km
const FAR = { latitude: 48.8584, longitude: 2.2945 }; // Paris
const ORLY = { latitude: 48.7262, longitude: 2.3652 };

try {
  console.log('1. Propriétaire de la plateforme et codes de licence');
  const sup = await openUser('super');
  await sup.goto(`${BASE}#/super`);
  await hasText(sup, 'Compte propriétaire');
  await fill(sup, 'E-mail', 'cherif@digibaf.fr');
  await fill(sup, 'Mot de passe', 'secret123');
  await click(sup, 'Créer mon compte');
  await hasText(sup, 'Codes de licence');
  ok('le premier compte devient propriétaire', dump().config?.superUid);
  for (const n of ['Taxi Dupont', 'VTC Express']) {
    const inp = await sup.$('input[placeholder^="Pour qui"]');
    await inp.click({ clickCount: 3 }); await inp.type(n);
    await click(sup, 'Créer un code');
    await until(() => Object.values(dump().licenses || {}).some((l) => l.note === n), 5000, 'licence');
  }
  const codes = Object.fromEntries(Object.entries(dump().licenses).map(([c, l]) => [l.note, c]));
  ok('2 codes de licence créés', Object.keys(codes).length === 2);
  await sup.screenshot({ path: `${SHOTS}01-super.png` });

  console.log('2. Deux dispatcheurs créent chacun leur espace');
  async function newAdmin(name, company, code, email) {
    const p = await openUser(name);
    await p.goto(`${BASE}#/creer`);
    await hasText(p, 'Créer mon espace dispatcheur');
    await fill(p, 'Nom de votre société / groupe', company);
    await fill(p, 'Code de licence', code);
    await fill(p, 'Nom et prénom', name);
    await fill(p, 'Téléphone', '0611223344');
    await fill(p, 'E-mail', email);
    await fill(p, 'Mot de passe', 'secret123');
    await click(p, 'Créer mon compte');
    await hasText(p, 'Nouvelle course');
    return p;
  }
  const A = await newAdmin('Admin A', 'Taxi Dupont', codes['Taxi Dupont'], 'a@dupont.fr');
  const B = await newAdmin('Admin B', 'VTC Express', codes['VTC Express'], 'b@express.fr');
  const orgs = dump().orgs;
  const orgA = Object.keys(orgs).find((k) => orgs[k].name === 'Taxi Dupont');
  const orgB = Object.keys(orgs).find((k) => orgs[k].name === 'VTC Express');
  ok('chaque espace est créé et la licence consommée', orgA && orgB && dump().licenses[codes['Taxi Dupont']].usedBy);

  const reuse = await openUser('Fraudeur');
  await reuse.goto(`${BASE}#/creer`);
  await fill(reuse, 'Nom de votre société / groupe', 'Pirate');
  await fill(reuse, 'Code de licence', codes['Taxi Dupont']);
  await fill(reuse, 'Nom et prénom', 'Pirate');
  await fill(reuse, 'Téléphone', '0600000000');
  await fill(reuse, 'E-mail', 'pirate@x.fr');
  await fill(reuse, 'Mot de passe', 'secret123');
  await click(reuse, 'Créer mon compte');
  await hasText(reuse, 'Code de licence invalide');
  ok('un code déjà utilisé est refusé', Object.keys(dump().orgs).length === 2);

  console.log('3. Les chauffeurs rejoignent l\'espace A par le lien d\'invitation');
  async function newDriver(name, email, geo) {
    const p = await openUser(name, { mobile: true, geo });
    await p.goto(`${BASE}#/rejoindre/${orgA}`);
    await hasText(p, 'Taxi Dupont');
    await fill(p, 'Nom et prénom', name);
    await fill(p, 'Téléphone', '0677889900');
    await fill(p, 'Véhicule', 'Toyota C-HR');
    await fill(p, 'Plaque', 'AB-123-CD');
    await fill(p, 'E-mail', email);
    await fill(p, 'Mot de passe', 'secret123');
    await click(p, 'Créer mon compte');
    await hasText(p, 'En attente de validation');
    return p;
  }
  const D1 = await newDriver('Karim Benali', 'karim@x.fr', NEAR);
  const D2 = await newDriver('Sofiane Haddad', 'sofiane@x.fr', FAR);
  await D1.screenshot({ path: `${SHOTS}02-driver-pending.png` });
  await click(A, 'Chauffeurs');
  await hasText(A, 'Nouvelle inscription à valider');
  await A.screenshot({ path: `${SHOTS}03-admin-drivers.png` });
  await click(A, 'Valider'); await sleep(400); await click(A, 'Valider');
  await hasText(D1, 'Hors ligne'); await hasText(D2, 'Hors ligne');
  ok('les chauffeurs validés accèdent à l\'application', true);

  await click(B, 'Chauffeurs');
  await sleep(800);
  ok('l\'admin B ne voit pas les chauffeurs de A', !(await text(B)).includes('Karim'));

  console.log('4. Mise en ligne et GPS');
  await click(D1, 'Hors ligne'); await click(D2, 'Hors ligne');
  await until(() => dump().orgData?.[orgA]?.presence?.[Object.keys(dump().orgData[orgA].members)[0]]?.lat, 10000, 'position');
  await until(() => Object.values(dump().orgData[orgA].presence).filter((p) => p.lat).length === 2, 10000, '2 positions');
  ok('les positions des chauffeurs en ligne remontent', true);
  const uidOf = (n) => Object.entries(dump().orgData[orgA].members).find(([, m]) => m.name === n)[0];
  const u1 = uidOf('Karim Benali'), u2 = uidOf('Sofiane Haddad');

  console.log('5. Création d\'une course et classement par temps de trajet');
  await click(A, 'Courses');
  await click(A, 'Nouvelle course');
  await pickAddress(A, 'Départ', 'Gare de Massy');
  await pickAddress(A, 'Destination', 'Aéroport d');
  await hasText(A, 'Trajet estimé');
  await fill(A, 'Prix (€)', '45');
  await fill(A, 'Nom du client', 'M. Martin');
  await fill(A, 'Tél. du client', '0699887766');
  await A.screenshot({ path: `${SHOTS}04-admin-new.png` });
  await click(A, 'Créer et partager');
  await hasText(A, 'Partager dans vos groupes');
  const rid = Object.keys(dump().orgData[orgA].rides)[0];
  await until(async () => (await A.$$('.drow')).length === 2, 10000, 'classement');
  const firstName = await A.$eval('.drow b', (b) => b.innerText);
  ok('le chauffeur le plus proche est classé premier', firstName === 'Karim Benali');
  const msg = await A.$eval('.share-msg', (e) => e.innerText);
  ok('le message de partage contient le lien de la course', msg.includes(`#/c/${orgA}/${rid}`) && msg.includes('45 €'));
  await A.screenshot({ path: `${SHOTS}05-admin-ride.png` });

  console.log('6. Le chauffeur accepte depuis le lien, l\'admin attribue');
  await D1.goto(`${BASE}#/c/${orgA}/${rid}`);
  await click(D1, "J'accepte la course");
  await hasText(D1, 'Vous êtes volontaire');
  await D1.screenshot({ path: `${SHOTS}06-driver-open.png` });
  await hasText(A, 'volontaire');
  // Sécurité : un chauffeur ne peut pas s'attribuer la course lui-même
  const self = await D2.evaluate(async (orgA, rid, u2) => (await fetch('/__db/write', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: u2, updates: { [`orgData/${orgA}/rides/${rid}/assignedTo`]: u2, [`orgData/${orgA}/rides/${rid}/status`]: 'assigned' } }) })).status, orgA, rid, u2);
  ok('un chauffeur ne peut pas s\'attribuer une course', self === 403);
  const cli = await D2.evaluate(async (orgA, rid, u2) => (await fetch(`/__db/read?uid=${u2}&path=orgData/${orgA}/rideClients/${rid}`)).status, orgA, rid, u2);
  ok('les coordonnées du client sont cachées aux autres chauffeurs', cli === 403);
  const pres = await D2.evaluate(async (orgA, u2) => (await fetch(`/__db/read?uid=${u2}&path=orgData/${orgA}/presence`)).status, orgA, u2);
  ok('un chauffeur ne voit pas la position des autres', pres === 403);
  await click(A, 'Attribuer');
  await hasText(D1, 'Je pars chercher le client');
  ok('la course est attribuée à un seul chauffeur', dump().orgData[orgA].rides[rid].assignedTo === u1);
  await hasText(D1, 'M. Martin');
  ok('le chauffeur attribué voit le client', true);
  await D1.screenshot({ path: `${SHOTS}07-driver-active.png` });

  console.log('7. Étapes vérifiées par GPS');
  await click(D1, 'Je pars chercher le client');
  await hasText(D1, 'Je suis arrivé');
  await D1.setGeolocation({ ...MASSY, accuracy: 10 });
  await sleep(600);
  await click(D1, 'Je suis arrivé');
  await hasText(D1, 'Client à bord');
  await click(D1, 'Client à bord');
  await hasText(D1, 'Client déposé');
  await D1.setGeolocation({ ...FAR, accuracy: 10 }); // dépôt loin d'Orly : alerte attendue
  await sleep(600);
  await click(D1, 'Client déposé');
  await until(() => dump().orgData[orgA].rides[rid].status === 'dropped', 8000, 'déposé');
  const r = dump().orgData[orgA].rides[rid];
  ok('arrivée validée près du client', r.stepPos.arrived.dist < 500);
  ok('dépôt loin de la destination détecté', r.stepPos.dropped.dist > 500);
  ok('trajet GPS enregistré', Object.keys(dump().orgData[orgA].rideTrack?.[rid] || {}).length >= 1);
  await click(A, 'Historique');
  await hasText(A, 'Alerte GPS');
  await click(A, 'M. Martin').catch(() => {});
  await A.evaluate(() => document.querySelector('.rcard')?.click());
  await hasText(A, 'Contrôle GPS');
  await A.screenshot({ path: `${SHOTS}08-admin-proof.png` });
  ok('l\'admin voit l\'alerte GPS', true);

  console.log('8. Hors ligne : la position est effacée');
  await D1.bringToFront();
  await click(D1, 'En ligne');
  await until(() => dump().orgData[orgA].presence[u1].online === false && dump().orgData[orgA].presence[u1].lat == null, 6000, 'effacement');
  ok('position effacée en passant hors ligne', true);

  console.log('9. Isolation et suspension');
  await click(B, 'Courses');
  await sleep(600);
  ok('l\'admin B ne voit pas les courses de A', (await text(B)).includes('Aucune course en cours'));
  const crossRead = await B.evaluate(async (orgA, uid) => (await fetch(`/__db/read?uid=${uid}&path=orgData/${orgA}/rides`)).status, orgA, orgs[orgB].ownerUid);
  ok('lecture directe des données de A refusée à B', crossRead === 403);
  await click(B, 'Stats');
  await hasText(B, "Chiffre d'affaires");
  await click(A, 'Stats');
  await hasText(A, '45 €');
  await A.screenshot({ path: `${SHOTS}09-admin-stats.png` });
  ok('statistiques de A : 45 €', true);

  await sup.bringToFront();
  await sup.reload();
  await hasText(sup, 'Taxi Dupont');
  const rowBtn = (label) => sup.evaluate((label) => [...document.querySelectorAll('tr')].find((tr) => tr.innerText.includes('Taxi Dupont') && tr.querySelector('.code') && tr.innerText.includes('Admin A'))?.querySelectorAll('button').forEach((b) => b.innerText === label && b.click()), label);
  await rowBtn('Suspendre');
  await until(() => dump().orgs[orgA].active === false, 5000, 'écriture suspension');
  await hasText(A, 'Espace suspendu');
  await hasText(D2, 'Espace suspendu');
  ok('un espace suspendu est bloqué (admin et chauffeurs)', true);
  await sup.screenshot({ path: `${SHOTS}10-super-clients.png` });
  await rowBtn('Réactiver');
  await A.reload();
  await hasText(A, 'Nouvelle course');
  ok('réactivation', true);
} catch (e) {
  fail++;
  console.log('  ✗ ERREUR', e.message);
}
console.log(`\n${pass} réussis, ${fail} échoués`);
await browser.close();
srv.close();
process.exit(fail ? 1 : 0);
