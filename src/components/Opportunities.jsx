import { IslandTitle } from '../world.jsx';
import { opportunities } from '../data.js';

export default function Opportunities() {
  return (
    <section id="opportunities" className="section opps">
      <div className="wrap opps__grid">
        <div>
          <IslandTitle id="opportunities" />
          <h2 className="h2" data-split>Real problems over safe ones.</h2>
          <p className="muted" data-reveal>
            I learn fastest when the stakes are real. If it's hands-on, a bit uncomfortable and teaches
            me something, I'm interested, whatever the field.
          </p>
        </div>
        <ul className="opps__list" data-stagger>
          {opportunities.map((o) => (
            <li key={o}><span className="opps__mark" aria-hidden="true" />{o}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
