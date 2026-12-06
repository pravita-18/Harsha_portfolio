import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isles, exploreIsle, ShipIcon } from '../world.jsx';
import { gsap, reducedMotion } from '../motion.js';
import { sound } from '../sound.js';
import { WorldMap } from './Nav.jsx';
import About from './About.jsx';
import Beyond from './Beyond.jsx';
import Journey from './Journey.jsx';
import Goals from './Goals.jsx';
import Projects from './Projects.jsx';
import Opportunities from './Opportunities.jsx';
import Contact from './Contact.jsx';

// What each island reveals: the portfolio's own sections, shown only once the ship reaches it.
const STORY = {
  origins: () => <><About /><Beyond /></>,
  knowledge: () => <Journey part="learning" />,
  abilities: () => <Journey part="skills" />,
  discoveries: () => <Projects pin={false} />,
  achievements: () => <><Journey part="experience" /><Opportunities /></>,
  dreams: () => <Goals />,
  final: () => <Contact />,
};

const WEATHERS = [['night', 'Moonlit night'], ['tropical', 'Tropical day'], ['sunny', 'Sunny'], ['cloudy', 'Cloudy'], ['rain', 'Rainy'], ['fog', 'Foggy'], ['snow', 'Snow'], ['spring', 'Spring'], ['sunrise', 'Sunrise'], ['sunset', 'Sunset'], ['storm', 'Ocean storm']];

// The expedition, over the 3D world: the unknown ocean, the crossing, then the open sea among seven islands, each
// holding part of the story. Phases: ocean | voyage | sea | sailing | island. Sends 'trip' events to World.jsx
// (which answers 'trip-arrived' after the crossing); sailing to an island uses the chart's 'explore-go' / 'explore-arrived'.
const send = (phase) => window.dispatchEvent(new CustomEvent('trip', { detail: { phase } }));

export default function Expedition({ ready }) {
  const [phase, setPhase] = useState('ocean');
  const [id, setId] = useState(null);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => new Set());
  const [mapOpen, setMapOpen] = useState(false);
  const [weather, setWeather] = useState('night');
  const [soundOn, setSoundOn] = useState(sound.on);
  const panel = useRef(null);
  const wait = useRef(0);

  useEffect(() => {
    const crossed = () => { setPhase('sea'); sound.chime(); };
    const go = (e) => { clearTimeout(wait.current); setOpen(false); setId(e.detail); setPhase('sailing'); send('sailing'); };
    const arrived = (e) => {
      setPhase('island');
      send('island');
      setSeen((s) => new Set(s).add(e.detail));
      sound.chime();
      wait.current = setTimeout(() => setOpen(true), reducedMotion() ? 0 : 900); // let the camera settle on the island first
    };
    const sync = () => setSoundOn(sound.on);
    window.addEventListener('trip-arrived', crossed);
    window.addEventListener('explore-go', go);
    window.addEventListener('explore-arrived', arrived);
    window.addEventListener('soundchange', sync);
    return () => {
      window.removeEventListener('trip-arrived', crossed);
      window.removeEventListener('explore-go', go);
      window.removeEventListener('explore-arrived', arrived);
      window.removeEventListener('soundchange', sync);
      clearTimeout(wait.current);
    };
  }, []);

  useEffect(() => { document.documentElement.dataset.weather = weather; }, [weather]);

  const begin = () => {
    if (!sound.on) setSoundOn(sound.toggle()); // the click is the gesture browsers need before audio plays
    sound.whoosh();
    setPhase('voyage');
    send('voyage');
  };
  const sailTo = (to) => { sound.whoosh(); window.dispatchEvent(new CustomEvent('explore-go', { detail: to })); };

  const backToSea = () => {
    clearTimeout(wait.current);
    const done = () => {
      setOpen(false);
      setPhase('sea');
      send('sea');
      sound.whoosh();
      requestAnimationFrame(() => document.querySelector(`[data-isle="${id}"]`)?.focus());
    };
    if (open && panel.current && !reducedMotion()) gsap.to(panel.current, { autoAlpha: 0, y: 24, duration: 0.45, ease: 'power2.in', onComplete: done });
    else done();
  };

  useEffect(() => {
    if (phase !== 'island') return undefined;
    const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) backToSea(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }); // re-bound each render so backToSea() sees the current state

  // The reveal: the story sheet unfurls like ink spreading, then its contents rise into place.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const el = panel.current;
    el.scrollTop = 0;
    const focus = () => el.querySelector('#reveal-title')?.focus({ preventScroll: true }); // once visible: hidden elements can't take focus
    if (reducedMotion()) { focus(); return undefined; }
    const narrow = window.matchMedia('(max-width: 767px)').matches;
    const ctx = gsap.context(() => {
      gsap.timeline({ onComplete: focus })
        .fromTo(el, { clipPath: narrow ? 'inset(100% 0% 0% 0%)' : 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: 'power3.inOut' })
        .from('.reveal__head > *', { y: 24, autoAlpha: 0, duration: 0.7, stagger: 0.08, ease: 'power3.out' }, '-=0.45')
        .from('.reveal__body .wrap > *', { y: 36, autoAlpha: 0, duration: 0.8, stagger: 0.06, ease: 'power3.out', clearProps: 'all' }, '-=0.4');
    }, el);
    return () => ctx.revert();
  }, [open, id]);

  const here = exploreIsle(id);
  const Story = STORY[id];
  const afloat = phase !== 'ocean' && phase !== 'voyage';

  return (
    <div className={`xp xp--${phase}`}>
      {phase === 'ocean' && (
        <div className="xp-open">
          <p className="xp-open__line">Every legend begins with a journey.</p>
          {ready
            ? <button className="xp-open__go" onClick={begin} autoFocus>Begin the journey</button>
            : <p className="xp-open__wait" role="status">The fog is still lifting…</p>}
        </div>
      )}

      {phase === 'voyage' && (
        <>
          <p className="xp-caption" aria-live="polite">Land, where no chart said there would be any.</p>
          <button className="xp-skip" onClick={() => send('sea')}>Skip the crossing</button>
        </>
      )}

      {phase === 'sea' && (
        <>
          <header className="xp-isle">
            <h1 className="xp-isle__name">The Forgotten Isles</h1>
            <p className="xp-isle__hint">
              {seen.size === isles.length
                ? 'Every island explored. The story is yours.'
                : `Seven islands, seven stories · ${seen.size} of ${isles.length} explored`}
            </p>
          </header>
          <ul className="xp-places">
            {isles.map((i) => (
              <li key={i.id}>
                <button className={`xp-place ${seen.has(i.id) ? 'is-seen' : ''}`} data-isle={i.id} onClick={() => sailTo(i.id)}>
                  <span className="xp-place__mark" aria-hidden="true" />
                  <span className="xp-place__name">{i.name}</span>
                  <span className="xp-place__hint">{i.purpose}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {phase === 'sailing' && here && (
        <p className="xp-sailing" role="status"><ShipIcon className="xp-sailing__ship" /><small>Setting sail for</small><strong>{here.name}</strong></p>
      )}

      {phase === 'island' && open && Story && (
        <section className="reveal" ref={panel} aria-labelledby="reveal-title">
          <div className="reveal__head">
            <div className="reveal__nav">
              <button className="reveal__back" onClick={backToSea}><span aria-hidden="true">←</span> Back to the open sea</button>
              <button className="reveal__back" onClick={() => { sound.tick(); setMapOpen(true); }}>Open the map</button>
            </div>
            <p className="reveal__kicker">{here.purpose}</p>
            <h2 id="reveal-title" className="reveal__title" tabIndex={-1}>{here.name}</h2>
          </div>
          <div className="reveal__body"><Story /></div>
        </section>
      )}

      {afloat && (
        <div className="xp-tools">
          <label className="xp-weather">
            <span className="sr-only">Weather</span>
            <select
              value={weather}
              onChange={(e) => {
                setWeather(e.target.value);
                sound.tick();
                window.dispatchEvent(new CustomEvent('weather', { detail: e.target.value }));
              }}
            >
              {WEATHERS.map(([w, label]) => <option key={w} value={w}>{label}</option>)}
            </select>
          </label>
          <button className="xp-map" onClick={() => { sound.tick(); setMapOpen(true); }} aria-haspopup="dialog">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 4.5 14.2 12 12 19.5 9.8 12Z" /></svg>
            Map
          </button>
        </div>
      )}
      <WorldMap open={mapOpen} onClose={() => setMapOpen(false)} />

      <button className="xp-sound" aria-pressed={soundOn} onClick={() => setSoundOn(sound.toggle())}>
        <span className="xp-sound__bars" aria-hidden="true"><i /><i /><i /></span>
        <span className="sr-only">Sound {soundOn ? 'on' : 'off'}</span>
      </button>
    </div>
  );
}
