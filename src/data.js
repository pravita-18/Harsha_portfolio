// All editable site content lives here. Replace placeholders marked TODO.

export const profile = {
  name: 'Harshavardhan R.',
  short: 'Harsha',
  location: 'Chikkamagalur, Karnataka, India',
  traits: ['Relentless', 'Unconventional', 'Creative'],
  mottos: ["It's either everything or nothing.", 'Probabilities are never zero.'],
  // Drop your photo in /public (e.g. /public/harsha.jpg) and set '/harsha.jpg' here. Leave '' to show the placeholder.
  photo: '',
};

export const links = {
  // TODO: replace with real profile URLs
  linkedin: 'https://www.linkedin.com/in/your-profile',
  github: 'https://github.com/your-username',
  others: [
    // { label: 'X / Twitter', url: 'https://x.com/your-handle' },
    // { label: 'Resume', url: '/resume.pdf' },
  ],
};

export const stats = [
  { value: 13, label: 'Hackathons' },
  { value: 4, label: 'CTF competitions' },
  { value: 1, label: 'Internship' },
];

// Fill in real names and dates; nothing here is invented.
export const journey = [
  {
    kind: 'Internship',
    title: 'Internship experience',
    meta: 'Organisation & dates: add details',
    body: 'Hands-on time inside a real working environment, learning how things are actually built, shipped and maintained.',
  },
  {
    kind: 'Hackathons',
    title: '13 hackathons',
    meta: 'Add event names if you like',
    body: 'Thirteen rounds of building something from nothing against the clock, with teams, ideas and constraints that changed every time.',
  },
  {
    kind: 'CTF',
    title: '4 CTF competitions',
    meta: 'Add event names if you like',
    body: 'Capture-the-flag security challenges: breaking things on purpose to understand how they work.',
  },
  {
    kind: 'Workshops',
    title: 'Workshops',
    meta: 'Add topics & organisers',
    body: 'Focused sessions to pick up new tools and ways of thinking, then try them out right away.',
  },
  {
    kind: 'Sessions',
    title: 'Technical sessions',
    meta: 'Add topics & speakers',
    body: 'Talks and technical sessions that opened up areas worth digging into further.',
  },
];

// Skills, shown as items collected on the voyage; `from` is where each was picked up.
// TODO: seeded from the tech and experience already on this site; replace with your real skills.
export const skills = [
  { name: 'React', from: 'Projects' },
  { name: 'Node.js', from: 'Projects' },
  { name: 'Python', from: 'Projects' },
  { name: 'TypeScript', from: 'Projects' },
  { name: 'Web security', from: 'CTF competitions' },
  { name: 'Rapid prototyping', from: 'Hackathons' },
];

// Add a project by copying one object. Empty strings / arrays hide that field.
export const projects = [
  {
    name: 'Project One',
    description: 'A short description of what this project is.',
    problem: 'The problem this project solves.',
    features: ['Key feature one', 'Key feature two', 'Key feature three'],
    tech: ['React', 'Node.js'],
    screenshots: [], // e.g. ['/shots/p1-a.png']
    github: '',
    demo: '',
  },
  {
    name: 'Project Two',
    description: 'A short description of what this project is.',
    problem: 'The problem this project solves.',
    features: ['Key feature one', 'Key feature two'],
    tech: ['Python'],
    screenshots: [],
    github: '',
    demo: '',
  },
  {
    name: 'Project Three',
    description: 'A short description of what this project is.',
    problem: 'The problem this project solves.',
    features: ['Key feature one'],
    tech: ['TypeScript'],
    screenshots: [],
    github: '',
    demo: '',
  },
];

export const interests = [
  { title: 'Music', line: 'Always something playing. The soundtrack to most of the work.' },
  { title: 'Travelling', line: 'New places reset how you see the familiar ones.' },
  { title: 'Reading', line: "Books are the cheapest way to borrow someone else's years." },
  { title: 'New tech', line: "If it's new, it's worth taking apart to see how it ticks." },
  { title: 'One Piece', line: 'A crew chasing an impossible goal and refusing to quit. Hard not to be inspired.' },
];

// Career goals: now and someday, plus the wider aspirations.
export const goals = [
  { tag: 'Now', title: 'Secure a job and gain real industry experience.', body: "Practical work, real problems, people who know more than me. That's the next step." },
  { tag: 'Someday', title: 'Know enough, and be independent enough, to build something of my own.', body: 'Not a deadline. A place the knowledge and experience should eventually lead.' },
];

export const aspirations = [
  'Become independent',
  'Become capable',
  'Explore different career paths',
  'Gain experience through challenging opportunities',
  'Keep learning and growing',
];

export const opportunities = [
  'Internships across different fields',
  'Onsite opportunities',
  'Challenging environments',
  'Hands-on industry experience',
  'Hackathons & competitions',
  'Collaborations & networking',
];
