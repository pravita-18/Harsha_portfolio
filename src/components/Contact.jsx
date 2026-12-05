import { IslandTitle } from '../world.jsx';
import { links, profile } from '../data.js';

export default function Contact() {
  const all = [
    { label: 'LinkedIn', url: links.linkedin },
    { label: 'GitHub', url: links.github },
    ...links.others,
  ];

  return (
    <section id="contact" className="section contact">
      <div className="wrap">
        <IslandTitle id="contact" />
        <h2 className="contact__big" data-split>Got something worth exploring?</h2>
        <p className="lead muted" data-reveal>
          An internship, a hackathon team, a collaboration or just an interesting idea. Reach out
          on any of these.
        </p>

        <ul className="contact__links" data-stagger>
          {all.map((l) => (
            <li key={l.label}>
              <a href={l.url} target="_blank" rel="noreferrer">
                <span>{l.label}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ul>
      </div>

      {/* Epilogue: the scroll room where night turns to dawn in the 3D world behind. */}
      <div className="finale wrap">
        <p className="finale__kicker" data-reveal>Final destination reached</p>
        <p className="finale__line" data-split>The map ends here. The voyage doesn't.</p>
        <p className="finale__motto" data-reveal>{profile.mottos[0]}</p>
        <p className="finale__hint" data-reveal>Three secrets hide somewhere on this voyage.</p>
      </div>

      <footer className="footer wrap">
        <span>© {new Date().getFullYear()} {profile.name}</span>
        <span className="footer__motto">{profile.mottos[1]}</span>
        <span>{profile.location}</span>
      </footer>
    </section>
  );
}
