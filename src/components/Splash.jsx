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
  const [out, setOut] = useState(false);
  const v = useRef(null);
  useEffect(() => {
    if (!show) return;
    const safety = setTimeout(() => finish(), 11000); // si la vidéo ne démarre pas
    v.current?.play?.().catch(() => finish());
    return () => clearTimeout(safety);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);
  function finish() {
    setEnd(true);
    setTimeout(() => setOut(true), 1100);
    setTimeout(() => setShow(false), 1550);
  }
  if (!show) return null;
  return (
    <div className={`splash ${out ? 'out' : ''} ${end ? 'end' : ''}`} onClick={() => setShow(false)} aria-hidden="true">
      <video ref={v} className="sp-video" src={intro} muted playsInline autoPlay preload="auto" onEnded={finish} onError={finish} />
      <div className="sp-name">dispatcher<span>.</span></div>
      <div className="sp-tag">Taxi &amp; VTC</div>
    </div>
  );
}
