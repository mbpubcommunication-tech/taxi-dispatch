import { useState } from 'react';
import { ref, push, update, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { P } from '../../lib/hooks';
import { eta, fmtKm, fmtMin } from '../../lib/geo';
import AddressInput from '../../components/AddressInput';
import { errMsg, GoBtn } from '../Login';

export default function NewRide({ org, settings, onCreated, onCancel, onPreview }) {
  const [pickup, setPickup] = useState(null);
  const [dropoff, setDropoff] = useState(null);
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState('');
  const [price, setPrice] = useState('');
  const [pax, setPax] = useState('1');
  const [client, setClient] = useState({ name: '', phone: '' });
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState(settings?.defaultMode || 'manual');
  const [trip, setTrip] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function setPlace(kind, v) {
    const p = kind === 'pickup' ? v : pickup;
    const d = kind === 'dropoff' ? v : dropoff;
    kind === 'pickup' ? setPickup(v) : setDropoff(v);
    onPreview?.([p && { ...p, kind: 'pickup' }, d && { ...d, kind: 'dropoff' }].filter(Boolean));
    setTrip(null);
    if (p && d) { try { setTrip(await eta(p, d)); } catch { /* estimation indisponible */ } }
  }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (!pickup || !dropoff) return setErr('Choisissez le départ et la destination dans la liste proposée.');
    const pr = Number(String(price).replace(',', '.'));
    if (!(pr > 0)) return setErr('Indiquez un prix.');
    let scheduledAt = null;
    if (when === 'later') {
      scheduledAt = at ? new Date(at).getTime() : NaN;
      if (!Number.isFinite(scheduledAt)) return setErr("Choisissez la date et l'heure.");
    }
    setBusy(true);
    try {
      const id = push(ref(db, P(org, 'rides'))).key;
      const place = (x) => ({ label: x.label.slice(0, 400), short: x.short.slice(0, 200), lat: x.lat, lng: x.lng });
      const ride = {
        pickup: place(pickup), dropoff: place(dropoff), price: pr, passengers: Number(pax) || 1,
        status: 'open', mode, createdAt: serverTimestamp(),
        ...(scheduledAt ? { scheduledAt } : {}),
        ...(notes.trim() ? { notes: notes.trim().slice(0, 1000) } : {}),
        ...(trip ? { tripKm: Math.round(trip.km * 10) / 10, tripMin: Math.round(trip.min) } : {})
      };
      const up = { [P(org, 'rides', id)]: ride };
      if (client.name.trim() || client.phone.trim()) up[P(org, 'rideClients', id)] = { name: client.name.trim().slice(0, 80), phone: client.phone.trim().slice(0, 30) };
      await update(ref(db), up);
      onCreated(id);
    } catch (e2) { setErr(errMsg(e2)); }
    setBusy(false);
  }

  return (
    <form className="pad form" onSubmit={submit}>
      <div className="head"><h3>Nouvelle course</h3><button type="button" className="btn sm ghost" onClick={onCancel}>Fermer</button></div>
      <AddressInput label="Départ" value={pickup} onChange={(v) => setPlace('pickup', v)} placeholder="Adresse, gare, aéroport…" />
      <AddressInput label="Destination" value={dropoff} onChange={(v) => setPlace('dropoff', v)} placeholder="Adresse d'arrivée" />
      {trip && <div className="alert info">Trajet estimé : <b>{fmtKm(trip.km)}</b> · <b>{fmtMin(trip.min)}</b>{trip.source === 'estimation' ? ' (approximatif)' : ''}</div>}
      <div className="seg" role="group" aria-label="Heure">
        <button type="button" className={when === 'now' ? 'on' : ''} onClick={() => setWhen('now')}>Dès que possible</button>
        <button type="button" className={when === 'later' ? 'on' : ''} onClick={() => setWhen('later')}>Réservation</button>
      </div>
      {when === 'later' && <label className="field"><span>Date et heure</span><input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label>}
      <div className="row2">
        <label className="field"><span>Prix (€)</span><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="45" /></label>
        <label className="field"><span>Passagers</span><input inputMode="numeric" value={pax} onChange={(e) => setPax(e.target.value)} /></label>
      </div>
      <div className="row2">
        <label className="field"><span>Nom du client</span><input value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} placeholder="Facultatif" /></label>
        <label className="field"><span>Tél. du client</span><input type="tel" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} placeholder="Facultatif" /></label>
      </div>
      <p className="mut small" style={{ margin: '-6px 0 0' }}>Le client n'est visible que par vous et le chauffeur attribué.</p>
      <label className="field"><span>Notes</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Bagages, siège enfant, n° de vol…" /></label>
      <div className="field">
        <span>Attribution</span>
        <div className="seg" role="group" aria-label="Attribution">
          <button type="button" className={mode === 'manual' ? 'on' : ''} onClick={() => setMode('manual')}>Je choisis</button>
          <button type="button" className={mode === 'auto' ? 'on' : ''} onClick={() => setMode('auto')}>Automatique</button>
        </div>
        <small className="mut">{mode === 'auto' ? `Après ${settings?.autoDelaySec || 60} s, la course va au volontaire le plus proche (tableau de bord ouvert).` : 'Les volontaires apparaissent, vous attribuez en un clic.'}</small>
      </div>
      {err && <div className="alert error">{err}</div>}
      <GoBtn disabled={busy}>{busy ? '…' : 'Créer et partager'}</GoBtn>
    </form>
  );
}
