import { useEffect, useRef, useState } from 'react';
import { searchAddress } from '../lib/geo';

export default function AddressInput({ label, value, onChange, placeholder }) {
  const [q, setQ] = useState(value?.short || '');
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const typed = useRef(false);
  const timer = useRef();

  useEffect(() => {
    if (!typed.current) return;
    clearTimeout(timer.current);
    if (q.trim().length < 3) { setList([]); return; }
    timer.current = setTimeout(async () => {
      setBusy(true);
      try { setList(await searchAddress(q)); setOpen(true); } catch { setList([]); }
      setBusy(false);
    }, 600);
    return () => clearTimeout(timer.current);
  }, [q]);

  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={q}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => { typed.current = true; setQ(e.target.value); if (value) onChange(null); }}
        onFocus={() => list.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 200)}
      />
      {busy && <span className="spinner sm" style={{ position: 'absolute', right: 14, top: 40 }} />}
      {open && list.length > 0 && (
        <ul className="suggest">
          {list.map((s, i) => (
            <li key={i} onMouseDown={(e) => { e.preventDefault(); typed.current = false; setQ(s.short); setOpen(false); onChange(s); }}>
              <b>{s.short}</b><small>{s.label}</small>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
