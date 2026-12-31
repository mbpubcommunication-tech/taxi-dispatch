import { rideTime } from './status';
import { isNative, nativeNotify } from './native';

const PUBLIC_URL = import.meta.env.VITE_PUBLIC_URL || 'https://mbpubcommunication-tech.github.io/taxi-dispatch/';

export const appUrl = () => (isNative ? PUBLIC_URL : `${window.location.origin}${window.location.pathname}`);
export const rideLink = (org, id) => `${appUrl()}#/c/${org}/${id}`;
export const inviteLink = (org) => `${appUrl()}#/rejoindre/${org}`;

export function rideMessage(ride, org, id) {
  return [
    '*NOUVELLE COURSE*',
    '',
    `*Départ :* ${ride.pickup.short}`,
    `*Arrivée :* ${ride.dropoff.short}`,
    `*Heure :* ${rideTime(ride.scheduledAt)}`,
    `*Prix :* ${ride.price} €${ride.passengers > 1 ? ` · ${ride.passengers} passagers` : ''}`,
    '',
    'Pour accepter la course :',
    rideLink(org, id)
  ].join('\n');
}
export const whatsappShare = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const telegramShare = (text, url) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text.replace(url, '').trim())}`;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
export async function nativeShare(text) {
  try { await navigator.share({ text }); return true; } catch { return false; }
}

// Signal sonore + vibration (sans serveur, quand l'application est ouverte)
let ctx;
export function unlockAudio() {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); } catch {}
}
export function alertBeep(strong = false) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const play = (f, t0, d) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t0);
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + d);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t0);
      o.stop(ctx.currentTime + t0 + d + 0.05);
    };
    play(880, 0, 0.18); play(1320, 0.22, 0.25);
    if (strong) play(1760, 0.5, 0.35);
  } catch {}
  try { navigator.vibrate?.(strong ? [300, 120, 300, 120, 500] : [200, 100, 200]); } catch {}
}
export function localNotify(title, body) {
  if (nativeNotify(title, body)) return;
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      navigator.serviceWorker?.getRegistration().then((reg) => (reg ? reg.showNotification(title, { body, icon: 'icon-192.png' }) : new Notification(title, { body })));
    }
  } catch {}
}
