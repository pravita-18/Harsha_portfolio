import { useEffect, useRef, useState } from 'react';
import { islands, isle, ShipIcon } from '../world.jsx';
import { voyageTo, stopScroll } from '../motion.js';
import { sound } from '../sound.js';

// The Open Sea (hero) is where the voyage starts, so only the islands after it count toward progress.
const charted = islands.slice(1);

// Stable pseudo-random numbers, so every coastline keeps its shape between renders.
const rnd = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const r1 = (n) => Math.round(n * 10) / 10;

// Catmull-Rom through the points, written out as cubic Béziers.
function curve(pts, closed) {
  const n = pts.length;
  const at = (i) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${pts[0].map(r1).join(' ')}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${[...c1, ...c2, ...p2].map(r1).join(' ')}`;
  }
  return closed ? `${d}Z` : d;
}

const coast = ([cx, cy], seed, r) => curve(Array.from({ length: 11 }, (_, k) => {
  const a = (k / 11) * Math.PI * 2;
  const rr = r * (0.7 + 0.45 * rnd(seed * 13 + k));
  return [cx + Math.cos(a) * rr * 1.3, cy + Math.sin(a) * rr];
}), true);

function Rose({ x, y, r }) {
  const star = (R, w) => `0,${-R} ${w},${-w} ${R},0 ${w},${w} 0,${R} ${-w},${w} ${-R},0 ${-w},${-w}`;
  return (
    <g className="chart__rose" transform={`translate(${x} ${y})`}>
      <circle r={r} />
      <circle r={r * 0.8} />
      <polygon points={star(r * 0.7, r * 0.1)} transform="rotate(45)" />
      <polygon points={star(r * 0.95, r * 0.14)} />
      <text y={-r - 6}>N</text>
    </g>
  );
}

function WorldMap({ open, onClose, active, found, onGo }) {
  const ref = useRef(null);
  const [portrait, setPortrait] = useState(() => window.matchMedia('(max-width: 700px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 700px)');
    const on = () => setPortrait(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) { d.showModal(); stopScroll(true); }
    if (!open && d.open) d.close();
  }, [open]);

  const key = portrait ? 'P' : 'L';
  const [W, H] = portrait ? [600, 900] : [1000, 620];
  const here = isle(active) ?? islands[0];
  const pos = (p) => ({ left: `${(p[0] / W) * 100}%`, top: `${(p[1] / H) * 100}%` });

  return (
    <dialog
      ref={ref}
      className="chart"
      aria-labelledby="chart-title"
      onClose={() => { stopScroll(false); onClose(); }}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="chart__paper" data-lenis-prevent>
        <header className="chart__head">
          <h2 id="chart-title">Chart of the Known Isles</h2>
          <p>{found.size} of {charted.length} islands charted · choose your next destination</p>
          <button className="chart__close" onClick={() => ref.current.close()} aria-label="Close map">×</button>
        </header>
        <div className="chart__sea" style={{ aspectRatio: `${W} / ${H}` }}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <path className="chart__route" d={curve(islands.map((i) => i[key]), false)} />
            {charted.map((isl, i) => {
              const d = coast(isl[key], i + 1, 40 + (i % 3) * 9);
              return (
                <g key={isl.id} className={found.has(isl.id) ? 'is-found' : ''}>
                  <path className="chart__shoal" d={d} />
                  <path className="chart__isle" d={d} />
                </g>
              );
            })}
            <Rose x={portrait ? W - 80 : W - 90} y={portrait ? H - 90 : 90} r={portrait ? 46 : 52} />
          </svg>
          {islands.map((isl) => (
            <button
              key={isl.id}
              className={`chart__spot ${found.has(isl.id) ? 'is-found' : ''} ${isl.id === 'projects' ? 'is-x' : ''}`}
              style={pos(isl[key])}
              onClick={() => onGo(isl.id)}
              aria-current={active === isl.id ? 'location' : undefined}
            >
              <span className="chart__mark" aria-hidden="true" />
              <strong>{isl.name}</strong>
              <small>
                {isl.was}
                <span className="sr-only">{isl.id === 'home' ? '' : found.has(isl.id) ? ', charted' : ', not yet visited'}</span>
              </small>
            </button>
          ))}
          <ShipIcon className="chart__ship" style={pos(here[key])} />
        </div>
      </div>
    </dialog>
  );
}

const WEATHERS = [['sunny', 'Sunny'], ['sunset', 'Sunset'], ['fog', 'Fog'], ['rain', 'Rain'], ['storm', 'Ocean storm']];

export default function Nav() {
  const [active, setActive] = useState('home');
  const [scrolled, setScrolled] = useState(false);
  const [found, setFound] = useState(() => new Set());
  const [toast, setToast] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [weather, setWeather] = useState('sunny');
  useEffect(() => { document.documentElement.dataset.weather = weather; }, [weather]); // lets the CSS lift the night overlays by day
  // The gate can switch sound on too, so follow the sound module rather than only our own button.
  useEffect(() => {
    const sync = () => setSoundOn(sound.on);
    window.addEventListener('soundchange', sync);
    return () => window.removeEventListener('soundchange', sync);
  }, []);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    const secs = islands.map((i) => document.getElementById(i.id)).filter(Boolean);
    secs.forEach((s) => io.observe(s));

    // Ship position on the voyage bar: sits on an island's marker while that island is centred on screen.
    let raf = 0;
    const box = (s) => (s.parentElement.classList.contains('pin-spacer') ? s.parentElement : s);
    const update = () => {
      raf = 0;
      const mid = window.innerHeight / 2;
      let pos = 0;
      secs.forEach((s, i) => {
        const r = box(s).getBoundingClientRect();
        if (r.top <= mid) pos = i + Math.min(1, (mid - r.top) / r.height) - 0.5;
      });
      document.documentElement.style.setProperty('--voyage', Math.max(0, Math.min(1, pos / (secs.length - 1))).toFixed(4));
    };
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Mission progress: first arrival on an island charts it.
  useEffect(() => {
    if (active === 'home' || found.has(active) || !isle(active)) return;
    const next = new Set(found).add(active);
    setFound(next);
    const done = next.size === charted.length;
    setToast(done
      ? { k: 'done', kicker: 'Voyage complete', title: 'Every island charted', sub: 'Revisit any island from the compass map.', done }
      : { k: active, kicker: 'Island discovered', title: isle(active).name, sub: `${next.size} of ${charted.length} islands charted` });
    if (done) sound.fanfare(); else sound.chime();
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.done ? 5200 : 3400);
    return () => clearTimeout(t);
  }, [toast]);

  const go = (e, id) => {
    e?.preventDefault();
    sound.whoosh();
    voyageTo(`#${id}`);
  };

  const travel = (id) => { setMapOpen(false); go(null, id); };

  return (
    <>
      <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
        <a href="#home" className="nav__logo" onClick={(e) => go(e, 'home')} aria-label="Harsha, back to top">
          H<span>.</span>
        </a>
        <p className="nav__where">
          <small>Now exploring</small>
          <span>{isle(active)?.name ?? islands[0].name}</span>
        </p>
        <div className="nav__tools">
          <p className="nav__progress">
            <span className="nav__ring" style={{ '--p': found.size / charted.length }} aria-hidden="true" />
            <span aria-hidden="true">{found.size}/{charted.length}</span>
            <span className="sr-only">{found.size} of {charted.length} islands charted</span>
          </p>
          <label className="nav__weather">
            <span className="sr-only">Weather</span>
            <select
              value={weather}
              onChange={(e) => {
                setWeather(e.target.value);
                sound.tick();
                window.dispatchEvent(new CustomEvent('weather', { detail: e.target.value }));
              }}
            >
              {WEATHERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <button className="nav__sound" aria-pressed={soundOn} onClick={() => setSoundOn(sound.toggle())}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9h4l5-4v14l-5-4H4z" />
              {soundOn ? <path className="w" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /> : <path className="w" d="M16.5 9.5l5 5M21.5 9.5l-5 5" />}
            </svg>
            <span className="nav__sound-label">Sound {soundOn ? 'on' : 'off'}</span>
          </button>
        </div>
      </header>

      <nav className="voyage" aria-label="Islands">
        <div className="voyage__track">
          <ShipIcon className="voyage__ship" />
          <ol>
            {islands.map((isl) => (
              <li key={isl.id}>
                <a
                  href={`#${isl.id}`}
                  onClick={(e) => go(e, isl.id)}
                  className={`${active === isl.id ? 'is-active' : ''} ${found.has(isl.id) ? 'is-found' : ''}`}
                  aria-current={active === isl.id ? 'true' : undefined}
                >
                  <span className="voyage__dot" aria-hidden="true" />
                  <span className="voyage__label">{isl.name}<small>{isl.was}</small></span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      </nav>

      <button className="compass" onClick={() => { sound.tick(); setMapOpen(true); }} aria-haspopup="dialog">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="compass__ring" cx="50" cy="50" r="44" />
          <g className="compass__ticks">
            {Array.from({ length: 16 }, (_, i) => <line key={i} x1="50" y1="9" x2="50" y2={i % 4 ? 13 : 17} transform={`rotate(${i * 22.5} 50 50)`} />)}
          </g>
          <text x="50" y="27">N</text>
          <g className="compass__needle">
            <polygon points="50,20 56,50 50,50" className="n" />
            <polygon points="50,20 44,50 50,50" className="n2" />
            <polygon points="50,80 56,50 50,50" className="s" />
            <polygon points="50,80 44,50 50,50" className="s2" />
            <circle cx="50" cy="50" r="3.5" />
          </g>
        </svg>
        <span className="compass__label">Map</span>
        <span className="sr-only">Open the world map</span>
      </button>

      <WorldMap open={mapOpen} onClose={() => setMapOpen(false)} active={active} found={found} onGo={travel} />

      <div className="toast-region" aria-live="polite">
        {toast && (
          <div key={toast.k} className={`toast ${toast.done ? 'toast--done' : ''}`}>
            <span className="toast__seal" aria-hidden="true">✦</span>
            <div>
              <small>{toast.kicker}</small>
              <strong>{toast.title}</strong>
              <span>{toast.sub}</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
