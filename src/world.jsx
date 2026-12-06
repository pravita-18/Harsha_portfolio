import { profile, journey, skills, stats, projects, goals, aspirations } from './data.js';

// Theme layer only: each section of the page is a stop on the voyage. The content itself
// stays in data.js and the section components.
export const islands = [
  { id: 'home', name: 'The Open Sea', was: 'Home' },
  { id: 'landfall', name: 'The Forgotten Isle', was: 'Landfall' },
  { id: 'about', name: 'Island of Origins', was: '01 / About me' },
  { id: 'journey', name: 'Island of Achievements', was: '02 / Experience & journey' },
  { id: 'projects', name: 'Island of Discoveries', was: '03 / Projects' },
  { id: 'goals', name: 'Island of Dreams', was: '04 / Career & goals' },
  { id: 'beyond', name: 'Lantern Cove', was: '05 / Beyond technology' },
  { id: 'opportunities', name: 'Uncharted Waters', was: '06 / Open to' },
  { id: 'contact', name: 'Final Destination', was: '07 / Contact' },
];

const learning = journey.filter((j) => j.kind === 'Workshops' || j.kind === 'Sessions');

// The seven islands the ship can sail to. at: position in the 3D sea relative to where the ship starts
// (x right, z away from the viewer); r: how far off the ship anchors; L / P: chart positions (landscape /
// portrait); top: height of a tall island, so the camera looks up to its summit; go: the part of the page "Explore the island" opens. Every word shown comes from data.js
// or the section it points to.
export const isles = [
  {
    id: 'origins', name: 'Island of Origins', purpose: 'About me', go: '#about', at: [-30, -34], r: 16, L: [305, 373], P: [174, 541],
    intro: `${profile.name}, from ${profile.location}.`, items: profile.traits, quote: profile.mottos[0],
  },
  {
    id: 'knowledge', name: 'Island of Knowledge', purpose: 'Learning', go: '#journey .timeline', at: [40, -54], r: 15, L: [760, 263], P: [468, 371],
    intro: learning.map((j) => j.body).join(' '), items: learning.map((j) => j.title),
  },
  {
    id: 'abilities', name: 'Island of Abilities', purpose: 'Skills', go: '.haul', at: [-56, -60], r: 17, L: [136, 230], P: [118, 320],
    intro: 'Collected along the way.', items: skills.map((s) => s.name),
  },
  {
    id: 'discoveries', name: 'Island of Discoveries', purpose: 'Projects', go: '#projects', at: [16, -20], r: 12, L: [604, 450], P: [367, 660],
    intro: "Things I've built and broken.", items: projects.map((p) => p.name),
  },
  {
    id: 'achievements', name: 'Island of Achievements', purpose: 'Achievements', go: '.stats', at: [10, -84], r: 18, top: 30, L: [565, 98], P: [342, 116],
    intro: 'Learning by showing up, again and again.', items: stats.map((s) => `${s.value} ${s.label}`),
  },
  {
    id: 'dreams', name: 'Island of Dreams', purpose: 'Goals & ambitions', go: '#goals', at: [54, -16], r: 12, top: 26, L: [851, 472], P: [478, 694],
    intro: goals.map((g) => g.title).join(' '), items: aspirations,
  },
  {
    id: 'final', name: 'Final Destination', purpose: 'Contact', go: '#contact', at: [-46, -14], r: 19, L: [201, 483], P: [107, 711],
    intro: 'Got something worth exploring?', quote: profile.mottos[0],
  },
];

// Where the ship starts on the chart, and the sea lanes drawn between neighbouring islands.
export const START = { L: [500, 560], P: [300, 830] };
export const lanes = [
  ['start', 'origins'], ['start', 'discoveries'], ['start', 'final'], ['origins', 'final'], ['origins', 'abilities'],
  ['origins', 'discoveries'], ['discoveries', 'knowledge'], ['discoveries', 'dreams'], ['knowledge', 'dreams'],
  ['knowledge', 'achievements'], ['achievements', 'abilities'],
];

export const hasWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
};

export const isle = (id) => islands.find((i) => i.id === id);
export const exploreIsle = (id) => isles.find((i) => i.id === id);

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
