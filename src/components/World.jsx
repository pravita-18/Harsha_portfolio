import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createWorld, C, WEATHER, HEADING } from './worldScene.js';
import { islands, isles, exploreIsle, hasWebGL } from '../world.jsx';
import { gsap, reducedMotion } from '../motion.js';
import { sound } from '../sound.js';
import ForgottenIsle, { BOW } from './ForgottenIsle.jsx';

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const deg = THREE.MathUtils.degToRad;

// Where each destination sits, relative to the ship.
const AT = Object.fromEntries(isles.map((i) => [i.id, [i.at[0], 0, i.at[1]]]));
const LANTERNS = [-14, 0, -18];

// One camera shot per island (same order as islands in world.jsx), relative to the ship:
// az = angle around it (0 = toward the viewer), d = distance, h = height, at = point looked at,
// pan = slide the ship toward the right of the frame so text on the left stays readable,
// exp = exposure, fog = fog bank, dawn = night-to-sunrise.
const SHOTS = {
  home: { az: -17, d: 17.5, h: 1.7, at: [0, 5.2, -4], pan: 2.9, exp: 1.15 }, // low, looking up: the ship towers
  landfall: { az: 120, d: 34, h: 13, at: [-50, 26, 22], pan: 8, exp: 1.3 }, // high behind the stern, clear of the nearby islands: the Forgotten Isle dead ahead
  about: { az: 38, d: 22, h: 8.5, at: [0, 6.8, 0], pan: -5, exp: 0.95 },
  journey: { az: 55, d: 24, h: 5, at: [-18, 4, -22], pan: 0, exp: 0.99 },
  projects: { az: -35, d: 20, h: 7, at: [12, -2.5, -16], pan: 0, exp: 0.99 }, // look low so the island clears the cards
  goals: { az: 8, d: 13, h: 1.8, at: [6, 7, -40], pan: 0, exp: 1.03 },
  beyond: { az: 15, d: 15, h: 2.6, at: [-10, 7, -16], pan: 0, exp: 0.91 },
  opportunities: { az: -70, d: 21, h: 1.4, at: [0, 3, 0], pan: 5, exp: 0.76, fog: 1 },
  contact: { az: -8, d: 33, h: 12, at: [-1, 2.5, -30], pan: 0, exp: 1.1, dawn: 1 },
};
const shots = islands.map((i) => ({ fog: 0, dawn: 0, ...SHOTS[i.id] }));

// Continuous scroll position in "destinations": 0 = hero, 1 = about ... last = page bottom.
// Read from layout each frame, so it stays right across the pinned projects section and resizes.
export function readStage(els, vh = window.innerHeight) {
  const ref = vh / 2;
  const last = els.length - 1;
  for (let i = last; i >= 0; i--) {
    const r = els[i].getBoundingClientRect();
    if (r.top > ref && i > 0) continue;
    const p = clamp01((ref - r.top) / r.height);
    if (i === 0) return Math.max(0, p - 0.5);
    if (i === last) return last - 0.5 + 0.5 * Math.min(1, p / Math.max((r.height - ref) / r.height, 0.01));
    return i - 0.5 + p;
  }
  return 0;
}

// Shared between the camera rig and the destinations, written once per frame.
const voyage = { stage: 0, intro: 0, glow: 0, hover: false, hoverChest: false };

// Exploring the seven islands: the ship leaves its place in the scroll story and really sails.
// mode: off (scroll story) | sail | island. x, z, heading: the ship (world units). mapOpen: chart showing.
const sail = { mode: 'off', x: 0, z: 0, heading: HEADING, dest: null, t: 0, dur: 1, p0: null, p1: null, p2: null, mapOpen: false };

const V2 = THREE.Vector2;
const bez = (p0, p1, p2, t, out) => out.set(
  (1 - t) ** 2 * p0.x + 2 * t * (1 - t) * p1.x + t * t * p2.x,
  (1 - t) ** 2 * p0.y + 2 * t * (1 - t) * p1.y + t * t * p2.y,
);

// A route from the ship to the anchorage off an island (on the side facing where the voyage began,
// so a dock or beach always greets the ship): a gentle arc, bent further out if it would cross
// another island. Positions are world x / z; home is where the ship starts.
export function planRoute(from, dest, home) {
  const centre = (i) => new V2(home.x + i.at[0], home.z + i.at[1]);
  const I = centre(dest);
  const toHome = new V2(home.x, home.z).sub(I);
  if (toHome.lengthSq() < 1e-6) toHome.set(0, 1);
  const p0 = new V2(from.x, from.z);
  const p2 = I.clone().addScaledVector(toHome.normalize(), dest.r);
  const L = p0.distanceTo(p2);
  const perp = new V2(-(p2.y - p0.y), p2.x - p0.x).normalize();
  const mid = p0.clone().lerp(p2, 0.5);
  // Islands in the way: every other one, except the one the ship is leaving.
  const rocks = isles.filter((i) => i !== dest && centre(i).distanceTo(p0) > i.r + 1).map((i) => ({ c: centre(i), r: i.r * 0.8 }));
  const pt = new V2();
  const clear = (p1) => {
    for (let k = 1; k < 24; k++) if (rocks.some((o) => bez(p0, p1, p2, k / 24, pt).distanceTo(o.c) < o.r)) return false;
    return true;
  };
  let p1 = mid.clone().addScaledVector(perp, L * 0.15);
  for (const off of [0.15, -0.15, 0.45, -0.45, 0.8, -0.8]) {
    const c = mid.clone().addScaledVector(perp, L * off);
    if (clear(c)) { p1 = c; break; }
  }
  return { p0, p1, p2, dur: THREE.MathUtils.clamp(L / 4.5, 7, 18) };
}
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// The Forgotten Isle draws nearer through its stage (approach), and the sky turns to moonlit night round it (mystic).
const uApproach = { value: 0 };

// The expedition (the default experience): phase ocean | voyage | sea | sailing | island, set by 'trip' events from
// Expedition.jsx. It opens far out on the empty sea; the crossing (uTrip 0..1) sails the ship in to the seven islands,
// then the chart and the island labels send it on (the same sailing as the classic page's explore mode).
const trip = { phase: 'ocean' };
const uTrip = { value: 0 };
const CROSSING = 300; // how far out the voyage begins, on the open-sea side of the islands
const INBOUND = Math.PI / 2; // heading on the crossing: bow toward the islands
const crossAt = { x: 0, z: 0 };
const mysticAt = (stage) => clamp01(1.4 - Math.abs(stage - stageOf('landfall')) * 1.6);
const near = (i, spread = 1.1) => clamp01(1 - Math.abs(voyage.stage - i) / spread);
const stageOf = (id) => islands.findIndex((i) => i.id === id);

function Voyage({ still, small, onReady, scrim, entered, experience }) {
  const { scene, gl, size, invalidate } = useThree();
  // The scattered archipelago keeps clear of the seven islands (placed around the wide-screen ship spot).
  const world = useMemo(() => createWorld(scene, {
    small, pixelRatio: gl.getPixelRatio(), clear: [
      ...isles.map((i) => [4.6 + i.at[0], i.at[1], i.r + 14]),
      ...[70, 130, 190, 250, 310, 370].map((d) => [4.6 + BOW.x * d, BOW.y * d, 80]), // the Forgotten Isle's approach
    ],
  }), [scene, gl, small]);
  useEffect(() => () => world.dispose(), [world]);

  const els = useRef([]);
  const fired = useRef(false);
  const t = useRef(still ? 4 : 0);
  const pointer = useRef({ x: 0, y: 0 });
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), right: new THREE.Vector3() }), []);

  useEffect(() => {
    els.current = islands.map((i) => document.getElementById(i.id)).filter(Boolean);
    if (!still) return;
    // Reduced motion: no animation loop, just a fresh still frame whenever the page scrolls.
    window.addEventListener('scroll', invalidate, { passive: true });
    return () => window.removeEventListener('scroll', invalidate);
  }, [still, invalidate]);

  // The sea rises out of darkness only once the visitor crosses the gate.
  useEffect(() => {
    if (!entered) return undefined;
    if (still) { voyage.intro = 1; invalidate(); return undefined; }
    // Opening shot: a long, slow pull-in from far out over the open sea to the ship.
    const tw = gsap.to(voyage, { intro: 1, duration: 7, ease: 'power2.inOut', delay: 0.2 });
    return () => tw.kill();
  }, [entered, still, invalidate]);

  // Any secret found makes the ship's lanterns flare; the glow then settles back by itself.
  useEffect(() => {
    const flare = () => { voyage.glow = 3; invalidate(); };
    window.addEventListener('secret', flare);
    return () => window.removeEventListener('secret', flare);
  }, [invalidate]);
  const bell = useRef(0);

  // The weather picked in the nav; the scene eases into it.
  const weather = useRef(experience ? 'night' : 'tropical');
  const snapped = useRef(false); // the first frame takes the weather at once, not easing in from the default
  useEffect(() => {
    const pick = (e) => {
      weather.current = e.detail;
      const w = WEATHER[e.detail] || WEATHER.tropical;
      sound.setWeather(w.rain, w.sea);
      invalidate();
    };
    window.addEventListener('weather', pick);
    return () => window.removeEventListener('weather', pick);
  }, [invalidate]);

  // Drag on open water (not on text or controls) to look around; the view eases back on release.
  // Touch only takes sideways drags, so vertical swipes still scroll the page.
  const drag = useRef({ on: false, moved: false, x: 0, y: 0, touch: false, yaw: 0, lift: 0 });
  useEffect(() => {
    if (still) return undefined;
    const d = drag.current;
    const busy = (el) => el.closest?.('a, button, input, select, textarea, label, summary, dialog, p, h1, h2, h3, h4, li, img, figure, [role="dialog"]');
    const down = (e) => {
      d.moved = false;
      if (e.button > 0 || busy(e.target)) return;
      Object.assign(d, { on: true, moved: false, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' });
      document.documentElement.classList.add('is-looking');
    };
    const move = (e) => {
      if (!d.on) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.x = e.clientX; d.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
      if (d.touch && Math.abs(dy) > Math.abs(dx)) return;
      d.yaw = THREE.MathUtils.clamp(d.yaw - dx * 0.004, -0.6, 0.6);
      if (!d.touch) d.lift = THREE.MathUtils.clamp(d.lift + dy * 0.012, -1.2, 3);
    };
    const up = () => { d.on = false; document.documentElement.classList.remove('is-looking'); };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      up();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [still]);

  const wide = size.width >= 1100, mid = size.width >= 768;
  const ship = wide ? { x: 4.6, z: 0 } : mid ? { x: 2.4, z: -2 } : { x: 0.4, z: -6 };
  const panK = wide ? 1 : mid ? 0.6 : 0;
  const distK = mid ? 1 : 1.3;

  // Exploration events from the chart and the island card.
  useEffect(() => {
    const go = (e) => {
      const dest = exploreIsle(e.detail);
      if (!dest) return;
      if (sail.mode === 'off' && !experience) Object.assign(sail, { x: ship.x, z: ship.z, heading: HEADING });
      Object.assign(sail, { mode: 'sail', dest, t: still ? 1 : 0, ...planRoute(sail, dest, ship) });
      invalidate();
    };
    const exit = () => { sail.mode = 'off'; invalidate(); };
    const map = (e) => { sail.mapOpen = e.detail; invalidate(); };
    window.addEventListener('explore-go', go);
    window.addEventListener('explore-exit', exit);
    window.addEventListener('explore-map', map);
    return () => {
      window.removeEventListener('explore-go', go);
      window.removeEventListener('explore-exit', exit);
      window.removeEventListener('explore-map', map);
    };
  }, [ship.x, ship.z, still, invalidate, experience]);
  // Expedition events: setting sail runs the crossing; asking for the open sea mid-crossing skips to its end.
  useEffect(() => {
    if (!experience) return undefined;
    let tw = null;
    const arrive = () => {
      Object.assign(sail, { x: ship.x, z: ship.z, heading: INBOUND }); // anchored among the islands, ready to sail on
      trip.phase = 'sea';
      invalidate();
      window.dispatchEvent(new Event('trip-arrived'));
    };
    const on = (e) => {
      const { phase } = e.detail;
      if (phase === 'voyage') {
        if (still) { uTrip.value = 1; queueMicrotask(arrive); } else tw = gsap.to(uTrip, { value: 1, duration: 32, ease: 'none', onComplete: arrive });
      }
      if (phase === 'sea' && tw?.isActive()) tw.progress(1);
      trip.phase = phase;
      invalidate();
    };
    window.addEventListener('trip', on);
    return () => { window.removeEventListener('trip', on); tw?.kill(); };
  }, [experience, still, invalidate, ship.x, ship.z]);

  const camPos = useMemo(() => new THREE.Vector3(), []);
  const camLook = useMemo(() => new THREE.Vector3(), []);
  const want = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), f: new THREE.Vector3(), s: new THREE.Vector3(), u: new THREE.Vector3(), p: new V2() }), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05); // clamp so returning to the tab doesn't jump
    if (!still) { t.current += dt; uLife.value += dt; }
    // The pointer, eased: the camera drifts with it and the ship steers after it.
    if (!still) {
      pointer.current.x += (state.pointer.x - pointer.current.x) * 0.04;
      pointer.current.y += (state.pointer.y - pointer.current.y) * 0.04;
    }
    uDay.value += ((DAY.has(weather.current) ? 1 : 0) - uDay.value) * (still ? 1 : Math.min(1, dt * 0.8));

    if (!fired.current) {
      fired.current = true;
      queueMicrotask(onReady);
    }

    if (experience) {
      if (trip.phase === 'sailing' || trip.phase === 'island') exploreFrame(state.camera, dt);
      else expeditionFrame(state.camera, dt);
      return;
    }
    if (sail.mode !== 'off') {
      exploreFrame(state.camera, dt);
      return;
    }

    // Camera follows the scroll, damped; a big jump (map travel behind the fog wipe) cuts instead.
    const target = els.current.length === islands.length ? readStage(els.current) : 0;
    const gap = target - voyage.stage;
    voyage.stage = still || Math.abs(gap) > 1.2 ? target : voyage.stage + gap * (1 - Math.exp(-dt * 2.6));

    const i0 = Math.min(Math.floor(voyage.stage), shots.length - 1);
    const i1 = Math.min(i0 + 1, shots.length - 1);
    const f = voyage.stage - i0;
    const k = f * f * (3 - 2 * f); // settle into each shot
    const A = shots[i0], B = shots[i1];
    const lerp = (key) => THREE.MathUtils.lerp(A[key], B[key], k);

    // Opening: far out, high and swung round, the ship small on the sea; intro pulls the camera in.
    // After that a slow idle drift and the visitor's drag keep the view alive.
    const out = 1 - voyage.intro, dr = drag.current;
    if (!dr.on) { const back = Math.exp(-dt * 0.8); dr.yaw *= back; dr.lift *= back; }
    const idle = still ? 0 : 1;
    const az = deg(lerp('az') + out * 40 + idle * Math.sin(t.current * 0.05) * 3) + dr.yaw;
    const d = lerp('d') * distK + out * 45, h = lerp('h') + out * 16 + idle * Math.sin(t.current * 0.07) * 0.3 + dr.lift;
    tmp.right.set(Math.cos(az), 0, -Math.sin(az));
    const look = (s, v) => v.set(ship.x + s.at[0], s.at[1], ship.z + s.at[2]).addScaledVector(tmp.right, -s.pan * panK);
    const lookAt = look(A, tmp.a).lerp(look(B, tmp.b), k);

    // Subtle parallax: the camera drifts with the pointer (eased at the top of the frame).
    const cam = state.camera;
    cam.position.set(ship.x + Math.sin(az) * d, h + pointer.current.y * 0.35, ship.z + Math.cos(az) * d)
      .addScaledVector(tmp.right, pointer.current.x * 0.8);
    cam.lookAt(lookAt);
    camPos.copy(cam.position); // where exploring starts from, so the camera glides out of the story
    camLook.copy(lookAt);

    const dawn = lerp('dawn');
    const mystic = mysticAt(voyage.stage);
    uApproach.value = clamp01((voyage.stage - stageOf('landfall') + 1) / 1.6);
    gl.toneMappingExposure = lerp('exp') * (0.03 + 0.97 * clamp01(voyage.intro / 0.3)); // light comes up early, the camera keeps travelling
    voyage.glow += ((voyage.hover ? 1 : 0) - voyage.glow) * Math.min(1, dt * 6);
    world.update(t.current, dt, cam, { shipAt: ship, dawn, mystic, fog: lerp('fog'), glow: voyage.glow, weather: weather.current, snap: still, onLightning: sound.thunder, steer: pointer.current });

    // Darken behind section text; ease off at dawn so the ending stays bright.
    const s = clamp01(voyage.stage * 1.6) * (1 - 0.45 * dawn) * (1 - 0.7 * mystic); // the island stage keeps the view clear
    const el = scrim.current;
    if (el && Math.abs(s - (el._s ?? -1)) > 0.005) {
      el._s = s;
      el.style.opacity = s;
    }
  });

  // One frame of the expedition before and between islands: each phase sets where the camera wants to be and it
  // glides there, so every change of phase is a smooth camera move. Over the open sea the island labels follow it.
  function expeditionFrame(cam, dt) {
    const now = t.current, out = 1 - voyage.intro, { phase } = trip;
    const p = uTrip.value, e = p * p * (3 - 2 * p);
    // The ship: far out on the open sea, sailing in on the crossing, then wherever it last dropped anchor.
    const at = phase === 'sea' ? sail : Object.assign(crossAt, { x: ship.x, z: ship.z + CROSSING * (1 - p) }); // a steady pace, no creeping start
    const heading = phase === 'sea' ? sail.heading : INBOUND;
    const S = want.s.set(at.x, 0, at.z);
    const B = want.f.set(Math.cos(heading), 0, -Math.sin(heading)), side = want.u.set(-B.z, 0, B.x); // bow, and to its right
    const P = want.pos, L = want.look;
    if (phase === 'ocean') {
      // Circling the ship slowly, low over the waves; the opening pulls in from far out (intro).
      const a = now * 0.035 + 0.6, d = 19 + out * 45;
      P.set(S.x + Math.sin(a) * d, 3.5 + Math.sin(now * 0.07) * 0.6 + out * 16, S.z + Math.cos(a) * d);
      L.copy(S).setY(4.5);
    } else if (phase === 'voyage') {
      // Following: from off the beam round behind the stern, rising, as the islands come out of the fog ahead.
      const th = THREE.MathUtils.lerp(1.3, 0.35, e), d = THREE.MathUtils.lerp(20, 30, p);
      P.copy(S).addScaledVector(B, -Math.cos(th) * d).addScaledVector(side, Math.sin(th) * d).setY(THREE.MathUtils.lerp(4, 11, p));
      L.copy(S).addScaledVector(B, 18 + 50 * p).setY(4 + 14 * p);
    } else {
      // The open sea: the whole archipelago from high over the water; narrow screens stand further back.
      const extra = Math.max(0, 2.3 - size.width / size.height) * 70; // ~16:9 still pulls back so the Island of Dreams, far right, stays in frame
      const C = tmp.a.set(ship.x, 0, ship.z - 40);
      P.copy(C).add(tmp.b.set(Math.sin(now * 0.03) * 8, 58 + extra * 0.45, 88 + extra));
      L.copy(C).setY(2);
    }
    if (!camPos.lengthSq()) { camPos.copy(P); camLook.copy(L); } // first frame: start there
    const fov = mid ? 42 : 55; // phones: a wider lens, so the islands fit a portrait screen
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    const k = still ? 1 : 1 - Math.exp(-dt * (phase === 'voyage' ? 0.9 : 1.3));
    camPos.lerp(P, k);
    camLook.lerp(L, k);
    cam.position.copy(camPos);
    cam.lookAt(camLook);

    gl.toneMappingExposure = 1.2 * clamp01(voyage.intro / 0.3);
    voyage.glow += ((voyage.hover ? 1 : 0) - voyage.glow) * Math.min(1, dt * 6);
    world.update(now, dt, cam, {
      shipAt: at, heading, speed: 1, glow: voyage.glow,
      weather: weather.current, snap: still || !snapped.current, onLightning: sound.thunder, steer: pointer.current,
    });
    snapped.current = true;

    if (phase !== 'sea') return;
    const head = document.querySelector('.xp-isle')?.getBoundingClientRect().bottom ?? 0; // the title block
    document.querySelectorAll('[data-isle]').forEach((el) => {
      const i = exploreIsle(el.dataset.isle);
      const v = tmp.b.set(ship.x + i.at[0], (i.top ?? 6) + 6, ship.z + i.at[1]).project(cam);
      el._h ??= el.offsetHeight; // the label hangs above its anchor point by its own height
      const y = Math.max((-v.y * 0.5 + 0.5) * size.height, head + 8 + el._h); // a tall island's label never slides under the title
      el.style.transform = `translate(${(v.x * 0.5 + 0.5) * size.width}px, ${y}px)`;
      el.style.visibility = v.z < 1 ? '' : 'hidden';
    });
  }

  // One frame while exploring: sail the route, then let the camera glide after the ship.
  function exploreFrame(cam, dt) {
    if (sail.mode === 'sail') {
      sail.t = Math.min(1, sail.t + dt / sail.dur);
      const e = sail.t * sail.t * (3 - 2 * sail.t); // ease out of the anchorage and into the next
      bez(sail.p0, sail.p1, sail.p2, e, want.p);
      const tx = 2 * (1 - e) * (sail.p1.x - sail.p0.x) + 2 * e * (sail.p2.x - sail.p1.x);
      const tz = 2 * (1 - e) * (sail.p1.y - sail.p0.y) + 2 * e * (sail.p2.y - sail.p1.y);
      sail.x = want.p.x; sail.z = want.p.y;
      // The bow swings round to the course gradually, like a real helm.
      const k = still ? 1 : 1 - Math.exp(-dt * 2.5);
      if (tx * tx + tz * tz > 1e-6) sail.heading += wrapAngle(Math.atan2(-tz, tx) - sail.heading) * k;
      if (sail.t >= 1) {
        sail.mode = 'island';
        const id = sail.dest.id;
        queueMicrotask(() => window.dispatchEvent(new CustomEvent('explore-arrived', { detail: id })));
      }
    }

    const S = want.s.set(sail.x, 0, sail.z);
    const f = want.f.set(Math.cos(sail.heading), 0, -Math.sin(sail.heading));
    if (sail.mapOpen) {
      // Chart open: rise high above the ship for an overview of the islands.
      want.pos.copy(S).add(tmp.right.set(0, 75, 45));
      want.look.copy(S).add(tmp.right.set(0, 0, -25));
    } else if (sail.mode === 'sail') {
      // Following: behind and a little to one side of the ship, looking past the bow.
      want.pos.copy(S).addScaledVector(f, -20).add(tmp.right.set(-f.z * 7, 8, f.x * 7));
      want.look.copy(S).addScaledVector(f, 8).setY(3);
    } else {
      // Arrived: off to one side, ship and island side by side, drifting slowly. The side is the one that
      // puts the island on the right of the screen, clear of the card on the left. Bigger islands, wider shot.
      const I = tmp.a.set(ship.x + sail.dest.at[0], 0, ship.z + sail.dest.at[1]);
      const u = want.u.copy(S).sub(I).setY(0).normalize(); // from the island out to the ship
      const r = sail.dest.r, d = 16 + r * 1.1;
      const top = sail.dest.top ?? 0;
      want.look.copy(S).lerp(I, 0.55).setY(3 + r * 0.15 + top * 0.45);
      const side = (sd) => want.pos.copy(S).addScaledVector(u, d * 0.35 + Math.sin(t.current * 0.08) * 3).add(tmp.right.set(-u.z * sd * d, 7 + r * 0.35 + top * 0.25, u.x * sd * d));
      // Prefer the side with the island on the right; but never park the camera inside a neighbouring island.
      const onRight = () => (I.x - want.pos.x) * -(want.look.z - want.pos.z) + (I.z - want.pos.z) * (want.look.x - want.pos.x) > 0;
      const blocked = () => isles.some((o) => o !== sail.dest && Math.hypot(want.pos.x - ship.x - o.at[0], want.pos.z - ship.z - o.at[1]) < o.r + 14);
      side(1);
      const first = onRight() ? 1 : -1;
      side(first);
      if (blocked()) side(-first);
    }
    const k = still ? 1 : 1 - Math.exp(-dt * 1.4);
    camPos.lerp(want.pos, k);
    camLook.lerp(want.look, k);
    cam.position.copy(camPos);
    cam.lookAt(camLook);

    gl.toneMappingExposure = 1.05;
    voyage.glow += ((voyage.hover ? 1 : 0) - voyage.glow) * Math.min(1, dt * 6);
    world.update(t.current, dt, cam, { shipAt: sail, heading: sail.heading, glow: voyage.glow, weather: weather.current, snap: still, onLightning: sound.thunder, steer: pointer.current });
    const el = scrim.current;
    if (el && el._s !== 0) { el._s = 0; el.style.opacity = 0; }
  }

  return (
    <>
      <primitive
        object={world.ship}
        onPointerOver={() => { voyage.hover = true; }}
        onPointerOut={() => { voyage.hover = false; }}
        // Secret: knock three times and the ship's bell rings.
        onClick={(e) => {
          e.stopPropagation(); // one knock per click, however many parts of the ship the ray passes through
          // Clicks on page controls or at the end of a look-around drag aren't knocks.
          if (drag.current.moved || e.nativeEvent.target.closest?.('a, button, input, select, label, [role="dialog"]')) return;
          if (++bell.current === 3) window.dispatchEvent(new CustomEvent('secret', { detail: 'bell' }));
        }}
      />
      <group position={[ship.x, 0, ship.z]}>
        <Lighthouse position={AT.origins} glowTex={world.glowTex} still={still} stage="journey" beach />
        <Academy position={AT.knowledge} glowTex={world.glowTex} />
        <Tropical position={AT.abilities} still={still} glowTex={world.glowTex} />
        <TreasureIsland position={AT.discoveries} glowTex={world.glowTex} />
        <Summit position={AT.achievements} glowTex={world.glowTex} />
        <group position={AT.dreams}>
          <mesh material={landMat} geometry={mesaGeo} position={[0, 6.5, 0]} />
          <mesh material={M.grass} position={[0, 14.6, 0]}><cylinderGeometry args={[6.3, 6.6, 0.8, 10]} /></mesh>{/* a sheer volcanic cliff, green on top */}
          <Land size={[11, 1.6, 11]} />
          <PalmGrove land={[11, 1.6, 11]} count={6} />
          <Hovering glowTex={world.glowTex} rocks={[[11, 11, 3, 1.6], [-9, 15, -4, 1.1], [3, 19, -10, 0.8]]} />
          <Motes position={[0, 8, 0]} spread={[11, 14, 11]} count={45} color="#d9e8ff" />
          <Shore size={[11, 11]} />
          <Lighthouse position={[0, 12, 0]} glowTex={world.glowTex} still={still} stage="goals" bare />
        </group>
        <Harbour position={AT.final} glowTex={world.glowTex} />
        {!experience && <ForgottenIsle glowTex={world.glowTex} life={uLife} approach={uApproach} small={small}>
          {/* fireflies round the temple and over the lagoon */}
          <Motes position={[-12, 23, 10]} spread={[15, 9, 15]} count={small ? 40 : 80} color="#c9a55a" size={3} />
          <Motes position={[13, 0.5, 38]} spread={[9, 8, 8]} count={small ? 20 : 40} color="#9fc1b4" size={2.5} />
        </ForgottenIsle>}
        <SkyLanterns position={LANTERNS} glowTex={world.glowTex} still={still} />
      </group>
    </>
  );
}

// shortcut: landmark geometries and materials live for the whole visit, so they are not disposed on unmount.
const glowProps = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false };
const towerR = (y) => 1.5 - ((y - 2.5) / 9) * 0.6; // tower radius at height y

// Light cone that is brightest at the lamp (uv.y = 1 at the apex) and fades out along its length and at its edges.
const beamShader = {
  uniforms: { uColor: { value: new THREE.Color(C.glow) }, uOpacity: { value: 0.2 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uOpacity;
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      float a = pow(vUv.y, 2.2) * pow(abs(dot(vN, vV)), 1.5) * uOpacity;
      gl_FragColor = vec4(uColor * a, a);
    }`,
};

// A palm frond: a midrib with leaflets drawn into a texture (cut out with alphaTest), bent so it droops.
const frondTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  for (let y = 6; y < 252; y += 5) {
    const reach = 30 * Math.sin(Math.PI * Math.min(1, y / 240)) ** 0.6; // narrow at both ends
    g.strokeStyle = ['#3f6b25', '#4f7f2c', '#5f8f34'][y % 3];
    g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(32, y); g.lineTo(32 - reach, y + 14); g.moveTo(32, y); g.lineTo(32 + reach, y + 14); g.stroke();
  }
  g.strokeStyle = '#7a8a3a'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// Shared island materials, in the palette: weathered stone and wood, sand, dark tropical greens.
const M = {
  // Greens carry a faint glow of their own: bioluminescent, so the islands stay alive in the dark.
  grass: new THREE.MeshStandardMaterial({ color: '#d6c08e', roughness: 1 }),
  jungle: new THREE.MeshStandardMaterial({ color: '#2b5a2a', roughness: 1 }),
  frond: new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.5, roughness: 0.85, side: THREE.DoubleSide }),
  stone: new THREE.MeshStandardMaterial({ color: '#8d8977', roughness: 0.95 }),
  patina: new THREE.MeshStandardMaterial({ color: '#4d6b5e', roughness: 0.6, metalness: 0.3 }),
  wood: new THREE.MeshStandardMaterial({ color: '#8a6f4e', roughness: 0.95 }),
  coconut: new THREE.MeshStandardMaterial({ color: '#4a3a24', roughness: 0.8 }),
  hull: new THREE.MeshStandardMaterial({ color: '#4a3b2a', roughness: 0.95, side: THREE.DoubleSide }),
  gold: new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.8, roughness: 0.35, emissive: '#5a3e10', emissiveIntensity: 0.5 }),
  lamp: new THREE.MeshBasicMaterial({ color: C.glow }),
};
const cliffRock = new THREE.MeshStandardMaterial({ color: '#5c5347', roughness: 1, flatShading: true }); // dark volcanic basalt
const highRock = new THREE.MeshStandardMaterial({ color: '#c9b183', roughness: 1, flatShading: true }); // sandy slopes of the high islands
const frondGeo = (() => {
  const g = new THREE.PlaneGeometry(1.5, 3.8, 1, 8).translate(0, 1.9, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 3.8; p.setZ(i, -1.5 * v * v); } // droops toward the tip
  g.computeVertexNormals();
  return g;
})();

// A rough rock shape: a cylinder or cone whose sides are pushed in and out, so it reads as weathered stone.
function crag(geo, seed, amount) {
  const a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const y = a.getY(i), k = 1 + Math.sin(y * 1.3 + seed) * amount + Math.sin(i * 12.9898 + seed) * amount * 0.6;
    a.setX(i, a.getX(i) * k);
    a.setZ(i, a.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Height of an isleGeo island's surface at (x, z), for setting things on it; sx, sy, sz: its scale.
// ---- Island terrain. One height function shapes the ground and places everything on it.
// Smooth value noise, summed over three scales (fbm), roughly in [-1, 1].
const hash2 = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
const vnoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
};
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Height of an island's ground at (x, z). size: [x radius, height, z radius] of the land. Hills with uneven
// ridges inland, a sand shelf at the waterline, then a drop under the sea. Each size gets its own noise.
function landY(x, z, [sx, sy, sz]) {
  const r = Math.hypot(x / sx, z / sz), seed = sx * 7.3 + sz * 3.1;
  const n = fbm(x * 0.16 + seed, z * 0.16 - seed);
  const hills = sy * Math.pow(Math.max(0, 1 - r * r), 0.75) * (0.7 + 0.45 * n * Math.min(1, r * 1.4));
  return hills + 0.5 * sstep(1.3, 1.0, r) - Math.max(0, r - 1.15) * 5 - 0.25;
}
const topY = (x, z, size) => landY(x, z, size) - 0.15; // set a little into the ground

// Natural colour from height and steepness: wet sand at the waterline, dry sand, grass, rainforest,
// bare rock on steep ground. geo must have normals; lift: its height offset in the island; steep: how flat ground
// must be to stay green (lower keeps steep slopes forested); peak: height where it turns to bare rock, if any.
const COL = { wet: new THREE.Color('#a89670'), sand: new THREE.Color('#e2d2a4'), grass: new THREE.Color('#d6c08e'), forest: new THREE.Color('#bfa572'), rock: new THREE.Color('#6e6352') };
function paint(geo, lift = 0, steep = 0.82, peak = Infinity) {
  const p = geo.attributes.position, nrm = geo.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + lift, z = p.getZ(i), up = nrm.getY(i);
    if (y < 0.2) c.copy(COL.wet).lerp(COL.sand, sstep(-0.3, 0.2, y));
    else {
      c.copy(COL.sand).lerp(COL.grass, sstep(0.45, 0.8, y));
      c.lerp(COL.forest, sstep(0.75, 1.6, y) * (0.55 + 0.45 * (0.5 + 0.5 * fbm(x * 0.4, z * 0.4))));
      const summit = peak < Infinity ? sstep(peak * 0.75, peak, y) : 0; // (Infinity would make the step NaN, painting black)
      c.lerp(COL.rock, Math.max(sstep(steep, steep - 0.27, up) * sstep(0.6, 1.2, y), summit)); // cliffs, steep slopes, summits
    }
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const mesaGeo = paint(crag(new THREE.CylinderGeometry(6, 9, 16, 20, 8), 3, 0.12), 6.5); // Island of Dreams: a lone sea cliff

function Land({ size }) {
  const geo = useMemo(() => {
    const [sx, , sz] = size;
    const g = new THREE.PlaneGeometry(sx * 2.8, sz * 2.8, 72, 72).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, landY(p.getX(i), p.getZ(i), size));
    g.computeVertexNormals();
    return paint(g);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- an island's size never changes
  return <mesh geometry={geo} material={landMat} />;
}

// ---- Life on the islands: magic that drifts, glows and breathes. One clock for all of it, advanced by the
// voyage loop, so reduced motion freezes everything at once.
const uLife = { value: 0 };
// 1 in the daylight weathers: the shallows become a turquoise lagoon instead of a glow.
const uDay = { value: 1 };
const DAY = new Set(['tropical', 'sunny', 'cloudy', 'spring', 'snow']);
const TEAL = '#7ff0e0', GOLD = C.glow;
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

// Fireflies and magic motes: points wandering inside an ellipsoid of size `spread`, each twinkling on its own.
function Motes({ position, spread, count = 40, color = TEAL, size = 1 }) {
  const { geo, mat } = useMemo(() => {
    const p = new Float32Array(count * 3), seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
      p.set([Math.cos(a) * r * spread[0], Math.random() * spread[1], Math.sin(a) * r * spread[2]], i * 3);
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      ...additive,
      uniforms: { uTime: uLife, uColor: { value: new THREE.Color(color) }, uSize: { value: size * Math.min(window.devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uSize; varying float vA;
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.6 + aSeed * 12.0), sin(uTime * 0.4 + aSeed * 7.0) * 0.6, cos(uTime * 0.5 + aSeed * 9.0)) * 1.2;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vA = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 2.0) + aSeed * 30.0), 3.0);
          gl_PointSize = uSize * 240.0 * (0.6 + aSeed) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vA;
        void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); a *= a * vA; gl_FragColor = vec4(uColor * a * 1.6, a); }`,
    });
    return { geo: g, mat: m };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- each island's motes are fixed, built once
  return <points geometry={geo} material={mat} position={position} frustumCulled={false} />;
}

// Bioluminescent shallows: a soft ring of light round the shore that breathes, brighter in waves running round it.
const shoreMat = new THREE.ShaderMaterial({
  ...additive, side: THREE.DoubleSide,
  uniforms: { uTime: uLife, uDay, uColor: { value: new THREE.Color(TEAL) }, uLagoon: { value: new THREE.Color('#47c9bd') } },
  vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uDay; uniform vec3 uColor, uLagoon; varying vec2 vP;
    void main() {
      float r = length(vP), ang = atan(vP.y, vP.x);
      // Night: a glowing band that breathes, brighter in waves running round it.
      float band = smoothstep(0.82, 0.97, r) * smoothstep(1.32, 1.0, r);
      float pulse = 0.5 + 0.5 * sin(uTime * 0.9 + ang * 4.0 + sin(ang * 7.0 + uTime * 0.5) * 1.5);
      vec3 night = uColor * band * (0.3 + 0.7 * pulse) * 0.85;
      // Day: a turquoise lagoon from the beach out to the reef, white surf breaking along the reef edge.
      float lagoon = smoothstep(0.8, 0.9, r) * smoothstep(1.34, 1.1, r);
      float reef = 1.2 + 0.025 * sin(ang * 9.0 + uTime * 0.7);
      float surf = smoothstep(0.035, 0.0, abs(r - reef)) * (0.6 + 0.4 * sin(ang * 23.0 - uTime * 1.6));
      vec3 day = uLagoon * lagoon * 0.3 + vec3(0.85, 0.95, 0.95) * surf * 0.4;
      gl_FragColor = vec4(mix(night, day, uDay), 1.0);
    }`,
});
const shoreGeo = new THREE.RingGeometry(0.8, 1.35, 96, 1).rotateX(-Math.PI / 2);
const Shore = ({ size }) => <mesh geometry={shoreGeo} material={shoreMat} scale={[size[0], 1, size[1]]} position={[0, 0.45, 0]} />;

// Glowing plants: small bright caps with a halo, breathing slowly.
const bloomMat = new THREE.MeshBasicMaterial({ color: TEAL });
function Glowflora({ spots, glowTex }) {
  const halo = useMemo(() => new THREE.SpriteMaterial({ map: glowTex, color: TEAL, ...additive, opacity: 0.5, fog: false }), [glowTex]);
  useFrame(() => { halo.opacity = 0.35 + 0.25 * Math.sin(uLife.value * 1.3); });
  return spots.map(([x, y, z], i) => (
    <group key={i} position={[x, y, z]}>
      {[[0, 0.25, 0, 0.24], [0.5, 0.15, 0.3, 0.17], [-0.4, 0.12, -0.25, 0.15]].map(([a, b, c, r], k) => (
        <mesh key={k} material={bloomMat} position={[a, b, c]}><sphereGeometry args={[r, 6, 4]} /></mesh>
      ))}
      <sprite material={halo} position={[0, 0.4, 0]} scale={3.2} />
    </group>
  ));
}

// Crystals floating round a point, each bobbing and turning as the ring slowly circles.
const crystalMat = new THREE.MeshStandardMaterial({ color: '#a8f4ff', emissive: '#3fd6d0', emissiveIntensity: 1.1, roughness: 0.2, flatShading: true });
const crystalGeo = new THREE.OctahedronGeometry(0.5, 0).scale(0.7, 1.4, 0.7);
function Crystals({ position, count = 5, radius = 3.2 }) {
  const ring = useRef(null);
  useFrame(() => {
    const t = uLife.value;
    ring.current.rotation.y = t * 0.15;
    ring.current.children.forEach((c, i) => {
      if (!c.isMesh) return;
      c.position.y = Math.sin(t * 0.9 + i * 1.7) * 0.4 + (i % 2) * 0.8;
      c.rotation.y = t * (0.6 + i * 0.1);
    });
  });
  return (
    <group ref={ring} position={position}>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return <mesh key={i} geometry={crystalGeo} material={crystalMat} position={[Math.cos(a) * radius, 0, Math.sin(a) * radius]} scale={0.8 + (i % 3) * 0.25} />;
      })}
      <pointLight color={TEAL} intensity={12} distance={12} decay={1.6} />
    </group>
  );
}

// Golden rings of light turning slowly round a point, on tilted axes.
const haloRingMat = new THREE.MeshBasicMaterial({ color: GOLD, ...additive, opacity: 0.65 });
function Orbits({ position }) {
  const g = useRef(null);
  useFrame(() => {
    const t = uLife.value;
    g.current.children[0].rotation.set(1.2, t * 0.4, 0.3);
    g.current.children[1].rotation.set(-0.9, -t * 0.3, 0.6);
  });
  return (
    <group ref={g} position={position}>
      <mesh material={haloRingMat}><torusGeometry args={[2.4, 0.035, 6, 64]} /></mesh>
      <mesh material={haloRingMat}><torusGeometry args={[3.1, 0.025, 6, 64]} /></mesh>
    </group>
  );
}

// Rocks hanging in the air, bobbing slowly, a faint glow beneath each.
const floatGeo = crag(new THREE.DodecahedronGeometry(1, 0), 5, 0.15);
function Hovering({ rocks, glowTex }) {
  const g = useRef(null);
  useFrame(() => {
    g.current.children.forEach((c, i) => {
      c.position.y = rocks[i][1] + Math.sin(uLife.value * 0.5 + i * 2.1) * 0.6;
      c.rotation.y = uLife.value * 0.08 * (i % 2 ? 1 : -1);
    });
  });
  return (
    <group ref={g}>
      {rocks.map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh geometry={floatGeo} material={highRock} scale={[s, s * 0.8, s]} />
          <sprite position={[0, -s, 0]} scale={s * 3}><spriteMaterial map={glowTex} color={TEAL} opacity={0.45} {...additive} fog={false} /></sprite>
        </group>
      ))}
    </group>
  );
}

// Runes carved into old stone, glowing and fading: strokes drawn once into a small texture.
let runeTex = null;
const runes = () => {
  if (runeTex) return runeTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineCap = 'round';
  for (let x = 10; x < 250; x += 20) {
    g.beginPath();
    g.moveTo(x, 6); g.lineTo(x, 26); // every rune a staff with a few branches
    for (let k = 0; k < 2; k++) { const y = 8 + Math.random() * 14, d = Math.random() < 0.5 ? -6 : 6; g.moveTo(x, y); g.lineTo(x + d, y + (Math.random() < 0.5 ? -5 : 5)); }
    g.stroke();
  }
  runeTex = new THREE.CanvasTexture(c);
  return runeTex;
};
function Runes({ position, rotation, size }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: TEAL, alphaMap: runes(), ...additive }), []);
  useFrame(() => { mat.opacity = 0.45 + 0.4 * Math.sin(uLife.value * 1.4); });
  return <mesh material={mat} position={position} rotation={rotation}><planeGeometry args={size} /></mesh>;
}

// Palms along the top of the beach all the way round an island, leaning out to sea. land: the island's size.
function PalmGrove({ land, count = 7, offset = 0 }) {
  return Array.from({ length: count }, (_, i) => {
    const a = offset + (i / count) * Math.PI * 2 + Math.sin(i * 7.1) * 0.25, f = 0.9 + (i % 3) * 0.04;
    const x = Math.cos(a) * land[0] * f, z = Math.sin(a) * land[2] * f;
    return <Palm key={i} position={[x, topY(x, z, land), z]} turn={-a + Math.PI} lean={0.2 + (i % 2) * 0.12} scale={0.85 + (i % 3) * 0.15} />;
  });
}

// Tropical flowers scattered over an island's green slopes: one instanced mesh, hibiscus reds, pinks and yellows.
const blossomGeo = new THREE.IcosahedronGeometry(0.14, 0);
const blossomMat = new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: '#3a1010', emissiveIntensity: 0.4 });
const BLOOMS = ['#e8445a', '#ff7fa8', '#ffb347', '#f2e86d', '#ffffff'].map((c) => new THREE.Color(c));
function Blossoms({ land, count = 14, seed = 1 }) {
  const ref = useRef(null);
  useEffect(() => {
    const m = new THREE.Matrix4(), rnd = (k) => { const x = Math.sin(seed * 91.7 + k * 12.9898) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < count; i++) {
      const a = rnd(i) * Math.PI * 2, f = 0.2 + rnd(i + 50) * 0.55;
      const x = Math.cos(a) * land[0] * f, z = Math.sin(a) * land[2] * f;
      m.makeScale(1, 0.6, 1).setPosition(x, topY(x, z, land) + 0.3, z);
      ref.current.setMatrixAt(i, m);
      ref.current.setColorAt(i, BLOOMS[i % BLOOMS.length]);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor.needsUpdate = true;
  }, [land, count, seed]);
  return <instancedMesh ref={ref} args={[blossomGeo, blossomMat, count]} />;
}

function Palm({ position, scale = 1, lean = 0.15, turn = 0 }) {
  const crown = useRef(null);
  useFrame(() => { // the crown sways in the sea wind
    crown.current.rotation.z = Math.sin(uLife.value * 1.1 + turn * 3) * 0.08;
    crown.current.rotation.x = Math.sin(uLife.value * 0.8 + turn * 5) * 0.05;
  });
  return (
    <group position={position} scale={scale} rotation={[0, turn, lean]}>
      {/* a trunk that curves as it rises, in three tapering sections */}
      {[[0, 0.7, 0, 0.2, 0.17], [0.08, 2.05, -0.08, 0.17, 0.14], [0.3, 3.35, -0.18, 0.14, 0.12]].map(([x, y, rz, r0, r1], i) => (
        <mesh key={i} material={M.wood} position={[x, y, 0]} rotation={[0, 0, rz]}><cylinderGeometry args={[r1, r0, 1.4, 7]} /></mesh>
      ))}
      <group ref={crown} position={[0.42, 4.05, 0]}>
        {[[0.15, -0.15, 0], [-0.1, -0.2, 0.12], [0, -0.18, -0.15]].map((c, i) => (
          <mesh key={`c${i}`} material={M.coconut} position={c}><sphereGeometry args={[0.13, 7, 5]} /></mesh>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} geometry={frondGeo} material={M.frond} rotation={[0, (i / 7) * Math.PI * 2 + i * 0.3, 0.75 + (i % 3) * 0.2]} />
        ))}
      </group>
    </group>
  );
}

// Island of Origins (and of Dreams, on its sea cliff): a lighthouse whose beam sweeps the water.
// stage: the story section that brightens the beam; beach: a sandy shore with palms; bare: no island under it.
function Lighthouse({ position, glowTex, still, stage, beach = false, bare = false }) {
  const beam = useRef(null);
  const beamMat = useRef(null);
  const shader = useMemo(() => ({ ...beamShader, uniforms: THREE.UniformsUtils.clone(beamShader.uniforms) }), []);
  useFrame((_, dt) => {
    if (!still) beam.current.rotation.y += Math.min(dt, 0.05) * 0.7;
    beamMat.current.uniforms.uOpacity.value = 0.18 + 0.3 * near(stageOf(stage), 1.6);
  });
  return (
    <group position={position}>
      {!bare && <Land size={[13, 5, 10]} />}
      {beach && (
        <>
          {[[9, 4, 0.2], [10, -3, -0.25], [-9.5, 5, 0.3], [4, 8, 0.15]].map(([x, z, lean], i) => (
            <Palm key={i} position={[x, topY(x, z, [13, 5, 10]) + 0.2, z]} lean={lean} turn={i * 1.9} scale={0.9 + (i % 2) * 0.25} />
          ))}
          <Glowflora glowTex={glowTex} spots={[[7, 6], [-7, 6.5], [11, -2], [-11, -1], [2, 8.5]].map(([x, z]) => [x, topY(x, z, [13, 5, 10]) + 0.1, z])} />
          <PalmGrove land={[13, 5, 10]} count={6} offset={0.5} />
          <Blossoms land={[13, 5, 10]} seed={3} />
          <Motes position={[0, 1.5, 0]} spread={[12, 9, 9]} />
          <Shore size={[17, 13.5]} />
        </>
      )}
      <mesh position={[0, 7, 0]}>
        <cylinderGeometry args={[0.9, 1.5, 9, 14]} />
        <meshStandardMaterial color="#cbbfa5" roughness={0.9} />
      </mesh>
      {[4.6, 8.2].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[towerR(y + 0.45) + 0.04, towerR(y - 0.45) + 0.04, 0.9, 14]} />
          <meshStandardMaterial color="#7a2414" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 12, 0]}>
        <sphereGeometry args={[0.7, 14, 10]} />
        <meshBasicMaterial color={C.glow} />
      </mesh>
      <sprite position={[0, 12, 0]} scale={9}>
        <spriteMaterial map={glowTex} color={C.glow} {...glowProps} />
      </sprite>
      <group ref={beam} position={[0, 12, 0]}>
        {/* Cone apex at the lamp, opening outward. */}
        <mesh rotation={[0, 0, Math.PI / 2]} position={[15, 0, 0]}>
          <coneGeometry args={[3.2, 30, 20, 1, true]} />
          <shaderMaterial ref={beamMat} args={[shader]} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} transparent depthWrite={false} />
        </mesh>
      </group>
      <pointLight position={[0, 12, 0]} color={C.glow} intensity={60} distance={45} decay={1.6} />
    </group>
  );
}

// Island of Knowledge: an ancient academy, a colonnaded hall beside a domed library, lamplight within.
function Academy({ position, glowTex }) {
  const cols = [];
  for (const x of [-3, -1.5, 0, 1.5, 3]) for (const z of [-1.7, 1.7]) cols.push([x, z]);
  return (
    <group position={position} rotation={[0, 0.6, 0]}>
      <Land size={[12, 4, 10]} />
      <PalmGrove land={[12, 4, 10]} count={7} />
      <Blossoms land={[12, 4, 10]} seed={5} count={18} />
      <group position={[-1.5, 2.9, 0]}>
        <mesh material={M.stone} position={[0, 0.3, 0]}><boxGeometry args={[8, 0.6, 5]} /></mesh>
        <mesh material={M.stone} position={[0, 0.75, 0]}><boxGeometry args={[7.2, 0.3, 4.3]} /></mesh>
        {cols.map(([x, z]) => (
          <mesh key={`${x}${z}`} material={M.stone} position={[x, 2.4, z]}><cylinderGeometry args={[0.22, 0.26, 3, 8]} /></mesh>
        ))}
        <mesh material={M.stone} position={[0, 4.05, 0]}><boxGeometry args={[7.4, 0.3, 4.6]} /></mesh>
        {[1, -1].map((sd) => (
          <mesh key={sd} material={M.stone} position={[0, 4.7, sd * 1.15]} rotation={[sd * 0.5, 0, 0]}><boxGeometry args={[7.6, 0.2, 2.75]} /></mesh>
        ))}
        <sprite position={[0, 2.2, 0]} scale={5}><spriteMaterial map={glowTex} color={C.glow} opacity={0.7} {...glowProps} /></sprite>
      </group>
      <group position={[4.6, 2.7, -0.6]}>
        <mesh material={M.stone} position={[0, 1.6, 0]}><cylinderGeometry args={[1.8, 1.9, 3.2, 16]} /></mesh>
        <mesh material={M.patina} position={[0, 3.2, 0]}><sphereGeometry args={[1.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} material={M.lamp} position={[Math.sin(i * 0.8 - 0.4) * 1.86, 1.8, Math.cos(i * 0.8 - 0.4) * 1.86]} rotation={[0, i * 0.8 - 0.4, 0]}>
            <planeGeometry args={[0.35, 0.8]} />
          </mesh>
        ))}
      </group>
      <pointLight position={[0, 4, 2]} color={C.glow} intensity={25} distance={16} decay={1.6} />
      <Crystals position={[4.6, 7.4, -0.6]} />
      <Motes position={[0, 2.5, 0]} spread={[10, 8, 8]} color="#a8f4ff" />
      <Shore size={[13.5, 11.5]} />
    </group>
  );
}

// Water falling down a cliff face: bright streaks sliding down, broken up and fading at the edges.
const fallShader = {
  uniforms: { uTime: { value: 0 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uTime; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 c = vec2(floor(vUv.x * 14.0), floor(vUv.y * 6.0 + uTime * 2.4 + h(vec2(floor(vUv.x * 14.0), 0.0)) * 6.0));
      float streak = 0.45 + 0.55 * h(c);
      float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
      gl_FragColor = vec4(mix(vec3(0.42, 0.6, 0.62), vec3(0.85, 0.92, 0.92), streak), edge * (0.55 + 0.35 * streak));
    }`,
};

// Island of Abilities: lush and tropical, palms on the shore, jungle on the slopes, a waterfall off a cliff.
function Tropical({ position, still, glowTex }) {
  const fall = useRef(null);
  const shader = useMemo(() => ({ ...fallShader, uniforms: THREE.UniformsUtils.clone(fallShader.uniforms) }), []);
  const cliff = useMemo(() => crag(new THREE.CylinderGeometry(2.6, 4.2, 9, 9, 4), 7, 0.1), []);
  const trees = useMemo(() => Array.from({ length: 11 }, (_, i) => {
    const a = i * 2.4, f = 0.25 + (i % 4) * 0.15;
    const x = Math.cos(a) * 14 * f, z = Math.sin(a) * 11 * f;
    return [x, topY(x, z, [14, 6, 11]), z, 1.1 + (i % 3) * 0.35, 3 + (i % 3)];
  }), []);
  useFrame((_, dt) => { if (!still) fall.current.uniforms.uTime.value += Math.min(dt, 0.05); });
  return (
    <group position={position} rotation={[0, 0.75, 0]}>
      <Land size={[14, 6, 11]} />
      {trees.map(([x, y, z, r, h], i) => (
        <mesh key={i} material={M.jungle} position={[x, y + h / 2, z]}><coneGeometry args={[r, h, 7]} /></mesh>
      ))}
      <Blossoms land={[14, 6, 11]} seed={7} count={34} />
      <PalmGrove land={[14, 6, 11]} count={5} offset={1.2} />
      {[[11, 4], [12, -2], [-11, 5], [-12, -3], [5, 8.5], [-4, -8.8]].map(([x, z], i) => (
        <Palm key={i} position={[x, topY(x, z, [14, 6, 11]) + 0.1, z]} lean={0.2 + (i % 3) * 0.08} turn={i * 1.3} scale={0.9 + (i % 2) * 0.2} />
      ))}
      <mesh geometry={cliff} material={cliffRock} position={[0, 7.5, 2]} />
      <mesh position={[0, 7.4, 5.75]}>
        <planeGeometry args={[1.5, 8.6]} />
        <shaderMaterial ref={fall} args={[shader]} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <sprite position={[0, 3.4, 6.4]} scale={[5, 2.5, 1]}><spriteMaterial map={glowTex} color="#cfe3e3" opacity={0.5} {...glowProps} /></sprite>
      <Glowflora glowTex={glowTex} spots={trees.map(([x, y, z, r]) => [x + r * 1.1, y, z + r * 0.4])} />
      <Motes position={[0, 3, 0]} spread={[13, 10, 10]} count={55} color="#b4f7c8" />
      <Shore size={[18, 14.5]} />
    </group>
  );
}

// Island of Achievements: a high mountain crowned with a gilded obelisk that catches the light.
function Summit({ position, glowTex }) {
  const mountain = useMemo(() => paint(crag(new THREE.ConeGeometry(15, 24, 24, 12), 11, 0.16), 10, 0.4, 21), []); // rainforest up the flanks, bare rock at the top
  return (
    <group position={position}>
      <mesh geometry={mountain} material={landMat} position={[0, 10, 0]} />
      <Land size={[17, 1.6, 17]} />
      <PalmGrove land={[17, 1.6, 17]} count={9} />
      <group position={[0, 21.6, 0]}>
        <mesh material={M.stone} position={[0, 0.4, 0]}><boxGeometry args={[3, 0.8, 3]} /></mesh>
        <mesh material={M.stone} position={[0, 4.3, 0]} rotation={[0, Math.PI / 4, 0]}><cylinderGeometry args={[0.5, 0.95, 7, 4]} /></mesh>
        <mesh material={M.gold} position={[0, 8.35, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.55, 1.1, 4]} /></mesh>
        <sprite position={[0, 8.4, 0]} scale={7}><spriteMaterial map={glowTex} color={C.glow} opacity={0.8} {...glowProps} /></sprite>
        <pointLight position={[0, 8.5, 0]} color={C.glow} intensity={30} distance={22} decay={1.6} />
        <Orbits position={[0, 4.5, 0]} />
        <Motes position={[0, -1, 0]} spread={[5, 11, 5]} count={30} color={GOLD} />
      </group>
      <Shore size={[17, 17]} />
    </group>
  );
}

// Final Destination: a quiet harbour, a wooden dock reaching out toward the arriving ship, lamps lit at its end.
function Harbour({ position, glowTex }) {
  const facing = Math.atan2(-position[0], -position[2]); // the dock points back toward where the voyage began
  return (
    <group position={position} rotation={[0, facing, 0]}>
      <Land size={[9, 1.8, 7]} />
      <PalmGrove land={[9, 1.8, 7]} count={5} offset={2} />
      <Blossoms land={[9, 1.8, 7]} seed={9} count={8} />
      <mesh material={M.wood} position={[0, 0.9, 11]}><boxGeometry args={[2.2, 0.18, 12]} /></mesh>
      {[6, 8.5, 11, 13.5, 16].flatMap((z) => [-1, 1].map((x) => (
        <mesh key={`${x}${z}`} material={M.wood} position={[x, -0.1, z]}><cylinderGeometry args={[0.12, 0.14, 2.4, 6]} /></mesh>
      )))}
      {[-1, 1].map((x) => (
        <group key={x} position={[x * 0.95, 0.9, 16.6]}>
          <mesh material={M.wood} position={[0, 1, 0]}><cylinderGeometry args={[0.05, 0.06, 2, 5]} /></mesh>
          <mesh material={M.lamp} position={[0, 2.1, 0]}><sphereGeometry args={[0.14, 8, 6]} /></mesh>
          <sprite position={[0, 2.1, 0]} scale={2.2}><spriteMaterial map={glowTex} color={C.glow} {...glowProps} /></sprite>
        </group>
      ))}
      <group position={[0, 1.5, 1.5]}>
        <mesh material={M.wood} position={[0, 1, 0]}><boxGeometry args={[3, 2, 2.4]} /></mesh>
        {[1, -1].map((sd) => (
          <mesh key={sd} material={M.wood} position={[0, 2.35, sd * 0.68]} rotation={[sd * 0.6, 0, 0]}><boxGeometry args={[3.3, 0.12, 1.7]} /></mesh>
        ))}
        <mesh material={M.lamp} position={[0.6, 1.1, 1.21]}><planeGeometry args={[0.5, 0.6]} /></mesh>
      </group>
      <pointLight position={[0, 3, 16]} color={C.glow} intensity={14} distance={12} decay={1.6} />
      <Motes position={[0, 1.2, 9]} spread={[5, 4, 9]} count={35} color={GOLD} />
      <Shore size={[10.5, 8.5]} />
    </group>
  );
}

// Island of Discoveries: ruins round the chest, which opens as the voyage reaches the projects, or when the pointer finds it.
function TreasureIsland({ position, glowTex }) {
  const lid = useRef(null);
  const light = useRef(null);
  const halo = useRef(null);
  const sparks = useRef(null);
  const open = useRef(0);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a2f1a', roughness: 0.8 }), []);
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.35, metalness: 0.8 }), []);
  const sparkPos = useMemo(() => {
    const a = new Float32Array(40 * 3);
    for (let i = 0; i < 40; i++) a.set([(Math.random() - 0.5) * 2.4, Math.random() * 4, (Math.random() - 0.5) * 1.6], i * 3);
    return a;
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const want = Math.max(near(stageOf('projects'), 0.9), voyage.hoverChest ? 0.75 : 0);
    open.current += (want - open.current) * Math.min(1, dt * 3);
    const o = open.current;
    lid.current.rotation.x = -o * 1.9;
    light.current.intensity = o * 40;
    halo.current.material.opacity = o * 0.9;
    const p = sparks.current.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.6 + (i % 5) * 0.15);
      if (y > 4) y = 0;
      p.setY(i, y);
    }
    p.needsUpdate = true;
    sparks.current.material.opacity = o;
  });

  return (
    <group position={position}>
      <Land size={[9, 3.4, 7]} />
      <PalmGrove land={[9, 3.4, 7]} count={6} offset={0.8} />
      <Blossoms land={[9, 3.4, 7]} seed={11} count={8} />
      {/* A wreck run aground on the beach: the broken half of a hull, ribs showing, a snapped mast. */}
      <group position={[7.6, 0.1, 4.6]} rotation={[0.12, -0.9, 0.35]}>
        <mesh material={M.hull} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[1.3, 1.1, 5.5, 12, 1, true, Math.PI * 0.55, Math.PI * 0.9]} /></mesh>
        {[-2, -1, 0, 1, 2].map((y) => (
          <mesh key={y} material={M.hull} position={[y * 1.05, 0, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[1.25, 0.07, 5, 12, Math.PI * 0.9]} /></mesh>
        ))}
        <mesh material={M.wood} position={[0.4, 1.4, 0.2]} rotation={[0.3, 0, -0.5]}><cylinderGeometry args={[0.1, 0.13, 3.2, 6]} /></mesh>
      </group>
      {/* Ruins: broken columns of an older temple, one fallen, an arch still standing behind. */}
      {[[-3, -1.8, 2.4], [3, -1.4, 1.5], [-3.6, 1.6, 3.1], [1.6, -2.8, 1.1]].map(([x, z, h]) => (
        <mesh key={`${x}${z}`} material={M.stone} position={[x, topY(x, z, [9, 3.4, 7]) + h / 2, z]}><cylinderGeometry args={[0.28, 0.32, h, 8]} /></mesh>
      ))}
      <mesh material={M.stone} position={[2.6, topY(2.6, 1.8, [9, 3.4, 7]) + 0.3, 1.8]} rotation={[0, 0.7, Math.PI / 2]}><cylinderGeometry args={[0.28, 0.3, 3, 8]} /></mesh>
      <group position={[0, topY(0, -3.2, [9, 3.4, 7]), -3.2]}>
        {[-1.3, 1.3].map((x) => <mesh key={x} material={M.stone} position={[x, 1.6, 0]}><boxGeometry args={[0.6, 3.2, 0.6]} /></mesh>)}
        <mesh material={M.stone} position={[0, 3.4, 0]}><boxGeometry args={[3.4, 0.5, 0.7]} /></mesh>
        <Runes position={[0, 3.4, 0.37]} size={[3.1, 0.38]} />
        {[-1.3, 1.3].map((x) => <Runes key={x} position={[x, 1.7, 0.31]} rotation={[0, 0, Math.PI / 2]} size={[2.6, 0.4]} />)}
      </group>
      <Motes position={[0, 2, 0]} spread={[8, 7, 6]} count={35} />
      <Shore size={[10.5, 8.5]} />
      <group
        position={[0, 2.5, 0]}
        scale={2.2}
        rotation={[0, 0.5, 0]}
        onPointerOver={() => { voyage.hoverChest = true; }}
        onPointerOut={() => { voyage.hoverChest = false; }}
      >
        <mesh material={wood}><boxGeometry args={[1, 0.56, 0.68]} /></mesh>
        <mesh position={[0, 0.25, 0]} scale={[0.92, 0.3, 0.6]}>
          <sphereGeometry args={[0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={C.glow} emissive={C.gold} emissiveIntensity={0.6} metalness={0.9} roughness={0.3} />
        </mesh>
        {[-0.3, 0.3].map((x) => <mesh key={x} material={brass} position={[x, 0, 0]}><boxGeometry args={[0.1, 0.6, 0.72]} /></mesh>)}
        {/* Lid hinged on the back edge. */}
        <group ref={lid} position={[0, 0.28, -0.34]}>
          <mesh material={wood} position={[0, 0, 0.34]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.34, 0.34, 1, 14, 1, false, 0, Math.PI]} />
          </mesh>
        </group>
        <sprite ref={halo} position={[0, 0.5, 0]} scale={3}>
          <spriteMaterial map={glowTex} color={C.glow} opacity={0} {...glowProps} />
        </sprite>
        <pointLight ref={light} position={[0, 0.8, 0.3]} color={C.glow} intensity={0} distance={14} decay={1.5} />
        <points ref={sparks} position={[0, 0.3, 0]} scale={0.45}>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[sparkPos, 3]} /></bufferGeometry>
          <pointsMaterial map={glowTex} color="#ffd98a" size={0.35} sizeAttenuation opacity={0} {...glowProps} />
        </points>
      </group>
    </group>
  );
}

// Lantern Cove: paper lanterns rising into the night.
function SkyLanterns({ position, glowTex, still }) {
  const pts = useRef(null);
  const N = 60;
  const data = useMemo(() => {
    const pos = new Float32Array(N * 3);
    const speed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([(Math.random() - 0.5) * 22, Math.random() * 26, (Math.random() - 0.5) * 16], i * 3);
      speed[i] = 0.5 + Math.random() * 0.7;
    }
    return { pos, speed };
  }, []);
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const p = pts.current.geometry.attributes.position;
    if (!still) {
      for (let i = 0; i < N; i++) {
        let y = p.getY(i) + dt * data.speed[i];
        if (y > 26) y = 0;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(state.clock.elapsedTime * 0.5 + i) * dt * 0.15);
      }
      p.needsUpdate = true;
    }
    pts.current.material.opacity = 0.15 + 0.85 * near(stageOf('beyond'), 1.3);
  });
  return (
    <points ref={pts} position={position}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[data.pos, 3]} /></bufferGeometry>
      <pointsMaterial map={glowTex} color="#ffae4a" size={1.5} sizeAttenuation opacity={0.15} {...glowProps} />
    </points>
  );
}

export default function World({ onReady, entered, experience = false }) {
  const scrim = useRef(null);
  const lantern = useRef(null);
  const webgl = useMemo(hasWebGL, []);
  const still = reducedMotion();
  const small = window.innerWidth < 768;

  useEffect(() => { if (!webgl) onReady(); }, [webgl, onReady]);

  // The visitor's lantern: a pool of light that follows the pointer through the darkness.
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return undefined;
    const el = lantern.current;
    const move = (e) => {
      el.style.setProperty('--mx', `${e.clientX}px`);
      el.style.setProperty('--my', `${e.clientY}px`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  return (
    <div className="world" aria-hidden="true">
      {webgl ? (
        <Canvas
          dpr={[1, small ? 1.5 : 1.75]}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          camera={{ fov: 42, near: 0.1, far: 1000, position: [0, 4, 22] }}
          frameloop={still ? 'demand' : 'always'}
          // The canvas sits behind the page, so listen on the page itself for pointer hover.
          eventSource={document.getElementById('root')}
          eventPrefix="client"
        >
          <Voyage still={still} small={small} onReady={onReady} scrim={scrim} entered={entered} experience={experience} />
        </Canvas>
      ) : (
        <div className="world__fallback" />
      )}
      <div className="world__scrim" ref={scrim} />
      <div className="world__lantern" ref={lantern} />
    </div>
  );
}
