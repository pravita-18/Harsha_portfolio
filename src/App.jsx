import { useEffect, useRef } from 'react';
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

export default function App() {
  const mainRef = useRef(null);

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
      <Cursor />
      <Nav />
      <div className="voyage-wipe" aria-hidden="true"><ShipIcon className="voyage-wipe__ship" /></div>
      <main ref={mainRef}>
        <Hero />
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
