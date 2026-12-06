import { IslandTitle } from '../world.jsx';

// The Forgotten Isle: a tall, quiet stretch of page; the island itself is drawn in World.jsx, and draws nearer as this scrolls.
export default function Landfall() {
  return (
    <section id="landfall" className="section landfall">
      <div className="wrap landfall__text">
        <IslandTitle id="landfall" />
        <h2 className="h2" data-split>Land, where no chart said there would be any.</h2>
        <p className="lead muted" data-reveal>
          Past the last of the dark water, cliffs rise out of the mist: a forest nobody has named,
          a temple the jungle is taking back, a waterfall you hear long before you see it.
        </p>
      </div>
    </section>
  );
}
