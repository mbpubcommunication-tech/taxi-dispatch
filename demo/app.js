// Mode démo : tout fonctionne dans le navigateur (aucun compte Firebase nécessaire)
import './gps.js';
import './sim.js';

// Sans internet (ou si le service d'adresses est bloqué), la démo propose des lieux connus de Paris
const PLACES = [
  ['Gare de Lyon', 48.8443, 2.3744], ['Gare du Nord', 48.8809, 2.3553], ['Gare Montparnasse', 48.8414, 2.3209],
  ['Gare Saint-Lazare', 48.8763, 2.3253], ['Aéroport d\'Orly', 48.7262, 2.3652], ['Aéroport Charles de Gaulle T2', 49.0034, 2.5710],
  ['Tour Eiffel', 48.8584, 2.2945], ['Opéra Garnier', 48.8719, 2.3316], ['La Défense', 48.8918, 2.2380],
  ['Bastille', 48.8532, 2.3691], ['République', 48.8674, 2.3636], ['Champs-Élysées', 48.8698, 2.3078],
  ['Montmartre', 48.8867, 2.3431], ['Gare de Massy TGV', 48.7257, 2.2611], ['Versailles Château', 48.8049, 2.1204],
  ['Disneyland Paris', 48.8722, 2.7758], ['Stade de France', 48.9245, 2.3602], ['Neuilly-sur-Seine', 48.8846, 2.2697]
];
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const real = window.fetch.bind(window);
window.fetch = async (url, opts) => {
  const u = String(url);
  try {
    const r = await real(url, opts);
    if (u.includes('nominatim') && !r.ok) throw new Error('nominatim');
    return r;
  } catch (e) {
    if (!u.includes('nominatim')) throw e;
    const q = norm(new URL(u).searchParams.get('q') || '');
    const words = q.split(/\s+/).filter((w) => w.length > 2);
    const list = PLACES.filter(([n]) => words.some((w) => norm(n).includes(w)));
    return new Response(JSON.stringify((list.length ? list : PLACES.slice(0, 6)).map(([n, lat, lon]) => ({ display_name: `${n}, Paris, France`, name: n, lat: String(lat), lon: String(lon), address: {} }))), { headers: { 'Content-Type': 'application/json' } });
  }
};
export function initializeApp(config) { return { config }; }
