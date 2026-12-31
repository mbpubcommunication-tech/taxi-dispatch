// Application Android (Capacitor) : GPS en arrière-plan, notifications, écriture fiable de la position
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { auth } from '../firebase';
import { firebaseConfig } from '../firebase-config';

export const isNative = Capacitor.isNativePlatform();
const DEMO = !!import.meta.env.VITE_DEMO;
/** GPS natif en arrière-plan (pas dans la démo, qui simule la voiture) */
export const nativeGps = isNative && !DEMO;
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

/** Suit la position. Renvoie une fonction d'arrêt. */
export function watchPosition(onPos, onErr) {
  if (!nativeGps) {
    const id = navigator.geolocation.watchPosition(
      (g) => onPos({ lat: g.coords.latitude, lng: g.coords.longitude, accuracy: g.coords.accuracy, heading: g.coords.heading, speed: g.coords.speed }),
      (e) => onErr(e.code === 1 ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }
  let id = null, stopped = false;
  BackgroundGeolocation.addWatcher(
    { backgroundTitle: 'dispatcher. en service', backgroundMessage: 'Votre position est partagée avec votre dispatcheur.', requestPermissions: true, stale: false, distanceFilter: 20 },
    (loc, err) => {
      if (err) { onErr(err.code === 'NOT_AUTHORIZED' ? 'denied' : 'unavailable'); return; }
      if (loc) onPos({ lat: loc.latitude, lng: loc.longitude, accuracy: loc.accuracy, heading: loc.bearing, speed: loc.speed });
    }
  ).then((x) => { id = x; if (stopped) BackgroundGeolocation.removeWatcher({ id }); });
  return () => { stopped = true; if (id) BackgroundGeolocation.removeWatcher({ id }); };
}
export const openLocationSettings = () => nativeGps && BackgroundGeolocation.openSettings();

/**
 * Écrit dans la base. Sur l'APK, passe par une requête HTTP native (REST Firebase, mêmes règles de sécurité) :
 * Android ralentit les connexions de la page quand l'application est en arrière-plan.
 */
export async function nativeWrite(method, path, value) {
  const token = await auth.currentUser.getIdToken();
  const url = `${firebaseConfig.databaseURL.replace(/\/$/, '')}/${path}.json?auth=${encodeURIComponent(token)}`;
  const r = await CapacitorHttp.request({ method, url, headers: { 'Content-Type': 'application/json' }, data: value });
  if (r.status >= 300) throw new Error(`HTTP ${r.status}`);
}

let notifOk = false;
export async function askNotifications() {
  if (!isNative) return;
  try { notifOk = (await LocalNotifications.requestPermissions()).display === 'granted'; } catch {}
}
let nid = 1;
export function nativeNotify(title, body) {
  if (!isNative || !notifOk) return false;
  LocalNotifications.schedule({ notifications: [{ id: nid++, title, body }] }).catch(() => {});
  return true;
}
