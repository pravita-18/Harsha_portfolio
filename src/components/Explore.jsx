import { useEffect, useRef, useState } from 'react';
import { exploreIsle, ShipIcon } from '../world.jsx';
import { fogCut, jumpTo, stopScroll } from '../motion.js';
import { sound } from '../sound.js';

// The island exploration layer over the 3D world: while the ship sails it names the destination;
// when it arrives it shows the island's card. The page itself is hidden while exploring
// (html.is-exploring) and comes back, behind the fog, when the visitor leaves.
// Events: explore-go (from the chart) and explore-arrived (from the 3D world) in; explore-exit and open-map out.
export default function Explore() {
  const [phase, setPhase] = useState('off'); // off | sailing | arrived
  const [id, setId] = useState(null);
  const card = useRef(null);

  useEffect(() => {
    const go = (e) => {
      document.documentElement.classList.add('is-exploring');
      stopScroll(true);
      setId(e.detail);
      setPhase('sailing');
      // No 3D world (no WebGL, or it failed): nothing will sail, so arrive at once.
      if (!document.querySelector('.world canvas')) queueMicrotask(() => arrived(e));
    };
    const arrived = (e) => {
      setId(e.detail);
      setPhase('arrived');
      sound.chime();
    };
    window.addEventListener('explore-go', go);
    window.addEventListener('explore-arrived', arrived);
    return () => {
      window.removeEventListener('explore-go', go);
      window.removeEventListener('explore-arrived', arrived);
    };
  }, []);

  useEffect(() => { if (phase === 'arrived') card.current?.focus(); }, [phase, id]);

  // Back to the page, behind the fog: to the island's own part of it, or to wherever the visitor was.
  const leave = (target) => {
    sound.whoosh();
    fogCut(() => {
      window.dispatchEvent(new Event('explore-exit'));
      document.documentElement.classList.remove('is-exploring');
      stopScroll(false);
      setPhase('off');
      // The page is only focusable once it is visible again; under reduced motion every property still
      // transitions for 0.01ms, so it turns visible a frame later. Two frames covers both cases.
      if (target) requestAnimationFrame(() => requestAnimationFrame(() => jumpTo(target)));
    });
  };

  useEffect(() => {
    if (phase === 'off') return undefined;
    const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) leave(null); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const isle = exploreIsle(id);
  if (phase === 'off' || !isle) return null;

  if (phase === 'sailing') {
    return (
      <div className="explore-banner" role="status">
        <ShipIcon className="explore-banner__ship" />
        <small>Setting sail for</small>
        <strong>{isle.name}</strong>
        <button className="explore-banner__leave" onClick={() => leave(null)}>Back to the voyage</button>
      </div>
    );
  }

  return (
    <section key={isle.id} className="isle-card" aria-labelledby="isle-card-title">
      <p className="isle-card__kicker">Island reached · {isle.purpose}</p>
      <h2 id="isle-card-title" ref={card} tabIndex={-1}>{isle.name}</h2>
      <p className="isle-card__intro">{isle.intro}</p>
      {isle.items?.length > 0 && (
        <ul className="isle-card__items">
          {isle.items.map((it) => <li key={it}>{it}</li>)}
        </ul>
      )}
      {isle.quote && <p className="isle-card__quote">“{isle.quote}”</p>}
      <div className="isle-card__actions">
        <button className="btn btn--primary" onClick={() => leave(isle.go)}>Explore the island</button>
        <button className="btn btn--ghost" onClick={() => window.dispatchEvent(new Event('open-map'))}>Return to map</button>
        <button className="isle-card__back" onClick={() => leave(null)}>Back to the voyage</button>
      </div>
    </section>
  );
}
