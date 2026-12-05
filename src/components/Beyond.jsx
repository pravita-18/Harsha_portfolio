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

      {/* Secret: a message in a bottle drifting past the cove. */}
      <button
        className="bottle"
        data-hover
        aria-label="A bottle drifts past. Open the message inside"
        onClick={() => window.dispatchEvent(new CustomEvent('secret', { detail: 'bottle' }))}
      >
        <svg viewBox="0 0 40 90" aria-hidden="true">
          <path className="bottle__glass" d="M15 4h10v16c0 4 9 8 9 20v40a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V40c0-12 9-16 9-20Z" />
          <rect className="bottle__cork" x="14" y="0" width="12" height="9" rx="2" />
          <rect className="bottle__scroll" x="13" y="44" width="14" height="30" rx="2" transform="rotate(-8 20 59)" />
        </svg>
      </button>
    </section>
  );
}
