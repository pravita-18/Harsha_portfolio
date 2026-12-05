import { useEffect, useRef, useState } from 'react';
import { profile } from '../data.js';
import { gsap, reducedMotion, scrollToTarget, voyageTo } from '../motion.js';
import { sound } from '../sound.js';

const hasWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
};

export default function Hero() {
  const root = useRef(null);
  const canvas = useRef(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const still = reducedMotion();
    let scene = null;
    let cancelled = false;
    const cleanups = [];

    // Text intro
    const ctx = gsap.context(() => {
      if (still) return;
      const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
      tl.from('.hero__kicker', { autoAlpha: 0, letterSpacing: '0.9em', duration: 2, ease: 'power3.out' }, 0.4)
        .from('.hero__name .ch', { yPercent: 120, rotate: 6, duration: 1.4, stagger: 0.07 }, 0.9)
        .from('.hero__line', { yPercent: 100, duration: 1.1, stagger: 0.14 }, 1.4)
        .from('.hero__meta > *, .hero__cta > *', { y: 20, autoAlpha: 0, duration: 0.9, stagger: 0.07 }, 1.7);

      // Content drifts up and fades as the hero scrolls away.
      gsap.to('.hero__content', {
        yPercent: -25, autoAlpha: 0, ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
    }, root);

    if (!hasWebGL()) {
      setFallback(true);
    } else {
      // Three.js is loaded on demand so the text paints first.
      import('./heroScene.js').then(({ createHeroScene }) => {
        if (cancelled) return;
        try {
          scene = createHeroScene(canvas.current, { still });
        } catch {
          setFallback(true);
          return;
        }
        if (still) { scene.renderOnce(); return; }

        gsap.to(scene.state, { intro: 1, duration: 2.2, ease: 'expo.out', delay: 0.3 });
        const st = gsap.to(scene.state, {
          progress: 1, ease: 'none',
          scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
        });
        cleanups.push(() => { st.scrollTrigger?.kill(); st.kill(); });

        const onMove = (e) => scene.setPointer((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
        window.addEventListener('pointermove', onMove, { passive: true });
        cleanups.push(() => window.removeEventListener('pointermove', onMove));

        // Only render while the hero is on screen and the tab is visible.
        let visible = true;
        const sync = () => (visible && !document.hidden ? scene.play() : scene.pause());
        const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); });
        io.observe(root.current);
        document.addEventListener('visibilitychange', sync);
        cleanups.push(() => { io.disconnect(); document.removeEventListener('visibilitychange', sync); });
        sync();
      });
    }

    return () => {
      cancelled = true;
      ctx.revert();
      cleanups.forEach((fn) => fn());
      scene?.dispose();
    };
  }, []);

  const go = (id) => (e) => { e.preventDefault(); scrollToTarget(id); };
  const begin = (e) => { e.preventDefault(); sound.whoosh(); voyageTo('#about'); };

  return (
    <section id="home" className="hero" ref={root}>
      <div className="hero__stage" aria-hidden="true">
        {fallback ? <div className="hero__fallback" /> : <canvas ref={canvas} className="hero__canvas" />}
      </div>
      <div className="hero__grain" aria-hidden="true" />
      <div className="hero__bars" aria-hidden="true"><i /><i /></div>

      <div className="hero__content wrap">
        <p className="hero__kicker">The Journey of an Explorer</p>
        <p className="hero__meta eyebrow">
          <span>{profile.name}</span>
          <span className="dot" />
          <span>{profile.location}</span>
        </p>

        <h1 className="hero__name" aria-label={profile.short}>
          {profile.short.split('').map((c, i) => (
            <span className="mask" key={i} aria-hidden="true"><span className="ch">{c}</span></span>
          ))}
          <span className="hero__period" aria-hidden="true">.</span>
        </h1>

        <p className="hero__headline">
          <span className="mask"><span className="hero__line">Not here to follow a path.</span></span>
          <span className="mask"><span className="hero__line">Here to <em>explore possibilities.</em></span></span>
        </p>

        <div className="hero__cta">
          <a href="#about" className="btn btn--primary btn--begin" onClick={begin}>
            <span>Begin the adventure</span>
          </a>
          <a href="#about" className="btn btn--ghost" onClick={go('#about')}>About me</a>
          <a href="#projects" className="btn btn--ghost" onClick={go('#projects')}>Projects</a>
          <a href="#contact" className="btn btn--ghost" onClick={go('#contact')}>Contact →</a>
        </div>
      </div>

      <div className="hero__foot wrap" aria-hidden="true">
        <span>{profile.traits.join(' / ')}</span>
        <span className="hero__scroll">Scroll<i /></span>
      </div>
    </section>
  );
}
