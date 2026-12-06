import { IslandTitle } from '../world.jsx';
import { useEffect, useRef, useState } from 'react';
import { projects } from '../data.js';
import { gsap, stopScroll, reducedMotion } from '../motion.js';
import { sound } from '../sound.js';

// Gradients shared by every chest (referenced by id from each card's SVG).
function ChestDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="chest-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6e4626" /><stop offset="1" stopColor="#331e0f" />
        </linearGradient>
        <linearGradient id="chest-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6d68a" /><stop offset=".5" stopColor="#D6A84F" /><stop offset="1" stopColor="#8a6224" />
        </linearGradient>
        <radialGradient id="chest-glow">
          <stop offset="0" stopColor="#F4B942" stopOpacity=".9" /><stop offset="1" stopColor="#F4B942" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

function Chest() {
  return (
    <svg className="chest" viewBox="0 0 200 140" aria-hidden="true">
      <ellipse className="chest__glow" cx="100" cy="58" rx="95" ry="52" fill="url(#chest-glow)" />
      <ellipse cx="100" cy="132" rx="84" ry="6" fill="#000" opacity=".45" />
      <rect x="30" y="62" width="140" height="66" rx="4" fill="url(#chest-wood)" />
      <path className="chest__heap" d="M36 64Q100 34 164 64Z" fill="url(#chest-gold)" />
      <rect x="52" y="62" width="10" height="66" fill="url(#chest-gold)" />
      <rect x="138" y="62" width="10" height="66" fill="url(#chest-gold)" />
      <rect x="30" y="118" width="140" height="6" fill="url(#chest-gold)" />
      <rect x="91" y="66" width="18" height="22" rx="3" fill="url(#chest-gold)" />
      <circle cx="100" cy="75" r="3" fill="#2a1a0c" />
      <g className="chest__coins" fill="url(#chest-gold)">
        <circle cx="80" cy="58" r="4.5" /><circle cx="100" cy="54" r="4.5" /><circle cx="119" cy="59" r="4.5" />
        <circle cx="91" cy="48" r="3.5" /><circle cx="111" cy="46" r="3.5" />
      </g>
      <g className="chest__lid">
        <path d="M30 63V41Q100 2 170 41V63Z" fill="url(#chest-wood)" />
        <path d="M52 63V29l10-3.6V63ZM138 63V25.4l10 3.6V63Z" fill="url(#chest-gold)" />
        <rect x="28" y="58" width="144" height="6" rx="2" fill="url(#chest-gold)" />
        <path d="M92 64h16v-9H92Z" fill="url(#chest-gold)" />
      </g>
    </svg>
  );
}

function Card({ p, i, onOpen }) {
  const ref = useRef(null);
  const [opened, setOpened] = useState(false);

  // First click opens the chest, then the story; afterwards the chest stays open.
  const open = () => {
    if (opened || reducedMotion()) { setOpened(true); onOpen(i); return; }
    setOpened(true);
    sound.chest();
    setTimeout(() => onOpen(i), 750);
  };

  // Subtle 3D tilt toward the pointer.
  const move = (e) => {
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.setProperty('--rx', `${-y * 8}deg`);
    ref.current.style.setProperty('--ry', `${x * 10}deg`);
    ref.current.style.setProperty('--mx', `${(x + 0.5) * 100}%`);
    ref.current.style.setProperty('--my', `${(y + 0.5) * 100}%`);
  };
  const leave = () => {
    ref.current.style.setProperty('--rx', '0deg');
    ref.current.style.setProperty('--ry', '0deg');
  };

  return (
    <article className={`pcard ${opened ? 'is-open' : ''}`} ref={ref} onPointerMove={move} onPointerLeave={leave}>
      <button className="pcard__hit" onClick={open} aria-haspopup="dialog">
        <span className="sr-only">Open details for {p.name}</span>
      </button>
      <div className="pcard__media" aria-hidden="true">
        {p.screenshots[0] ? <img src={p.screenshots[0]} alt="" loading="lazy" /> : <Chest />}
        <span className="pcard__num">{String(i + 1).padStart(2, '0')}</span>
      </div>
      <div className="pcard__body">
        <h3>{p.name}</h3>
        <p>{p.description}</p>
        <ul className="tags">{p.tech.map((t) => <li key={t}>{t}</li>)}</ul>
      </div>
      <span className="pcard__arrow" aria-hidden="true">↗</span>
    </article>
  );
}

function Detail({ p, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    d.showModal();
    stopScroll(true);
    gsap.from(d, { y: 40, autoAlpha: 0, duration: 0.5, ease: 'power3.out' });
    return () => stopScroll(false);
  }, []);

  return (
    <dialog
      ref={ref}
      className="detail"
      aria-labelledby="detail-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="detail__inner" data-lenis-prevent>
        <button className="detail__close" onClick={() => ref.current.close()} aria-label="Close project details">×</button>
        <p className="eyebrow">Project</p>
        <h2 id="detail-title" className="h2">{p.name}</h2>
        <p className="lead">{p.description}</p>

        <div className="detail__grid">
          {p.problem && (
            <div>
              <h3>The problem</h3>
              <p>{p.problem}</p>
            </div>
          )}
          {p.features.length > 0 && (
            <div>
              <h3>Key features</h3>
              <ul className="list">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}
          <div>
            <h3>Built with</h3>
            <ul className="tags">{p.tech.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        </div>

        {p.screenshots.length > 0 && (
          <div className="detail__shots">
            {p.screenshots.map((s, i) => <img key={s} src={s} alt={`${p.name} screenshot ${i + 1}`} loading="lazy" />)}
          </div>
        )}

        <div className="detail__links">
          {p.github ? <a className="btn" href={p.github} target="_blank" rel="noreferrer">GitHub</a> : <span className="btn is-disabled">GitHub link soon</span>}
          {p.demo ? <a className="btn btn--primary" href={p.demo} target="_blank" rel="noreferrer">Live demo</a> : <span className="btn is-disabled">Live demo soon</span>}
        </div>
      </div>
    </dialog>
  );
}

// pin: false shows the cards as a plain grid (inside the expedition's reveal, which scrolls on its own).
export default function Projects({ pin = true }) {
  const root = useRef(null);
  const track = useRef(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const mm = gsap.matchMedia();
    // Horizontal pinned scroll on wide screens with motion allowed; plain stacked grid otherwise.
    if (pin) mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const distance = () => track.current.scrollWidth - window.innerWidth + 64;
      gsap.to(track.current, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: root.current,
          start: 'top top',
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      });
    });
    return () => mm.revert();
  }, [pin]);

  return (
    <section id="projects" className="section projects" ref={root}>
      <ChestDefs />
      <div className="projects__head wrap">
        <IslandTitle id="projects" reveal={false} />
        <h2 className="h2">Things I've built<br />and broken.</h2>
        <p className="muted">Click a card for the full story.</p>
      </div>
      <div className="projects__track" ref={track}>
        {projects.map((p, i) => <Card key={p.name} p={p} i={i} onOpen={setOpen} />)}
        <div className="pcard pcard--next" aria-hidden="true">
          <span>Next one<br />in progress…</span>
        </div>
      </div>
      {open !== null && <Detail p={projects[open]} onClose={() => setOpen(null)} />}
    </section>
  );
}
