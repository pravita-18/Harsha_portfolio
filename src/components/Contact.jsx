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

      <footer className="footer wrap">
        <span>© {new Date().getFullYear()} {profile.name}</span>
        <span className="footer__motto">{profile.mottos[1]}</span>
        <span>{profile.location}</span>
      </footer>
    </section>
  );
}
