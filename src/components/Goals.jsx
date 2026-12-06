import { IslandTitle } from '../world.jsx';
import { goals, aspirations } from '../data.js';

export default function Goals() {
  return (
    <section id="goals" className="section goals">
      <div className="wrap">
        <IslandTitle id="goals" />
        <h2 className="h2" data-split>No fixed map. Just a direction.</h2>
        <p className="lead muted" data-reveal>
          I want to explore the technology industry properly: get my hands dirty, see how real teams
          work, and let that experience point me toward a niche worth going deep on.
        </p>

        <div className="goals__grid" data-stagger>
          {goals.map((g, i) => (
            <article key={g.tag} className={`goal ${i ? 'goal--far' : ''}`}>
              <span className="goal__tag">{g.tag}</span>
              <h3>{g.title}</h3>
              <p>{g.body}</p>
            </article>
          ))}
        </div>

        <ol className="paths" data-stagger>
          {aspirations.map((a, i) => (
            <li key={a}>
              <span className="paths__i">{String(i + 1).padStart(2, '0')}</span>
              <span>{a}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
