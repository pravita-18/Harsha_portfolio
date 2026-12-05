import { IslandTitle } from '../world.jsx';
import { profile } from '../data.js';

const mindset = [
  ['Relentless', 'Once something has my attention, I keep going until it works or I truly understand why it doesn\'t.'],
  ['Unconventional', 'The obvious route is one option. I like checking the ones nobody tried yet.'],
  ['Creative', 'Building is a way of thinking out loud. Every project is a small experiment.'],
  ['Determined', 'A little stubborn, honestly. Useful when the problem is hard and the clock is running.'],
];

export default function About() {
  return (
    <section id="about" className="section about">
      <div className="wrap">
        <IslandTitle id="about" />

        <div className="about__grid">
          <figure className="portrait" data-reveal>
            <div className="portrait__frame">
              {profile.photo ? (
                <img src={profile.photo} alt={`Portrait of ${profile.name}`} loading="lazy" />
              ) : (
                <div className="portrait__empty">
                  <span>H</span>
                  <small>Add your photo in <code>src/data.js</code></small>
                </div>
              )}
            </div>
            <i className="portrait__shape portrait__shape--a" data-parallax="-30" aria-hidden="true" />
            <i className="portrait__shape portrait__shape--b" data-parallax="25" aria-hidden="true" />
            <figcaption>
              <span>{profile.name}</span>
              <span>{profile.location}</span>
            </figcaption>
          </figure>

          <div className="about__text">
            <h2 className="h2" data-split>Curious by default. Stubborn when it counts.</h2>
            <p className="lead" data-scrub-words>
              I'm Harsha. When I care about something I go all in, and I'm convinced there's always
              something new to learn around the next corner. I don't have everything figured out, and
              that's the fun part: I'd rather explore, experiment, break things and grow than stick to
              a path someone else drew.
            </p>
            <p className="muted" data-reveal>
              Outside of code you'll find me with music on, planning the next trip, buried in a book,
              poking at whatever new technology just dropped, or catching up on One Piece, a story about
              chasing something everyone says is impossible. It's one of my biggest sources of inspiration.
            </p>

            <blockquote className="mottos" data-stagger>
              {profile.mottos.map((m) => <p key={m}>“{m}”</p>)}
            </blockquote>
          </div>
        </div>

        <ul className="mindset" data-stagger>
          {mindset.map(([t, d], i) => (
            <li key={t} className="mindset__item" data-hover>
              <span className="mindset__num">0{i + 1}</span>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
