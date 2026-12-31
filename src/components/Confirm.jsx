import { useEffect, useState } from 'react';

// Fenêtre de confirmation intégrée à l'application (remplace la boîte grise du navigateur)
let push = null;
const queue = [];
/** ask({ title, text, big, ok, cancel, danger }) → Promise<boolean> */
export function ask(opts) {
  return new Promise((resolve) => {
    const item = { ...(typeof opts === 'string' ? { title: opts } : opts), resolve };
    if (push) push(item); else queue.push(item);
  });
}

export function ConfirmHost() {
  const [cur, setCur] = useState(null);
  useEffect(() => {
    push = (item) => setCur(item);
    if (queue.length) setCur(queue.shift());
    return () => { push = null; };
  }, []);
  useEffect(() => {
    if (!cur) return;
    const k = (e) => { if (e.key === 'Escape') done(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  if (!cur) return null;
  function done(v) { cur.resolve(v); setCur(queue.shift() || null); }
  return (
    <div className="modal-bg" onClick={() => done(false)}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="modal-t" onClick={(e) => e.stopPropagation()}>
        {cur.big && <div className="modal-big">{cur.big}</div>}
        <h3 id="modal-t">{cur.title}</h3>
        {cur.text && <p>{cur.text}</p>}
        <div className="modal-btns">
          <button className="btn dark block" autoFocus onClick={() => done(false)}>{cur.cancel || 'Annuler'}</button>
          <button className={`btn block ${cur.danger === false ? 'red' : 'danger'}`} onClick={() => done(true)}>{cur.ok || 'Confirmer'}</button>
        </div>
      </div>
    </div>
  );
}
