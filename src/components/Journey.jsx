import { IslandTitle } from '../world.jsx';
import { journey, stats } from '../data.js';

export default function Journey() {
  return (
    <section id="journey" className="section journey">
      <div className="wrap">
        <IslandTitle id="journey" />
        <h2 className="h2" data-split>Learning by showing up, again and again.</h2>

        <dl className="stats" data-stagger>
          {stats.map((s) => (
            <div key={s.label} className="stat">
              <dt>{s.label}</dt>
              <dd><span data-count={s.value}>{s.value}</span></dd>
            </div>
          ))}
        </dl>

        <ol className="timeline" data-draw>
          {journey.map((j, i) => (
            <li key={j.title} className="timeline__item" data-reveal>
              <span className="timeline__dot" aria-hidden="true" />
              <details className="tcard">
                <summary>
                  <span className="tcard__kind">{String(i + 1).padStart(2, '0')} · {j.kind}</span>
                  <span className="tcard__title">{j.title}</span>
                  <span className="tcard__plus" aria-hidden="true" />
                </summary>
                <div className="tcard__body">
                  <p>{j.body}</p>
                  {j.meta && <p className="tcard__meta">{j.meta}</p>}
                </div>
              </details>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
