import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { startSmoothScroll, initScrollAnimations, reducedMotion, ScrollTrigger } from './motion.js';
import Nav from './components/Nav.jsx';
import Cursor from './components/Cursor.jsx';
import Hero from './components/Hero.jsx';
import About from './components/About.jsx';
import Journey from './components/Journey.jsx';
import Projects from './components/Projects.jsx';
import Goals from './components/Goals.jsx';
import Beyond from './components/Beyond.jsx';
import Opportunities from './components/Opportunities.jsx';
import Contact from './components/Contact.jsx';
import { ShipIcon } from './world.jsx';

// Three.js + React Three Fiber load in their own chunk, after the page itself.
const World = lazy(() => import('./components/World.jsx'));

// If the 3D world fails (chunk load, GPU error), keep the page and show the painted fallback sky.
class WorldBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? <div className="world" aria-hidden="true"><div className="world__fallback" /></div> : this.props.children; }
}

export default function App() {
  const mainRef = useRef(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    const t = setTimeout(onReady, 8000); // never leave someone stuck on the loader
    return () => clearTimeout(t);
  }, [onReady]);
  useEffect(() => { if (ready) document.documentElement.classList.add('world-ready'); }, [ready]);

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
      <div className="loader" aria-hidden={ready} role="status">
        <svg className="loader__compass" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" strokeWidth=".5" strokeDasharray="1 3" />
          <path className="loader__needle" d="M32 8 37 32 32 56 27 32Z" fill="currentColor" />
        </svg>
        <p>Charting the course…</p>
      </div>
      <WorldBoundary onFail={onReady}>
        <Suspense fallback={null}><World onReady={onReady} /></Suspense>
      </WorldBoundary>
      <Cursor />
      <Nav />
      <div className="voyage-wipe" aria-hidden="true"><ShipIcon className="voyage-wipe__ship" /></div>
      <main ref={mainRef}>
        <Hero ready={ready} />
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
