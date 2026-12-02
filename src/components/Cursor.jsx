import { useEffect, useRef } from 'react';
import { gsap, reducedMotion } from '../motion.js';

// A small trailing ring that grows over interactive elements. Mouse-only.
export default function Cursor() {
  const ref = useRef(null);

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || reducedMotion()) return;
    const el = ref.current;
    el.style.display = 'block';
    el.classList.add('is-hidden'); // stay hidden until the first real pointer move
    const x = gsap.quickTo(el, 'x', { duration: 0.35, ease: 'power3' });
    const y = gsap.quickTo(el, 'y', { duration: 0.35, ease: 'power3' });
    const move = (e) => {
      x(e.clientX); y(e.clientY);
      el.classList.remove('is-hidden');
      el.classList.toggle('is-hover', !!e.target.closest('a, button, summary, [data-hover]'));
    };
    const leave = () => el.classList.add('is-hidden');
    const enter = () => el.classList.remove('is-hidden');
    window.addEventListener('pointermove', move);
    document.addEventListener('pointerleave', leave);
    document.addEventListener('pointerenter', enter);
    return () => {
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      document.removeEventListener('pointerenter', enter);
    };
  }, []);

  return <div ref={ref} className="cursor" aria-hidden="true" />;
}
