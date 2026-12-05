import { IslandTitle } from '../world.jsx';
const aspirations = [
  'Become independent',
  'Become capable',
  'Explore different career paths',
  'Gain experience through challenging opportunities',
  'Keep learning and growing',
];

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
          <article className="goal">
            <span className="goal__tag">Now</span>
            <h3>Secure a job and gain real industry experience.</h3>
            <p>Practical work, real problems, people who know more than me. That's the next step.</p>
          </article>
          <article className="goal goal--far">
            <span className="goal__tag">Someday</span>
            <h3>Know enough, and be independent enough, to build something of my own.</h3>
            <p>Not a deadline. A place the knowledge and experience should eventually lead.</p>
          </article>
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
