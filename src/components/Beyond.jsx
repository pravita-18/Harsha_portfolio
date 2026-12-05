import { IslandTitle } from '../world.jsx';
import { interests } from '../data.js';

export default function Beyond() {
  const words = interests.map((i) => i.title);
  return (
    <section id="beyond" className="section beyond">
      <div className="marquee" aria-hidden="true">
        <div className="marquee__row" data-drift="-25">{[...words, ...words].map((w, i) => <span key={i}>{w}<i>✦</i></span>)}</div>
        <div className="marquee__row marquee__row--alt" data-drift="20">{[...words, ...words].reverse().map((w, i) => <span key={i}>{w}<i>✦</i></span>)}</div>
      </div>

      <div className="wrap">
        <IslandTitle id="beyond" />
        <h2 className="h2" data-split>The person behind the profile.</h2>

        <ul className="interests" data-stagger>
          {interests.map((it, i) => (
            <li key={it.title} className={`interest interest--${i}`} data-hover>
              <span className="interest__n">{String(i + 1).padStart(2, '0')}</span>
              <h3>{it.title}</h3>
              <p>{it.line}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
