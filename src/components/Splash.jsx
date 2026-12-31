import { useEffect, useRef, useState } from 'react';
import intro from '../assets/taxi-intro.mp4';

// Animation d'ouverture : le film du taxi dispatcher. sur fond rouge, puis le nom apparaît.
const KEY = 'dispatcherSplash';

export default function Splash() {
  const [show, setShow] = useState(() => {
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      if (sessionStorage.getItem(KEY)) return false;
      sessionStorage.setItem(KEY, '1');
    } catch {}
    return !navigator.webdriver;
  });
  const [end, setEnd] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [bg, setBg] = useState(null);
  const [out, setOut] = useState(false);
  const v = useRef(null);
  useEffect(() => {
    if (!show) return;
    const safety = setTimeout(() => finish(), 11000); // si la vidéo ne démarre pas
    v.current?.play?.().catch(() => finish());
    return () => clearTimeout(safety);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);
  // Fond de l'écran = couleur exacte du fond de la vidéo, lue sur l'image décodée (les téléphones ne rendent pas tous les couleurs vidéo pareil)
  function onPlaying() {
    setPlaying(true);
    try {
      const c = document.createElement('canvas'); c.width = 8; c.height = 8;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(v.current, 0, 0, 8, 8);
      const d = x.getImageData(0, 0, 1, 1).data;
      if (d[3] > 0) setBg(`rgb(${d[0]}, ${d[1]}, ${d[2]})`);
    } catch {}
  }
  function finish() {
    setEnd(true);
    setTimeout(() => setOut(true), 1100);
    setTimeout(() => setShow(false), 1550);
  }
  if (!show) return null;
  return (
    <div className={`splash ${out ? 'out' : ''} ${end ? 'end' : ''}`} style={bg ? { background: bg } : undefined} onClick={() => setShow(false)} aria-hidden="true">
      <video
        ref={v} className={`sp-video ${playing ? 'on' : ''}`} src={intro} muted playsInline autoPlay preload="auto" disablePictureInPicture disableRemotePlayback
        controls={false} poster="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="
        onPlaying={onPlaying} onEnded={finish} onError={finish}
      />
      <div className="sp-name">dispatcher<span>.</span></div>
      <div className="sp-tag">Taxi &amp; VTC</div>
    </div>
  );
}
