import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { startSmoothScroll, initScrollAnimations, reducedMotion, ScrollTrigger, stopScroll } from './motion.js';
import { sound } from './sound.js';
import Nav from './components/Nav.jsx';
import Cursor from './components/Cursor.jsx';
import Hero from './components/Hero.jsx';
import Landfall from './components/Landfall.jsx';
import About from './components/About.jsx';
import Journey from './components/Journey.jsx';
import Projects from './components/Projects.jsx';
import Goals from './components/Goals.jsx';
import Beyond from './components/Beyond.jsx';
import Opportunities from './components/Opportunities.jsx';
import Contact from './components/Contact.jsx';
import Secrets from './components/Secrets.jsx';
import Explore from './components/Explore.jsx';
import Expedition from './components/Expedition.jsx';
import { ShipIcon, hasWebGL } from './world.jsx';

// Three.js + React Three Fiber load in their own chunk, after the page itself.
const World = lazy(() => import('./components/World.jsx'));

// If the 3D world fails (chunk load, GPU error), keep the page and show the painted fallback sky.
class WorldBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? <div className="world" aria-hidden="true"><div className="world__fallback" /></div> : this.props.children; }
}

// The expedition is the experience; the classic scrolling page is kept for browsers without WebGL (and at ?classic).
const classic = !hasWebGL() || new URLSearchParams(window.location.search).has('classic');

export default function App() {
  return classic ? <Classic /> : <Explorer />;
}

// Open on the unknown ocean, cross to the island, explore it: no page to scroll, nothing personal until it's found.
function Explorer() {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const t = setTimeout(onReady, 8000); // never leave someone stuck in the fog
    document.documentElement.classList.add('is-expedition');
    return () => clearTimeout(t);
  }, [onReady]);
  useEffect(() => { if (ready) document.documentElement.classList.add('world-ready'); }, [ready]);

  return (
    <>
      {/* Without the 3D world there is no island to reach: fall back to the classic page. */}
      <WorldBoundary onFail={() => window.location.replace('?classic')}>
        <Suspense fallback={null}><World onReady={onReady} entered experience /></Suspense>
      </WorldBoundary>
      <Secrets />
      <Cursor />
      <Expedition ready={ready} />
    </>
  );
}

function Classic() {
  const mainRef = useRef(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    const t = setTimeout(onReady, 8000); // never leave someone stuck on the loader
    return () => clearTimeout(t);
  }, [onReady]);
  useEffect(() => { if (ready) document.documentElement.classList.add('world-ready'); }, [ready]);

  // The gate: a dark threshold the visitor has to choose to cross. Shown once per tab session.
  const [entered, setEntered] = useState(() => sessionStorage.getItem('entered') === '1');
  const [gateGone, setGateGone] = useState(entered);
  useEffect(() => {
    document.documentElement.classList.toggle('is-gated', !entered);
    if (entered) document.documentElement.classList.add('is-entered');
    stopScroll(!entered);
  }, [entered]);
  const enter = () => {
    if (!sound.on) sound.toggle(); // the click is the gesture browsers require before audio may play
    sound.whoosh();
    sessionStorage.setItem('entered', '1');
    setEntered(true); // the world starts rising now, behind the gate as it dissolves
    setTimeout(() => setGateGone(true), reducedMotion() ? 0 : 1600);
  };

  useEffect(() => {
    const stopScroll = startSmoothScroll();
    const stopAnims = reducedMotion() ? () => {} : initScrollAnimations(mainRef.current);
    // Fonts change layout height; recompute trigger positions once they land.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    return () => { stopAnims(); stopScroll(); };
  }, []);

  return (
    <>
      <a className="skip" href="#about">Skip to content</a>
      {!gateGone && (
        <div className={`gate ${entered ? 'is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="gate-line">
          <p id="gate-line" className="gate__line">Somewhere past the last lighthouse, a map was left unfinished.</p>
          {ready ? (
            <>
              <button className="gate__enter" onClick={enter} autoFocus>Enter</button>
              <p className="gate__hint">Sound on · mute any time</p>
            </>
          ) : (
            <p className="gate__wait" role="status">The fog is still lifting…</p>
          )}
        </div>
      )}
      <WorldBoundary onFail={onReady}>
        <Suspense fallback={null}><World onReady={onReady} entered={entered} /></Suspense>
      </WorldBoundary>
      <Secrets />
      <Explore />
      <Cursor />
      <Nav />
      <div className="voyage-wipe" aria-hidden="true"><ShipIcon className="voyage-wipe__ship" /></div>
      <main ref={mainRef}>
        <Hero ready={ready && entered} />
        <Landfall />
        <About />
        <Journey />
        <Projects />
        <Goals />
        <Beyond />
        <Opportunities />
        <Contact />
      </main>
    </>
  );
}
