import { useEffect, useRef, useState } from 'react';
import { projects } from '../data.js';
import { gsap, stopScroll } from '../motion.js';

function Card({ p, i, onOpen }) {
  const ref = useRef(null);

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
    <article className="pcard" ref={ref} onPointerMove={move} onPointerLeave={leave}>
      <button className="pcard__hit" onClick={() => onOpen(i)} aria-haspopup="dialog">
        <span className="sr-only">Open details for {p.name}</span>
      </button>
      <div className="pcard__media" aria-hidden="true">
        {p.screenshots[0] ? <img src={p.screenshots[0]} alt="" loading="lazy" /> : <span>{String(i + 1).padStart(2, '0')}</span>}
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

export default function Projects() {
  const root = useRef(null);
  const track = useRef(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const mm = gsap.matchMedia();
    // Horizontal pinned scroll on wide screens with motion allowed; plain stacked grid otherwise.
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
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
  }, []);

  return (
    <section id="projects" className="section projects" ref={root}>
      <div className="projects__head wrap">
        <p className="eyebrow">03 / Projects</p>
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
