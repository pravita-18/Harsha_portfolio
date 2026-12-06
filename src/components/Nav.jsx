import { useEffect, useRef, useState } from 'react';
import { islands, isle, isles, exploreIsle, lanes, START, ShipIcon } from '../world.jsx';
import { voyageTo, stopScroll, reducedMotion } from '../motion.js';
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

// Each island's mark on the chart, drawn round its position in ink.
const GLYPHS = {
  origins: 'M-4 10 L-2.5 -9 L2.5 -9 L4 10 Z M-3.5 -9 H3.5 M0 -9 V-13 M-6 -15 L-3 -13 M6 -15 L3 -13',
  knowledge: 'M-13 -5 L0 -13 L13 -5 Z M-9 -5 V8 M-3 -5 V8 M3 -5 V8 M9 -5 V8 M-14 9 H14',
  abilities: 'M0 11 Q2 1 -1 -7 M-1 -7 Q-8 -10 -12 -3 M-1 -7 Q6 -11 11 -4 M-1 -7 Q-4 -14 -9 -14 M-1 -7 Q4 -14 8 -14 M7 0 V11 M9 0 V11',
  discoveries: 'M-9 9 V-3 M-5 9 V-8 M3 9 V1 M8 9 V-5 M-11 -8 H-3 M-12 10 H12',
  achievements: 'M-15 11 L-4 -7 L1 0 L6 -5 L16 11 Z M-4 -7 V-15 M-6 -7 H-2',
  dreams: 'M-10 12 L-8 -1 L8 -1 L10 12 M-2 -1 L-1.5 -10 L1.5 -10 L2 -1 M0 -10 V-13 M-5 -14 L-2 -12 M5 -14 L2 -12',
  final: 'M-12 3 H12 M-12 7 H12 M-9 3 V11 M-3 3 V11 M3 3 V11 M9 3 V11 M-10 -1 V-10 L-6 -14 L-2 -10 V-1 Z',
};

// The chart of the seven islands. Choosing one glides the ship marker there, then the chart closes
// and the 3D ship sets sail (explore-go). Tells the 3D world when it opens and closes (explore-map).
export function WorldMap({ open, onClose }) {
  const ref = useRef(null);
  const [portrait, setPortrait] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const [here, setHere] = useState('start'); // where the ship is: 'start' or an island id
  const [visited, setVisited] = useState(() => new Set());
  const [picking, setPicking] = useState(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 700px)');
    const on = () => setPortrait(mq.matches);
    mq.addEventListener('change', on);
    const go = (e) => setHere(e.detail);
    const exit = () => setHere('start');
    const arrived = (e) => setVisited((v) => new Set(v).add(e.detail));
    window.addEventListener('explore-go', go);
    window.addEventListener('explore-exit', exit);
    window.addEventListener('explore-arrived', arrived);
    return () => {
      mq.removeEventListener('change', on);
      window.removeEventListener('explore-go', go);
      window.removeEventListener('explore-exit', exit);
      window.removeEventListener('explore-arrived', arrived);
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) { d.showModal(); stopScroll(true); }
    if (!open && d.open) d.close();
    window.dispatchEvent(new CustomEvent('explore-map', { detail: open }));
  }, [open]);

  const choose = (id) => {
    if (picking) return;
    sound.whoosh();
    setPicking(id); // the marker glides along the route first
    setTimeout(() => {
      setPicking(null);
      ref.current.close();
      window.dispatchEvent(new CustomEvent('explore-go', { detail: id }));
    }, reducedMotion() || id === here ? 0 : 950);
  };

  const key = portrait ? 'P' : 'L';
  const [W, H] = portrait ? [600, 900] : [1000, 620];
  const at = (id) => (id === 'start' ? START[key] : exploreIsle(id)[key]);
  const pos = (p) => ({ left: `${(p[0] / W) * 100}%`, top: `${(p[1] / H) * 100}%` });
  // A sea lane: a gentle arc between two points.
  const lane = (a, b) => {
    const [p, q] = [at(a), at(b)];
    const c = [(p[0] + q[0]) / 2 - (q[1] - p[1]) * 0.12, (p[1] + q[1]) / 2 + (q[0] - p[0]) * 0.12];
    return `M${p.map(r1).join(' ')}Q${c.map(r1).join(' ')} ${q.map(r1).join(' ')}`;
  };

  return (
    <dialog
      ref={ref}
      className="chart"
      aria-labelledby="chart-title"
      onClose={() => {
        if (!document.documentElement.classList.contains('is-exploring')) stopScroll(false);
        onClose();
      }}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="chart__paper" data-lenis-prevent>
        <header className="chart__head">
          <h2 id="chart-title">Chart of the Forgotten Isles</h2>
          <p>{visited.size} of {isles.length} islands explored · choose an island and the ship will sail there</p>
          <button className="chart__close" onClick={() => ref.current.close()} aria-label="Close map">×</button>
        </header>
        <div className="chart__sea" style={{ aspectRatio: `${W} / ${H}` }}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            {lanes.map(([a, b]) => <path key={a + b} className="chart__route" d={lane(a, b)} />)}
            {picking && picking !== here && <path className="chart__route chart__route--active" d={lane(here, picking)} />}
            {isles.map((isl, i) => {
              const d = coast(isl[key], i + 1, 34 + (i % 3) * 8);
              return (
                <g key={isl.id} className={visited.has(isl.id) ? 'is-found' : ''}>
                  <path className="chart__shoal" d={d} />
                  <path className="chart__isle" d={d} />
                  <path className="chart__glyph" d={GLYPHS[isl.id]} transform={`translate(${isl[key][0]} ${isl[key][1] - 30})`} />
                </g>
              );
            })}
            <Rose x={portrait ? W - 80 : W - 90} y={portrait ? H - 90 : 90} r={portrait ? 46 : 52} />
          </svg>
          {isles.map((isl) => (
            <button
              key={isl.id}
              className={`chart__spot ${visited.has(isl.id) ? 'is-found' : ''}`}
              style={pos(isl[key])}
              onClick={() => choose(isl.id)}
              disabled={!!picking}
              aria-current={here === isl.id ? 'location' : undefined}
            >
              <span className="chart__mark" aria-hidden="true" />
              <strong>{isl.name}</strong>
              <small>
                {isl.purpose}
                <span className="sr-only">{visited.has(isl.id) ? ', explored' : ', not yet explored'}</span>
              </small>
            </button>
          ))}
          <ShipIcon className="chart__ship" style={pos(at(picking ?? here))} />
        </div>
      </div>
    </dialog>
  );
}

const WEATHERS = [['tropical', 'Tropical day'], ['forgotten', 'Forgotten mist'], ['sunny', 'Sunny'], ['cloudy', 'Cloudy'], ['sunrise', 'Sunrise'], ['sunset', 'Sunset'], ['night', 'Moonlit night'], ['fog', 'Fog'], ['snow', 'Snow'], ['spring', 'Spring'], ['rain', 'Rain'], ['storm', 'Ocean storm']];

export default function Nav() {
  const [active, setActive] = useState('home');
  const [scrolled, setScrolled] = useState(false);
  const [found, setFound] = useState(() => new Set());
  const [toast, setToast] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [weather, setWeather] = useState('tropical');
  const [exploring, setExploring] = useState(null); // the island being sailed to or explored, if any
  useEffect(() => {
    const go = (e) => setExploring(exploreIsle(e.detail)?.name ?? null);
    const exit = () => setExploring(null);
    window.addEventListener('explore-go', go);
    window.addEventListener('explore-exit', exit);
    return () => { window.removeEventListener('explore-go', go); window.removeEventListener('explore-exit', exit); };
  }, []);
  useEffect(() => { document.documentElement.dataset.weather = weather; }, [weather]); // lets the CSS lift the night overlays by day
  // The island card's "Return to map" (and the hero) open the chart.
  useEffect(() => {
    const open = () => setMapOpen(true);
    window.addEventListener('open-map', open);
    return () => window.removeEventListener('open-map', open);
  }, []);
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


  return (
    <>
      <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
        <a href="#home" className="nav__logo" onClick={(e) => go(e, 'home')} aria-label="Harsha, back to top">
          H<span>.</span>
        </a>
        <p className="nav__where">
          <small>Now exploring</small>
          <span>{exploring ?? isle(active)?.name ?? islands[0].name}</span>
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

      <WorldMap open={mapOpen} onClose={() => setMapOpen(false)} />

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
