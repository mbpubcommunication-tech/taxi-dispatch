// Faux Firebase (tests hors ligne) — app + fausses API OpenStreetMap/OSRM
export const SERVER = '';
export function initializeApp(config) { return { config }; }

const PLACES = [
  ['Gare de Massy TGV', 48.7257, 2.2611], ['Aéroport d\'Orly', 48.7262, 2.3652], ['Palaiseau Centre', 48.7145, 2.2457],
  ['Gare de Lyon, Paris', 48.8443, 2.3744], ['Tour Eiffel, Paris', 48.8584, 2.2945], ['Versailles Château', 48.8049, 2.1204],
  ['Aéroport Charles de Gaulle', 49.0097, 2.5479], ['La Défense', 48.8918, 2.2380]
];
const hav = (a, b) => { const R = 6371, r = (d) => (d * Math.PI) / 180; const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const real = window.fetch.bind(window);
window.fetch = async (url, opts) => {
  const u = String(url);
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } });
  if (u.includes('nominatim')) {
    const q = decodeURIComponent(new URL(u).searchParams.get('q') || '').toLowerCase();
    return json(PLACES.filter(([n]) => n.toLowerCase().includes(q.split(' ')[0])).map(([n, lat, lon]) => ({ display_name: `${n}, Île-de-France, France`, name: n, lat: String(lat), lon: String(lon), address: {} })));
  }
  if (u.includes('router.project-osrm.org')) {
    const pts = new URL(u).pathname.split('/').pop().split(';').map((s) => s.split(',').map(Number).reverse());
    const dest = pts.at(-1);
    const src = pts.slice(0, -1);
    return json({ code: 'Ok', durations: src.map((p) => [hav(p, dest) * 1.3 / 35 * 3600]), distances: src.map((p) => [hav(p, dest) * 1300]) });
  }
  if (u.includes('tile.openstreetmap.org')) return new Response('', { status: 404 });
  return real(url, opts);
};
