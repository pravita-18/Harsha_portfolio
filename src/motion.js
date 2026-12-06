import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let lenis = null;

// Lenis drives the scroll, GSAP's ticker drives Lenis, so ScrollTrigger and Lenis share one clock.
export function startSmoothScroll() {
  if (reducedMotion()) return () => {};
  lenis = new Lenis({ duration: 1.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (t) => lenis.raf(t * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  return () => {
    gsap.ticker.remove(tick);
    lenis.destroy();
    lenis = null;
  };
}

export function scrollToTarget(target) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: 0 });
  else el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
}

// Fog rolls in, `during` runs while the screen is hidden (camera cuts, jumps), fog clears.
export function fogCut(during) {
  const wipe = document.querySelector('.voyage-wipe');
  if (reducedMotion() || !wipe) { during(); return; }
  gsap.timeline()
    .to(wipe, { autoAlpha: 1, duration: 0.45, ease: 'power2.in' })
    .add(during)
    .to(wipe, { autoAlpha: 0, duration: 0.8, ease: 'power2.out' }, '+=0.15');
}

// Jump straight to a part of the page (meant for behind the fog) and move keyboard focus there.
export function jumpTo(target) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  if (reducedMotion()) scrollToTarget(el);
  else if (lenis) lenis.scrollTo(el, { immediate: true, force: true });
  else el.scrollIntoView();
  ScrollTrigger.update();
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true }); // keyboard and screen-reader users land on the island too
}

// Island-to-island travel: fog rolls in, the camera cuts to the destination, fog clears.
export function voyageTo(target) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (el) fogCut(() => jumpTo(el));
}

export function stopScroll(stop) {
  if (!lenis) return;
  stop ? lenis.stop() : lenis.start();
}

// Split an element's text into word spans for reveal animations.
export function splitWords(el) {
  if (el.dataset.splitDone) return el.querySelectorAll('.w > span');
  const text = el.textContent.trim();
  el.setAttribute('aria-label', text);
  el.textContent = '';
  text.split(/\s+/).forEach((word, i) => {
    const outer = document.createElement('span');
    const inner = document.createElement('span');
    outer.className = 'w';
    outer.setAttribute('aria-hidden', 'true');
    inner.textContent = word;
    outer.append(inner);
    if (i) el.append(' ');
    el.append(outer);
  });
  el.dataset.splitDone = '1';
  return el.querySelectorAll('.w > span');
}

// Generic scroll animations wired by data attributes, so sections stay markup-only.
export function initScrollAnimations(root) {
  const ctx = gsap.context(() => {
    // Every island is hidden in fog until you first sail into it.
    gsap.utils.toArray('.section > .wrap').forEach((el) => {
      gsap.from(el, {
        filter: 'blur(14px) brightness(0.25)', duration: 1.8, ease: 'power2.out', clearProps: 'filter',
        scrollTrigger: { trigger: el, start: 'top 78%', once: true },
      });
    });

    gsap.utils.toArray('[data-reveal]').forEach((el) => {
      gsap.from(el, {
        y: 48, autoAlpha: 0, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%' },
      });
    });

    gsap.utils.toArray('[data-stagger]').forEach((group) => {
      gsap.from(group.children, {
        y: 40, autoAlpha: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08,
        scrollTrigger: { trigger: group, start: 'top 85%' },
      });
    });

    gsap.utils.toArray('[data-split]').forEach((el) => {
      gsap.from(splitWords(el), {
        yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.035,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      });
    });

    // Story paragraph: words light up as you read through it.
    gsap.utils.toArray('[data-scrub-words]').forEach((el) => {
      gsap.fromTo(splitWords(el), { opacity: 0.15 }, {
        opacity: 1, stagger: 0.05, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 55%', scrub: true },
      });
    });

    gsap.utils.toArray('[data-count]').forEach((el) => {
      const end = Number(el.dataset.count);
      const obj = { v: 0 };
      gsap.to(obj, {
        v: end, duration: 1.8, ease: 'power2.out',
        onUpdate: () => { el.textContent = Math.round(obj.v); },
        scrollTrigger: { trigger: el, start: 'top 90%' },
      });
    });

    gsap.utils.toArray('[data-parallax]').forEach((el) => {
      gsap.to(el, {
        yPercent: Number(el.dataset.parallax), ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    gsap.utils.toArray('[data-drift]').forEach((el) => {
      gsap.fromTo(el, { xPercent: 0 }, {
        xPercent: Number(el.dataset.drift), ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    // Items scattered across the screen fly into the satchel as you scroll; the counter keeps the tally.
    gsap.utils.toArray('[data-collect]').forEach((group) => {
      const items = group.children;
      const counter = group.parentElement.querySelector('[data-collected]');
      gsap.from(items, {
        x: () => gsap.utils.random(-0.35, 0.35) * window.innerWidth,
        y: () => gsap.utils.random(120, 320),
        rotation: () => gsap.utils.random(-50, 50),
        scale: 0.5, autoAlpha: 0, ease: 'power2.out', stagger: 0.25,
        scrollTrigger: {
          trigger: group, start: 'top 90%', end: 'center 55%', scrub: 0.6,
          onUpdate: (st) => { if (counter) counter.textContent = Math.round(st.progress * items.length); },
        },
      });
    });

    // Timeline spine draws itself as you scroll through it (CSS reads --draw).
    gsap.utils.toArray('[data-draw]').forEach((el) => {
      gsap.fromTo(el, { '--draw': 0 }, {
        '--draw': 1, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 70%', end: 'bottom 60%', scrub: true },
      });
    });
  }, root);
  return () => ctx.revert();
}

export { gsap, ScrollTrigger };
