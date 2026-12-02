import { useEffect, useState } from 'react';
import { scrollToTarget, stopScroll } from '../motion.js';

const items = [
  ['about', 'About'],
  ['journey', 'Journey'],
  ['projects', 'Projects'],
  ['goals', 'Goals'],
  ['contact', 'Contact'],
];

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('');
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    document.querySelectorAll('main > section[id]').forEach((s) => io.observe(s));
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); };
  }, []);

  useEffect(() => {
    stopScroll(open);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (e, id) => {
    e.preventDefault();
    setOpen(false);
    scrollToTarget(`#${id}`);
  };

  return (
    <header className={`nav ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <a href="#home" className="nav__logo" onClick={(e) => go(e, 'home')} aria-label="Harsha, back to top">
        H<span>.</span>
      </a>
      <button
        className="nav__toggle"
        aria-expanded={open}
        aria-controls="nav-menu"
        onClick={() => setOpen(!open)}
      >
        <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        <i /><i />
      </button>
      <nav id="nav-menu" className="nav__menu" aria-label="Main">
        {items.map(([id, label], i) => (
          <a
            key={id}
            href={`#${id}`}
            className={active === id ? 'is-active' : ''}
            aria-current={active === id ? 'true' : undefined}
            onClick={(e) => go(e, id)}
          >
            <small>0{i + 1}</small>{label}
          </a>
        ))}
      </nav>
    </header>
  );
}
