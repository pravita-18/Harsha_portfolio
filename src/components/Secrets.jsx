import { useEffect, useRef, useState } from 'react';
import { profile } from '../data.js';
import { sound } from '../sound.js';

// Three hidden discoveries, each hinting at the next. Found by:
//   bottle: clicking the message in a bottle drifting in Lantern Cove (Beyond.jsx)
//   word:   typing the secret word anywhere on the page
//   bell:   clicking the ship three times (World.jsx)
// Any of them is announced with a window 'secret' event; this component keeps the tally and shows the note.
const WORD = 'treasure';
const NOTES = {
  bottle: {
    title: 'A message in a bottle',
    text: `“${profile.mottos[1]}” Scrawled underneath, in a hurried hand: whisper “${WORD}” and the sea may answer.`,
  },
  word: {
    title: 'The sea answers',
    text: 'Not every treasure sits in a chest. Some of it is just the next thing worth learning. They say the ship’s bell rings for anyone who knocks three times.',
  },
  bell: {
    title: 'The ship’s bell',
    text: `The crew is ${profile.traits.join(', ').toLowerCase()}. Their one rule: “${profile.mottos[0]}”`,
  },
};
const TOTAL = Object.keys(NOTES).length;

export default function Secrets() {
  const [found, setFound] = useState(() => new Set());
  const [note, setNote] = useState(null);
  const typed = useRef('');

  useEffect(() => {
    const onSecret = (e) => {
      const id = e.detail;
      if (!NOTES[id]) return;
      setFound((prev) => {
        const next = new Set(prev).add(id);
        setNote({ id, count: next.size });
        return next;
      });
      sound.chime();
    };
    // Typing anywhere (but not into a field) spells out the secret word.
    const onKey = (e) => {
      if (e.key.length !== 1 || e.target.closest?.('input, textarea, [contenteditable]')) return;
      typed.current = (typed.current + e.key.toLowerCase()).slice(-WORD.length);
      if (typed.current === WORD) window.dispatchEvent(new CustomEvent('secret', { detail: 'word' }));
    };
    window.addEventListener('secret', onSecret);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('secret', onSecret);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), 11000);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <div className="secret-region" aria-live="polite">
      {note && (
        <aside key={`${note.id}-${note.count}`} className="secret">
          <p className="secret__kicker">Secret {note.count} of {TOTAL} discovered</p>
          <h2 className="secret__title">{NOTES[note.id].title}</h2>
          <p className="secret__text">{NOTES[note.id].text}</p>
          {found.size === TOTAL && <p className="secret__all">Every secret found. You’d make a fine explorer.</p>}
          <button className="secret__close" onClick={() => setNote(null)} aria-label="Close note">×</button>
        </aside>
      )}
    </div>
  );
}
