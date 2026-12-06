import { useEffect, useRef } from 'react';
import { profile } from '../data.js';
import { gsap, reducedMotion, scrollToTarget, voyageTo } from '../motion.js';
import { sound } from '../sound.js';

// The sea and ship behind this section now live in World.jsx, behind the whole page.
export default function Hero({ ready }) {
  const root = useRef(null);

  // Content drifts up and fades as the hero scrolls away.
  useEffect(() => {
    if (reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.to('.hero__content', {
        yPercent: -25, autoAlpha: 0, ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  // Title sequence plays once the loader lifts.
  useEffect(() => {
    if (!ready || reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: 'power4.out' } })
        .from('.hero__kicker', { autoAlpha: 0, letterSpacing: '0.9em', duration: 2, ease: 'power3.out' }, 0.4)
        // The name surfaces out of the fog: the whole word un-blurs while its letters appear in no particular order.
        .from('.hero__name', { filter: 'blur(18px)', duration: 3, ease: 'power2.out', clearProps: 'filter' }, 0.9)
        .from('.hero__name .ch', { autoAlpha: 0, yPercent: 35, duration: 2.2, stagger: { each: 0.14, from: 'random' }, ease: 'power3.out' }, 0.9)
        .from('.hero__line', { yPercent: 100, duration: 1.1, stagger: 0.14 }, 1.4)
        .from('.hero__meta > *, .hero__cta > *', { y: 20, autoAlpha: 0, duration: 0.9, stagger: 0.07 }, 1.7);
    }, root);
    return () => ctx.revert();
  }, [ready]);

  const go = (id) => (e) => { e.preventDefault(); scrollToTarget(id); };
  const begin = (e) => { e.preventDefault(); sound.whoosh(); voyageTo('#landfall'); };

  return (
    <section id="home" className="hero" ref={root}>
      <div className="hero__grain" aria-hidden="true" />
      <div className="hero__bars" aria-hidden="true"><i /><i /></div>

      <div className="hero__content wrap">
        <p className="hero__kicker">The Forgotten World</p>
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
          <button className="btn btn--ghost" onClick={() => { sound.tick(); window.dispatchEvent(new Event('open-map')); }}>Explore the islands</button>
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
