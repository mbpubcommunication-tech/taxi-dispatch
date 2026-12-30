// Outils géographiques gratuits : OpenStreetMap (Nominatim) + OSRM (serveur public)
const OSRM = 'https://router.project-osrm.org';
const NOMINATIM = 'https://nominatim.openstreetmap.org';

export function haversineKm(a, b) {
  if (!a || !b) return null;
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function fallback(a, b) {
  const km = haversineKm(a, b) * 1.35;
  return { km, min: (km / 32) * 60 + 2, source: 'estimation' };
}
/** Distance et temps routiers réels de plusieurs points vers une destination. */
export async function etaMany(sources, dest) {
  if (!sources.length) return [];
  try {
    const coords = [...sources, dest].map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    const url = `${OSRM}/table/v1/driving/${coords}?sources=${sources.map((_, i) => i).join(';')}&destinations=${sources.length}&annotations=duration,distance`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const data = await (await fetch(url, { signal: ctrl.signal })).json();
    clearTimeout(t);
    if (data.code !== 'Ok') throw new Error(data.code);
    return sources.map((s, i) => {
      const dur = data.durations?.[i]?.[0], dist = data.distances?.[i]?.[0];
      return dur == null || dist == null ? fallback(s, dest) : { km: dist / 1000, min: dur / 60, source: 'route' };
    });
  } catch {
    return sources.map((s) => fallback(s, dest));
  }
}
export const eta = async (from, to) => (await etaMany([from], to))[0];

export async function searchAddress(q) {
  if (!q || q.trim().length < 3) return [];
  const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=fr,be,ch,lu,mc&accept-language=fr&q=${encodeURIComponent(q)}`;
  const list = await (await fetch(url, { headers: { Accept: 'application/json' } })).json();
  return list.map((it) => ({ label: it.display_name, short: shortLabel(it), lat: parseFloat(it.lat), lng: parseFloat(it.lon) }));
}
function shortLabel(it) {
  const a = it.address || {};
  const place = it.name && it.name !== a.road ? it.name : '';
  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const city = a.city || a.town || a.village || a.municipality || a.suburb || '';
  const parts = [...new Set([place, street, city].filter(Boolean))];
  return parts.length ? parts.join(', ') : it.display_name.split(',').slice(0, 2).join(',');
}
export const fmtKm = (km) => (km == null ? '—' : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`);
export const fmtMin = (m) => (m == null ? '—' : m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`);
export const wazeUrl = (p) => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
export const gmapsUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
