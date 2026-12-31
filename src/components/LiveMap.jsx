import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, AttributionControl, Marker, Polyline, Tooltip, CircleMarker, useMap } from 'react-leaflet';
import L from 'leaflet';

const KIND = { free: '#111316', busy: '#ff8a00', best: '#ff3d1f', candidate: '#5b6168', stale: '#b8bec4' };
const carIcon = (kind, label) =>
  L.divIcon({ className: 'car-marker', iconSize: [38, 38], iconAnchor: [19, 19], html: `<div class="car" style="--c:${KIND[kind] || KIND.free}"></div>${label ? `<div class="car-lab">${label}</div>` : ''}` });
const pinIcon = (kind) =>
  L.divIcon({ className: 'pin-marker', iconSize: [34, 34], iconAnchor: [17, 17], html: `<div class="pinm" style="background:${kind === 'pickup' ? '#111316' : '#ff3d1f'}">${kind === 'pickup' ? 'A' : 'B'}</div>` });
const meIcon = L.divIcon({ className: 'me-marker', iconSize: [22, 22], iconAnchor: [11, 11], html: '<div class="me-dot"></div>' });

function Fit({ points, fitKey }) {
  const map = useMap();
  useEffect(() => {
    const pts = points.filter(Boolean);
    if (!pts.length) return;
    if (pts.length === 1) map.setView([pts[0].lat, pts[0].lng], Math.max(map.getZoom(), 13));
    else map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), { padding: [60, 60], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  useEffect(() => { const t = setTimeout(() => map.invalidateSize(), 200); return () => clearTimeout(t); });
  return null;
}

/** drivers [{uid,name,lat,lng,kind,label}], points [{lat,lng,kind}], lines [{from,to,color}], track [{lat,lng}], marks [{lat,lng,warn,label}] */
// Fond de carte : OpenStreetMap sur le site en ligne ; Esri pour la démo et les fichiers ouverts en local
// (OpenStreetMap et CARTO refusent les pages qui ne viennent pas d'un site internet)
const OSM = { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' };
const CARTO = { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', attribution: 'Fond de carte &copy; Esri, HERE, Garmin, &copy; contributeurs OpenStreetMap' };
let useCarto = !!import.meta.env.VITE_DEMO || (typeof location !== 'undefined' && !/^https?:$/.test(location.protocol));

export default function LiveMap({ drivers = [], points = [], me, lines = [], track = [], marks = [], fitKey, className = '' }) {
  const [carto, setCarto] = useState(useCarto);
  const tiles = carto ? CARTO : OSM;
  const fitPoints = useMemo(() => [...points, ...(me ? [me] : []), ...(points.length && track.length ? track : drivers)], [points, me, drivers, track]);
  return (
    <MapContainer className={`live-map ${className}`} center={[48.8566, 2.3522]} zoom={11} zoomControl={false} attributionControl={false}>
      <AttributionControl prefix={false} />
      <TileLayer key={tiles.url} url={tiles.url} subdomains="abc" attribution={tiles.attribution} maxZoom={19}
        eventHandlers={{ tileerror: () => { if (!carto) { useCarto = true; setCarto(true); } } }} />
      <Fit points={fitPoints} fitKey={fitKey ?? fitPoints.length} />
      {lines.map((l, i) => (
        <Polyline key={i} positions={[[l.from.lat, l.from.lng], [l.to.lat, l.to.lng]]} pathOptions={{ color: l.color || '#5b6168', weight: 4, dashArray: '8 10' }} />
      ))}
      {track.length > 1 && <Polyline positions={track.map((p) => [p.lat, p.lng])} pathOptions={{ color: '#ff8a00', weight: 6 }} />}
      {marks.map((m, i) => (
        <CircleMarker key={`m${i}`} center={[m.lat, m.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: m.warn ? '#ff3d1f' : '#111316', fillOpacity: 1 }}>
          <Tooltip direction="top">{m.label}</Tooltip>
        </CircleMarker>
      ))}
      {points.map((p, i) => (
        <Marker key={`p${i}`} position={[p.lat, p.lng]} icon={pinIcon(p.kind)}>{p.label && <Tooltip direction="top" offset={[0, -16]}>{p.label}</Tooltip>}</Marker>
      ))}
      {drivers.map((d) => (
        <Marker key={d.uid} position={[d.lat, d.lng]} icon={carIcon(d.kind, d.label)}><Tooltip direction="top" offset={[0, -18]}>{d.name}{d.info ? ` · ${d.info}` : ''}</Tooltip></Marker>
      ))}
      {me && <Marker position={[me.lat, me.lng]} icon={meIcon} />}
    </MapContainer>
  );
}
