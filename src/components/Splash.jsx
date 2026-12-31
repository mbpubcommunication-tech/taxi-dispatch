import { useEffect, useState } from 'react';
import van from '../assets/van.webp';
import vanR from '../assets/van-r.webp';

// Animation d'ouverture : le van arrive sur fond rouge, s'approche, le nom apparaît, puis il repart.
const KEY = 'dispatcherSplash';
const DURATION = 6400;

export default function Splash() {
  const [show, setShow] = useState(() => {
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      if (sessionStorage.getItem(KEY)) return false;
      sessionStorage.setItem(KEY, '1');
    } catch {}
    return !navigator.webdriver;
  });
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (!show) return;
    const a = setTimeout(() => setOut(true), DURATION - 450);
    const b = setTimeout(() => setShow(false), DURATION);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [show]);
  if (!show) return null;
  return (
    <div className={`splash ${out ? 'out' : ''}`} onClick={() => setShow(false)} aria-hidden="true">
      <div className="sp-car sp-a"><div className="sp-shadow" /><img src={vanR} alt="" draggable="false" /></div>
      <div className="sp-car sp-d"><div className="sp-shadow" /><img src={van} alt="" draggable="false" /></div>
      <div className="sp-name">dispatcher<span>.</span></div>
      <div className="sp-tag">Taxi &amp; VTC</div>
    </div>
  );
}
