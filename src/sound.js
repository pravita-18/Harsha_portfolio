// Every sound is synthesised with Web Audio: no audio files to download. Off until the visitor turns it on.
let ctx = null;
let out = null;
let on = false;
let stopAmbience = null;
let noiseBuf = null;
let weather = { rain: 0, sea: 1.1 }; // set from the weather picker; starts in the forgotten mist
let rainGain = null;
let windGain = null;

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

// A gull's cry: a quick rise and a long falling "kee-ow", with a rough flutter, called one to three times.
function gull() {
  const c = audio();
  const far = c.createBiquadFilter();
  far.type = 'lowpass';
  far.frequency.value = 2400 + Math.random() * 1200; // some gulls further off than others
  far.connect(out);
  const calls = 1 + Math.floor(Math.random() * 3);
  for (let k = 0; k < calls; k++) {
    const t = c.currentTime + k * (0.32 + Math.random() * 0.1);
    const base = 1300 + Math.random() * 300;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * 1.5, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(base * 0.62, t + 0.34);
    const flutter = c.createOscillator();
    flutter.frequency.value = 26;
    const fd = c.createGain();
    fd.gain.value = 45;
    flutter.connect(fd).connect(o.frequency);
    const g = c.createGain();
    env(g, t, 0.025, 0.04, 0.3);
    o.connect(g).connect(far);
    o.start(t); flutter.start(t);
    o.stop(t + 0.4); flutter.stop(t + 0.4);
  }
}

const windLevel = () => 0.6 + 0.4 * weather.sea + 0.3 * weather.rain; // calm days are quiet, storms howl

// Rain: fast, bright noise hissing on the deck and the sea.
function rainLayer() {
  const c = audio();
  const s = c.createBufferSource();
  s.buffer = noise();
  s.loop = true;
  s.playbackRate.value = 4;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 900;
  const g = c.createGain();
  g.gain.value = 0.12 * weather.rain;
  rainGain = g;
  s.connect(f).connect(g).connect(out);
  s.start();
  return () => { s.stop(); rainGain = null; };
}

// Thunder: a crack, then a long low rumble, arriving a moment after the flash.
function thunder() {
  if (!on) return;
  const c = audio();
  const t = c.currentTime + 0.4 + Math.random() * 1.6;
  const s = c.createBufferSource();
  s.buffer = noise();
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(900, t);
  f.frequency.exponentialRampToValueAtTime(90, t + 1.2);
  const g = c.createGain();
  env(g, t, 0.9, 0.04, 3.8);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 2);
  s.stop(t + 4);
}

// Wind: noise through a band that slowly sweeps, swelling in gusts.
function wind() {
  const c = audio();
  const s = c.createBufferSource();
  s.buffer = noise();
  s.loop = true;
  s.playbackRate.value = 1.7; // brighter than the surf
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 650;
  f.Q.value = 0.9;
  const sweep = c.createOscillator();
  sweep.frequency.value = 0.07;
  const sd = c.createGain();
  sd.gain.value = 320;
  sweep.connect(sd).connect(f.frequency);
  const g = c.createGain();
  g.gain.value = 0.09 * windLevel();
  windGain = g;
  const gust = c.createOscillator();
  gust.frequency.value = 0.045;
  const gd = c.createGain();
  gd.gain.value = 0.045; // below the quietest wind level, so the gain never swings negative
  gust.connect(gd).connect(g.gain);
  s.connect(f).connect(g).connect(out);
  [s, sweep, gust].forEach((n) => n.start());
  return () => [s, sweep, gust].forEach((n) => n.stop());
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
  const stopWind = wind();
  const stopRain = rainLayer();
  const timer = setInterval(() => Math.random() < 0.6 && creak(), 5000);
  const gulls = setInterval(() => Math.random() < 0.5 && gull(), 4300);
  setTimeout(gull, 1500);
  stopAmbience = () => { s.stop(); lfo.stop(); stopWind(); stopRain(); windGain = null; clearInterval(timer); clearInterval(gulls); };
}

const supported = () => !!(window.AudioContext || window.webkitAudioContext);

export const sound = {
  get on() { return on; },
  toggle() {
    if (!supported()) return false;
    on = !on;
    if (on) { audio().resume(); startAmbience(); creak(); }
    else { stopAmbience?.(); stopAmbience = null; }
    window.dispatchEvent(new Event('soundchange'));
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
  thunder,
  setWeather(rain, sea) {
    weather = { rain, sea };
    if (!ctx) return;
    rainGain?.gain.setTargetAtTime(0.12 * rain, ctx.currentTime, 1.5);
    windGain?.gain.setTargetAtTime(0.09 * windLevel(), ctx.currentTime, 1.5);
  },
  whoosh() { if (!on) return; hiss(0, 1.1, 250, 900, 0.35, 0.7); },
};
