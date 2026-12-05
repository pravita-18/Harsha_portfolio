// Theme layer only: each island is a new name for an existing section. The content itself
// stays in data.js and the section components. L / P are map positions (landscape / portrait chart).
export const islands = [
  { id: 'home', name: 'The Open Sea', was: 'Home', L: [90, 540], P: [110, 830] },
  { id: 'about', name: "Captain's Log", was: '01 / About me', L: [215, 375], P: [420, 715] },
  { id: 'journey', name: 'Guild Harbour', was: '02 / Experience & journey', L: [370, 195], P: [160, 590] },
  { id: 'projects', name: 'Treasure Island', was: '03 / Projects', L: [545, 340], P: [430, 470] },
  { id: 'goals', name: 'Horizon Point', was: '04 / Career & goals', L: [700, 145], P: [165, 350] },
  { id: 'beyond', name: 'Lantern Cove', was: '05 / Beyond technology', L: [850, 290], P: [445, 240] },
  { id: 'opportunities', name: 'Uncharted Waters', was: '06 / Open to', L: [690, 475], P: [175, 140] },
  { id: 'contact', name: 'Final Destination', was: '07 / Contact', L: [905, 520], P: [440, 60] },
];

export const isle = (id) => islands.find((i) => i.id === id);

export function IslandTitle({ id, reveal = true }) {
  const i = isle(id);
  return (
    <p className="eyebrow island-tag" data-reveal={reveal || undefined}>
      <span className="island-tag__name">{i.name}</span>
      <span className="island-tag__was">{i.was}</span>
    </p>
  );
}

export function ShipIcon({ className, style }) {
  return (
    <svg className={className} style={style} viewBox="0 0 64 48" aria-hidden="true" fill="currentColor">
      <path d="M36 1.5 43 3.4 36 5.2Z" />
      <path d="M20 6v25M36 2v29M50 10v21M57 31l6-7" stroke="currentColor" strokeWidth="1.4" fill="none" />
      <path opacity=".9" d="M14 8q6 4 12 0v10q-6 3-12 0ZM13 20q7 4 14 0v9q-7 2-14 0ZM29 5q7 4 14 0v10q-7 3-14 0ZM28 17q8 4 16 0v11q-8 2-16 0ZM45 12q5 3 10 0v14q-5 2-10 0Z" />
      <path d="M3 30h58l-7 11q-21 3-42 0Z" />
    </svg>
  );
}
