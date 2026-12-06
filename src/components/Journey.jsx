import { IslandTitle } from '../world.jsx';
import { journey, skills, stats } from '../data.js';

// Relic glyphs cycled across the collected items (decorative).
const relics = [
  <path key="gem" d="M8 14 16 6h16l8 8-16 22Z M8 14h32 M20 6l-4 8 8 22 8-22-4-8" />,
  <g key="key"><circle cx="15" cy="16" r="7" /><path d="M20 21 38 39 M31 32l4-4 M35 36l3-3" /></g>,
  <g key="compass"><circle cx="24" cy="24" r="16" /><path d="m24 11 4 13-4 13-4-13Z" /></g>,
  <g key="scroll"><path d="M12 10h22a4 4 0 0 1 0 8H16v18a4 4 0 0 1-8 0V14a4 4 0 0 1 4-4Z M18 24h12 M18 30h10" /></g>,
];

const LEARNING = new Set(['Workshops', 'Sessions']);

// part: show one piece only (the expedition splits this section across islands): learning | experience | skills.
export default function Journey({ part }) {
  const all = !part;
  const entries = journey.filter((j) => all || (part === 'learning') === LEARNING.has(j.kind));
  return (
    <section id="journey" className="section journey">
      <div className="wrap">
        <IslandTitle id="journey" />
        {(all || part === 'experience') && <h2 className="h2" data-split>Learning by showing up, again and again.</h2>}

        {(all || part === 'experience') && (
        <dl className="stats" data-stagger>
          {stats.map((s) => (
            <div key={s.label} className="stat">
              <dt>{s.label}</dt>
              <dd><span data-count={s.value}>{s.value}</span></dd>
            </div>
          ))}
        </dl>
        )}

        {part !== 'skills' && (
        <ol className="timeline" data-draw>
          {entries.map((j, i) => (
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
        )}

        {(all || part === 'skills') && (
        <div className="haul">
          <div className="haul__head">
            <h3 className="haul__title" data-reveal>Collected along the way</h3>
            <p className="haul__count" aria-hidden="true"><span data-collected>{skills.length}</span> / {skills.length} items</p>
          </div>
          <ul className="haul__items" data-collect>
            {skills.map((s, i) => (
              <li key={s.name} className="relic" data-hover>
                <div className="relic__card">
                  <svg className="relic__icon" viewBox="0 0 48 48" aria-hidden="true">{relics[i % relics.length]}</svg>
                  <span className="relic__name">{s.name}</span>
                  <span className="relic__from">Found at {s.from}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
        )}
      </div>
    </section>
  );
}
