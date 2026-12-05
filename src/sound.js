// Every sound is synthesised with Web Audio: no audio files to download. Off until the visitor turns it on.
let ctx = null;
let out = null;
let on = false;
let stopAmbience = null;
let noiseBuf = null;

const audio = () => {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : on && ctx.resume()));
  }
  return ctx;
};

// Brown noise: the base for surf, wind and creaking wood.
const noise = () => {
  if (noiseBuf) return noiseBuf;
  const c = audio();
  noiseBuf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    d[i] = last * 3.5;
  }
  return noiseBuf;
};

const env = (g, t, peak, attack, decay) => {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

function tone(freq, start, dur, type = 'sine', peak = 0.12) {
  const c = audio();
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  env(g, t, peak, 0.01, dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function hiss(start, dur, from, to, peak, q) {
  const c = audio();
  const t = c.currentTime + start;
  const s = c.createBufferSource();
  s.buffer = noise();
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  env(g, t, peak, dur * 0.4, dur * 0.6);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 2);
  s.stop(t + dur + 0.05);
}

// Timber under strain: a gliding sawtooth squeezed through a narrow band.
function creak() {
  const c = audio();
  const t = c.currentTime;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(70 + Math.random() * 40, t);
  o.frequency.linearRampToValueAtTime(110 + Math.random() * 60, t + 0.7);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 600;
  f.Q.value = 6;
  const g = c.createGain();
  env(g, t, 0.05, 0.15, 0.6);
  o.connect(f).connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.9);
}

function startAmbience() {
  const c = audio();
  const s = c.createBufferSource();
  s.buffer = noise();
  s.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  const g = c.createGain();
  g.gain.value = 0.22;
  // A slow LFO on the gain turns steady noise into waves rolling in and out.
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.11;
  const depth = c.createGain();
  depth.gain.value = 0.14;
  lfo.connect(depth).connect(g.gain);
  s.connect(f).connect(g).connect(out);
  s.start();
  lfo.start();
  const timer = setInterval(() => Math.random() < 0.6 && creak(), 5000);
  stopAmbience = () => { s.stop(); lfo.stop(); clearInterval(timer); };
}

const supported = () => !!(window.AudioContext || window.webkitAudioContext);

export const sound = {
  get on() { return on; },
  toggle() {
    if (!supported()) return false;
    on = !on;
    if (on) { audio().resume(); startAmbience(); creak(); }
    else { stopAmbience?.(); stopAmbience = null; }
    return on;
  },
  tick() { if (!on) return; tone(1900, 0, 0.04, 'square', 0.035); tone(1250, 0.05, 0.05, 'square', 0.03); },
  chime() { if (!on) return; tone(659, 0, 0.9); tone(988, 0.12, 1.1, 'sine', 0.1); },
  fanfare() { if (!on) return; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 1.2, 'triangle', 0.09)); },
  chest() {
    if (!on) return;
    hiss(0, 0.5, 300, 1400, 0.25, 4);
    [1319, 1568, 2093, 2637].forEach((f, i) => tone(f, 0.35 + i * 0.07, 0.8, 'sine', 0.05));
  },
  whoosh() { if (!on) return; hiss(0, 1.1, 250, 900, 0.35, 0.7); },
};
