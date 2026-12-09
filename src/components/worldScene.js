import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const C = {
  zenith: '#020614', horizon: '#0a2a31', deep: '#021014', crest: '#1d6b68',
  gold: '#D6A84F', parch: '#E6D5B8', glow: '#F4B942', moon: '#e4f5ff', moonGlow: '#79c6d6', glint: '#5fe3d6',
};

// An enormous full moon sits up and to the right, behind the ship, so its light path runs across the water to the viewer.
const MOON = new THREE.Vector3(0.12, 0.4, -1).normalize();

// One swell shared by the water shader and the ship, so the hull rides the waves it floats on.
// [dirX, dirZ, amplitude, wavelength]
const WAVES = [
  [1.0, 0.3, 0.3, 19],
  [0.7, -0.6, 0.17, 11],
  [-0.4, 1.0, 0.1, 7],
  [0.25, 0.9, 0.05, 4.6],
].map(([x, z, a, l]) => { const n = Math.hypot(x, z); return new THREE.Vector4(x / n, z / n, a, (2 * Math.PI) / l); });
const RIPPLES = [
  [0.9, 0.4, 0.03, 2.3], [-0.6, 0.8, 0.02, 1.5], [0.3, -0.95, 0.012, 0.95], [-0.95, -0.2, 0.008, 0.6],
].map(([x, z, a, l]) => { const n = Math.hypot(x, z); return new THREE.Vector4(x / n, z / n, a, (2 * Math.PI) / l); });
const omega = (k) => Math.sqrt(9.8 * k) * 0.55;
const swell = (x, z, t, k = 1) => k * WAVES.reduce((h, w) => h + w.z * Math.sin(w.w * (w.x * x + w.y * z) - omega(w.w) * t), 0);

const SKY_GLSL = /* glsl */ `
  uniform vec3 uMoonDir, uZenith, uHorizon, uMoonGlow;
  uniform float uFlash;
  vec3 sky(vec3 d) {
    float h = clamp(d.y, 0.0, 1.0);
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.45));
    float m = max(dot(d, uMoonDir), 0.0);
    col += vec3(0.5, 0.6, 0.75) * uFlash * (0.3 + 0.7 * h); // lightning lights the whole cloud deck
    return col + uMoonGlow * (pow(m, 6.0) * 0.2 + pow(m, 30.0) * 0.75 + pow(m, 110.0) * 1.6);
  }
`;
const WAVE_GLSL = /* glsl */ `
  uniform vec4 uWaves[4];
  uniform vec4 uRipples[4];
  uniform float uTime, uSea;
  uniform vec2 uFlow; // how far the ship has sailed: the sea slides back past the hull by this much
  float omega(float k) { return sqrt(9.8 * k) * 0.55; }
  float swell(vec2 p) {
    p += uFlow;
    float h = 0.0;
    for (int i = 0; i < 4; i++) { vec4 w = uWaves[i]; h += w.z * sin(w.w * dot(w.xy, p) - omega(w.w) * uTime); }
    return h * uSea;
  }
  vec2 slope(vec4 w, vec2 p) { p += uFlow; return w.z * w.w * cos(w.w * dot(w.xy, p) - omega(w.w) * uTime) * w.xy; }
`;

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// Weathers the visitor can sail through. Colours: sky (zenith, horizon), the glow and disc of the moon or sun,
// deep water, ambient (hemi) and key light, clouds, glitter on the water, low mist.
// dir: where the moon or sun hangs; disc: how visible it is; discCos: its size (cosine of its angular radius);
// sea: swell height; rain: downpour density; flakes / flakeCol: drifting snow or blossom petals; bolt: how often lightning strikes; night: 1 for a cratered moon and
// for the storm clearing at the final destination.
const NIGHT = {
  zenith: C.zenith, horizon: C.horizon, moonGlow: C.moonGlow, moon: C.moon, deep: C.deep, hemi: '#1a4450', key: '#b9e1ee', cloud: '#0b131c', glint: C.glint, mist: '#24727a',
  dir: [0.12, 0.4, -1], disc: 1, discCos: 0.98775, stars: 1, fogNear: 30, fogFar: 210, mistA: 0.36, clouds: 1, deck: 0, rain: 0, sea: 1, bolt: 0, keyI: 2.4, hemiI: 1, night: 1, dead: 1, land: '#0a1b25', stack: '#04090b', flakes: 0, flakeCol: '#ffffff',
};
export const WEATHER = {
  // A South Pacific day: deep blue sky, white cumulus, turquoise sea, a high sun; no dead trees (dead: 0).
  tropical: {
    ...NIGHT, zenith: '#2f86d6', horizon: '#bfe8f0', moonGlow: '#fff4cc', moon: '#fffbea', deep: '#0b7385', hemi: '#bfe6f0', key: '#fff2d8', cloud: '#ffffff', glint: '#fff8e0', mist: '#e6f6f8',
    dir: [-0.15, 0.55, -1], discCos: 0.9986, stars: 0, fogNear: 70, fogFar: 300, mistA: 0.08, clouds: 0.3, deck: 1, sea: 0.85, keyI: 4.4, hemiI: 3.2, night: 0, dead: 0, land: '#cdb789', stack: '#5a5045', // sandy islands, brown basalt
  },
  // The forgotten world: void-black sky, mist on a deep-ocean sea, light hidden low behind the clouds.
  forgotten: {
    ...NIGHT, zenith: '#101820', horizon: '#294B50', moonGlow: '#A5A18B', moon: '#A5A18B', deep: '#122630', hemi: '#294B50', key: '#A5A18B', cloud: '#1c2a30', glint: '#A5A18B', mist: '#3b5a5c',
    dir: [0.1, 0.12, -1], disc: 0, stars: 0, fogNear: 20, fogFar: 170, mistA: 0.45, clouds: 0.8, deck: 0.7, sea: 1.1, keyI: 1.6, hemiI: 1.3, night: 0,
  },
  sunny: {
    ...NIGHT, zenith: '#2a74c6', horizon: '#9ccbe6', moonGlow: '#fff1c4', moon: '#fffbea', deep: '#16667a', hemi: '#b8dcea', key: '#fff3dc', cloud: '#ffffff', glint: '#fff6d8', mist: '#cfe6ea',
    dir: [-0.1, 0.38, -1], discCos: 0.9986, stars: 0, fogNear: 60, fogFar: 260, mistA: 0.12, clouds: 0.3, deck: 1, sea: 0.8, keyI: 4, hemiI: 3, night: 0,
  },
  // Overcast: a low grey deck over the whole sky, soft shadowless light, a slate sea.
  cloudy: {
    ...NIGHT, zenith: '#5d6c78', horizon: '#a9b5bb', moonGlow: '#dfe4e6', moon: '#eef1f2', deep: '#244650', hemi: '#b9c4c9', key: '#d9dee0', cloud: '#c3cbd0', glint: '#cfd8dc', mist: '#b8c4c8',
    dir: [-0.1, 0.5, -1], disc: 0, stars: 0, fogNear: 40, fogFar: 230, mistA: 0.25, clouds: 1.1, deck: 1, sea: 1, keyI: 2, hemiI: 2.8, night: 0, dead: 0, land: '#cdb789', stack: '#5a5045',
  },
  // First light: the sun just clear of the sea, rose and gold under a sky still holding the night.
  sunrise: {
    ...NIGHT, zenith: '#2a3c6e', horizon: '#f2b48a', moonGlow: '#ffd2a0', moon: '#fff0d8', deep: '#1f3a52', hemi: '#8a7a8e', key: '#ffc89a', cloud: '#e9b8a8', glint: '#ffd7a8', mist: '#e8c2b0',
    dir: [0.12, 0.1, -1], discCos: 0.995, stars: 0.1, fogNear: 50, fogFar: 250, mistA: 0.22, clouds: 0.6, deck: 0.5, sea: 0.8, keyI: 2.8, hemiI: 1.6, night: 0, dead: 0, land: '#cdb789', stack: '#5a5045',
  },
  // Snow: a white sky, flakes drifting down over a cold slate sea, the far islands white.
  snow: {
    ...NIGHT, zenith: '#9aa9b6', horizon: '#dfe6ea', moonGlow: '#f4f7f8', moon: '#ffffff', deep: '#3a5864', hemi: '#dfe7ec', key: '#eef3f6', cloud: '#e6ebee', glint: '#f0f4f6', mist: '#e8eef1',
    dir: [0, 0.5, -1], disc: 0, stars: 0, fogNear: 25, fogFar: 180, mistA: 0.35, clouds: 1.1, deck: 1, sea: 0.9, keyI: 2.2, hemiI: 3, night: 0, land: '#eef2f4', stack: '#7d8790', flakes: 1,
  },
  // Spring: a soft, bright day, the far islands green again, blossom petals drifting on the breeze.
  spring: {
    ...NIGHT, zenith: '#6fa6db', horizon: '#e4efe6', moonGlow: '#fff3d6', moon: '#fffbea', deep: '#1f8080', hemi: '#d8eadc', key: '#fff1dc', cloud: '#ffffff', glint: '#fff8e8', mist: '#eef3ea',
    dir: [-0.12, 0.5, -1], discCos: 0.9986, stars: 0, fogNear: 70, fogFar: 300, mistA: 0.1, clouds: 0.5, deck: 0.6, sea: 0.75, keyI: 3.8, hemiI: 3, night: 0, dead: 0, land: '#8fbf6a', stack: '#6a5f50', flakes: 0.7, flakeCol: '#f7c6d6',
  },
  sunset: {
    ...NIGHT, zenith: '#141a46', horizon: '#e07a48', moonGlow: '#ff8f45', moon: '#ff9a4a', deep: '#14182a', hemi: '#6a4a5e', key: '#ffae6a', cloud: '#2b1a2a', glint: '#ffb066', mist: '#7a4a5a',
    dir: [-0.02, 0.13, -1], discCos: 0.995, stars: 0.2, fogNear: 40, fogFar: 230, mistA: 0.25, clouds: 0.9, deck: 0.5, sea: 0.9, keyI: 2.6, hemiI: 1.2, night: 0,
  },
  rain: {
    ...NIGHT, zenith: '#0a141c', horizon: '#22363c', moonGlow: '#2e4a50', moon: '#9fb4b8', deep: '#041214', hemi: '#20363c', key: '#7f9ca4', cloud: '#0e171c', glint: '#4f8088', mist: '#2f4a50',
    disc: 0, stars: 0, fogNear: 15, fogFar: 130, mistA: 0.4, clouds: 1.15, deck: 1, rain: 1, sea: 1.3, bolt: 0.05, keyI: 1.3, hemiI: 1.1,
  },
  storm: {
    ...NIGHT, zenith: '#05090f', horizon: '#152328', moonGlow: '#1e3036', moon: '#8aa0a4', deep: '#020a0c', hemi: '#18282e', key: '#6a8890', cloud: '#070c10', glint: '#3f6c74', mist: '#22383c',
    disc: 0, stars: 0, fogNear: 10, fogFar: 110, mistA: 0.45, clouds: 1.3, deck: 1, rain: 1.8, sea: 2.3, bolt: 1, keyI: 1.1, hemiI: 0.9,
  },
};
// The clearing a night sky turns into at the final destination: the clouds part and the moon blazes.
const DAWN = { zenith: '#04102a', horizon: '#0f3a44', moonGlow: '#a3ecf3', moon: '#f2fcff', deep: '#03181c', hemi: '#2a6470', key: '#d6f4ff', cloud: '#14212c' };

// The Forgotten Isle: whatever the weather, the island stage turns to a still, moonlit night; dark navy sky,
// charcoal sea, the moon hanging over the island ahead of the bow. Only the keys listed here are blended.
const MYSTIC = {
  zenith: '#02050c', horizon: '#0e1d27', moonGlow: '#7f9cad', moon: '#e2ebee', deep: '#030d14', hemi: '#1d3a46', key: '#a9c2d2', cloud: '#0a131a', glint: '#a9bfc8', mist: '#25363e',
  dir: [0.1, 0.45, 0.9], disc: 1, discCos: 0.9965, stars: 0.75, fogNear: 50, fogFar: 380, mistA: 0.42, clouds: 0.7, deck: 0.25, keyI: 3.4, hemiI: 2.6, night: 1, dead: 1, land: '#0a161c', stack: '#04080a',
};

// The moonlit night the expedition opens on, also offered as a weather.
WEATHER.night = { ...NIGHT, ...MYSTIC };

// Builds the sea, sky and ship into `scene` (owned by React Three Fiber). The caller drives the camera.
// The way the ship faces when it is not sailing anywhere: bow toward the viewer's left.
export const HEADING = Math.PI + 0.42;

// clear: [x, z, radius] areas the scattered archipelago keeps out of (the named islands live there).
export function createWorld(scene, { small = false, pixelRatio = 1, clear = [] } = {}) {
  const root = new THREE.Group();
  scene.add(root);
  scene.fog = new THREE.Fog(C.horizon, 30, 210);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const U = {
    uTime: { value: 0 },
    uStars: { value: 1 },
    uFlash: { value: 0 },
    uFlow: { value: new THREE.Vector2() },
    uSea: { value: 1 },
    uRain: { value: 0 },
    uFlakes: { value: 0 },
    uFlakeCol: { value: new THREE.Color() },
    uPx: { value: pixelRatio },
    uDisc: { value: 1 },
    uDiscCos: { value: NIGHT.discCos },
    uCrater: { value: 1 },
    uFog: { value: 0 },
    uShip: { value: new THREE.Vector3() },
    uShipK: { value: SHIP_SCALE },
    uMoonDir: { value: MOON.clone() },
    uZenith: { value: new THREE.Color(C.zenith) },
    uHorizon: { value: new THREE.Color(C.horizon) },
    uMoonGlow: { value: new THREE.Color(C.moonGlow) },
    uMoon: { value: new THREE.Color(C.moon) },
    uDeep: { value: new THREE.Color(C.deep) },
    uCrest: { value: new THREE.Color(C.crest) },
    uGlint: { value: new THREE.Color(C.glint) },
    uGold: { value: new THREE.Color(C.glow) },
    uWaves: { value: WAVES },
    uRipples: { value: RIPPLES },
    uPR: { value: pixelRatio },
  };

  // ---- Sky dome: gradient, moon halo and a cratered moon disc.
  const sky = new THREE.Mesh(
    track(new THREE.SphereGeometry(400, 48, 24)),
    track(new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform vec3 uMoon;
        uniform float uDisc, uDiscCos, uCrater;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = sky(d);
          float m = dot(d, uMoonDir);
          vec3 t1 = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
          vec2 uv = vec2(dot(d, t1), dot(d, cross(t1, uMoonDir))) * 36.0;
          float n = vnoise(uv) * 0.55 + vnoise(uv * 2.7) * 0.3 + vnoise(uv * 7.0) * 0.15; // maria and craters
          float limb = smoothstep(uDiscCos, 1.0, m); // limb darkening toward the edge of the disc
          vec3 disc = uMoon * 2.8 * mix(1.0, 0.7 + 0.3 * n, uCrater) * (0.82 + 0.18 * sqrt(limb)); // brighter than the sky, so it glows
          col = mix(col, disc, smoothstep(uDiscCos - 0.0003, uDiscCos + 0.0003, m) * uDisc);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })),
  );
  sky.renderOrder = -2;
  root.add(sky);

  // ---- Stars that twinkle and fade toward the horizon and the moon.
  const starCount = small ? 700 : 1600;
  const sp = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sPhase = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const th = Math.random() * Math.PI * 2;
    const y = Math.pow(Math.random(), 0.7);
    const r = Math.sqrt(1 - y * y);
    sp.set([Math.cos(th) * r * 300, y * 300, Math.sin(th) * r * 300], i * 3);
    sSize[i] = Math.random() < 0.06 ? 3.2 : 1 + Math.random() * 1.6;
    sPhase[i] = Math.random();
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
  const stars = new THREE.Points(starGeo, track(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aPhase;
      uniform float uTime, uPR, uStars; uniform vec3 uMoonDir;
      varying float vA;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPR;
        vec3 d = normalize(position);
        float tw = 0.6 + 0.4 * sin(uTime * (0.7 + aPhase * 1.6) + aPhase * 40.0);
        vA = uStars * tw * smoothstep(0.03, 0.3, d.y) * (1.0 - smoothstep(0.94, 0.99, dot(d, uMoonDir)));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(1.0, 0.95, 0.85, a * vA); }`,
  })));
  stars.renderOrder = -1;
  root.add(stars);

  // ---- Ocean: swell displaced in the vertex shader, ripples and moon glitter in the fragment shader.
  const seg = small ? 210 : 360;
  const oceanGeo = track(new THREE.PlaneGeometry(700, 700, seg, seg)); // room for the archipelago on every side
  oceanGeo.rotateX(-Math.PI / 2);
  oceanGeo.translate(0, 0, -100);
  const ocean = new THREE.Mesh(oceanGeo, track(new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */ `
      ${WAVE_GLSL}
      varying vec3 vWorld; varying float vH;
      void main() {
        vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
        vH = swell(p.xz);
        p.y += vH;
        vWorld = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${WAVE_GLSL}
      ${SKY_GLSL}
      uniform vec3 uDeep, uCrest, uGlint, uGold;
      uniform float uFog;
      uniform vec3 uShip; // x, z, heading
      uniform float uShipK; // ship scale
      uniform vec3 uMoon;
      varying vec3 vWorld; varying float vH;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 q) {
        vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      // White water around the hull and trailing astern, in ship-local coordinates.
      float shipFoam(vec2 p) {
        vec2 fwd = vec2(cos(uShip.z), -sin(uShip.z));
        vec2 d = p - uShip.xy;
        float along = dot(d, fwd), across = dot(d, vec2(-fwd.y, fwd.x));
        float e = length(vec2(along / 3.35, across / 1.0)) / uShipK;
        float ring = smoothstep(1.45, 1.0, e) * smoothstep(0.8, 1.0, e) * (0.55 + 0.7 * smoothstep(0.0, 3.0, along));
        float behind = -along - 2.9 * uShipK;
        float wake = behind > 0.0 ? smoothstep(0.5 + behind * 0.16, 0.0, abs(across)) * exp(-behind * 0.09) : 0.0;
        vec2 q = vec2(along, across);
        float n = vnoise(q * 3.0 + vec2(uTime * 0.9, 0.0)) * 0.6 + vnoise(q * 8.0 + vec2(uTime * 1.7, 0.0)) * 0.4;
        return clamp((ring + wake * 0.75) * smoothstep(0.3, 0.75, n) * 1.4, 0.0, 1.0);
      }
      // Lantern light from the windows and gun ports, broken up by the ripples it falls on.
      float shipGold(vec2 p) {
        vec2 fwd = vec2(cos(uShip.z), -sin(uShip.z));
        vec2 d = p - uShip.xy;
        float e = length(vec2(dot(d, fwd) / 3.4, dot(d, vec2(-fwd.y, fwd.x)) / 1.05)) / uShipK;
        float n = vnoise(p * 5.0 + vec2(uTime * 0.7, -uTime * 0.4));
        return smoothstep(3.2, 1.0, e) * smoothstep(0.4, 1.0, n);
      }
      void main() {
        vec2 p = vWorld.xz;
        vec2 g = vec2(0.0);
        for (int i = 0; i < 4; i++) { g += slope(uWaves[i], p) * uSea + slope(uRipples[i], p) * (0.5 + 0.5 * uSea); }
        float dist = length(cameraPosition.xz - p);
        vec3 N = normalize(mix(vec3(-g.x, 1.0, -g.y), vec3(0.0, 1.0, 0.0), smoothstep(40.0, 160.0, dist) * 0.85));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 water = uDeep + uCrest * smoothstep(0.05, 0.5, vH) * 0.05;
        vec3 col = mix(water, sky(R), fres);
        float s = max(dot(R, uMoonDir), 0.0);
        col += uGlint * (pow(s, 450.0) * 6.0 + pow(s, 50.0) * 0.75);
        col = mix(col, sky(normalize(vec3(-V.x, 0.0, -V.z))), smoothstep(40.0, 190.0, dist));
        col += uGold * shipGold(p) * 0.5;
        float cap = smoothstep(0.45, 0.85, vH) * smoothstep(1.2, 2.0, uSea) * smoothstep(0.4, 0.8, vnoise(p * 1.7 + uTime * 0.3));
        col = mix(col, vec3(0.5, 0.6, 0.63), cap * 0.6); // whitecaps breaking on the crests in a storm
        col = mix(col, uHorizon * 0.9, smoothstep(10.0, 110.0, dist) * 0.5); // teal mist lying on the sea
        col = mix(col, (uMoonGlow * 0.35 + uMoon * 0.25), shipFoam(p) * 0.75);
        col = mix(col, uHorizon * 0.55, smoothstep(4.0, 55.0, dist) * uFog); // fog bank in Uncharted Waters
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  root.add(ocean);

  // ---- Light
  const hemi = new THREE.HemisphereLight('#1a4450', '#020608', 1.0);
  root.add(hemi);
  const moonLight = new THREE.DirectionalLight('#b9e1ee', 2.4);
  moonLight.position.copy(MOON).multiplyScalar(100);
  root.add(moonLight);
  const fill = new THREE.DirectionalLight('#2c6a78', 1.2);
  fill.position.set(-6, 5, 12);
  root.add(fill);

  const glowTex = track(canvasTexture(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  }));
  const haloMat = track(new THREE.SpriteMaterial({ map: glowTex, color: C.glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));

  // ---- Ship
  const { ship, lanterns, flag, flagBase, sails, rim, lit, moonSpot, rigging } = buildShip(track, haloMat);
  const ROPE = new THREE.Color('#0e0905'), ROPE_LIT = new THREE.Color('#7d8c96'), RIM = new THREE.Color(0.55, 0.66, 0.82);
  ship.rotation.order = 'YZX'; // added to the scene by World.jsx, so it can take pointer events
  ship.scale.setScalar(SHIP_SCALE);
  // Mirror image of the ship in the sea: a flipped, see-through copy drawn after the water (ignoring its depth,
  // since it lies "under" it) and before the ship, so the real hull still covers it at the waterline.
  // shortcut: it also shows through anything else in front of it (e.g. a nearby rock); a real Reflector pass would fix that.
  ship.traverse((o) => { o.renderOrder = 2; });
  const reflection = ship.clone();
  const mirrorMats = new Map();
  reflection.traverse((o) => {
    if (o.isLight || o.isSprite) { o.visible = false; return; }
    if (!o.material) return;
    if (!mirrorMats.has(o.material)) {
      mirrorMats.set(o.material, track(Object.assign(o.material.clone(), {
        transparent: false, blending: THREE.CustomBlending, opacity: 0.38, depthFunc: THREE.AlwaysDepth, depthWrite: false,
      })));
    }
    o.material = mirrorMats.get(o.material);
    o.renderOrder = 1;
  });
  reflection.scale.y = -SHIP_SCALE;
  root.add(reflection);

  // ---- Islands on the horizon, one with a fire burning on it.
  const islandMat = track(new THREE.MeshStandardMaterial({ color: '#0a1b25', roughness: 1 }));
  [[[26, 9, 12], [-40, -1.6, -95], 1], [[14, 6, 8], [-12, -1.2, -125], 2], [[11, 4, 6], [45, -1, -150], 3]].forEach(([s, p, seed]) => {
    const m = new THREE.Mesh(islandGeo(track, seed), islandMat);
    m.scale.set(...s);
    m.position.set(...p);
    root.add(m);
  });
  const shadowMat = track(new THREE.MeshBasicMaterial({ color: '#010405', transparent: true }));
  const rockMat = track(new THREE.MeshStandardMaterial({ color: '#04090b', roughness: 1 }));
  // ---- An uncharted archipelago: islands scattered all round the horizon, half lost in the fog,
  // crowned with sea stacks and dead trees; a few show a light nobody can explain.
  const rnd = seeded(2024);
  const isleTrees = [4, 5, 6].map((seed) => track(deadTree(seed)));
  const ghostMat = track(haloMat.clone());
  ghostMat.color.set(C.glint);
  const isleCount = small ? 10 : 16;
  for (let i = 0; i < isleCount; i++) {
    const a = (i / isleCount) * Math.PI * 2 + rnd() * 0.3, r = 65 + rnd() * 95;
    const x = Math.cos(a) * r, z = Math.sin(a) * r - 30;
    if (clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) continue;
    const w = 9 + rnd() * 24, h = 3 + rnd() * 9;
    const m = new THREE.Mesh(islandGeo(track, 10 + i), islandMat);
    m.scale.set(w, h, w * (0.45 + rnd() * 0.4));
    m.rotation.y = rnd() * 6;
    m.position.set(x, -1.2, z);
    root.add(m);
    if (rnd() < 0.55) { // a jagged spire of rock
      const sh = h * (1.2 + rnd());
      const st = new THREE.Mesh(track(seaStack(20 + i, sh)), rockMat);
      st.position.set(x + (rnd() - 0.5) * w * 0.5, -0.5, z + (rnd() - 0.5) * w * 0.3);
      st.scale.setScalar(1 + w / 20);
      root.add(st);
    }
    for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) {
      const t = new THREE.Mesh(isleTrees[(i + k) % 3], shadowMat);
      t.position.set(x + (rnd() - 0.5) * w * 0.6, h * 0.7 - 1.2, z + (rnd() - 0.5) * w * 0.25);
      t.scale.setScalar(1.4 + rnd() * 1.6);
      t.rotation.y = rnd() * 6;
      root.add(t);
    }
    if (i % 4 === 1) {
      const g = new THREE.Sprite(i % 8 === 1 ? ghostMat : haloMat);
      g.position.set(x, h * 0.8, z);
      g.scale.setScalar(4 + rnd() * 3);
      root.add(g);
    }
  }

  const fire = new THREE.Sprite(track(haloMat.clone()));
  fire.position.set(-37, 5.5, -93);
  fire.scale.setScalar(5);
  root.add(fire);

  // ---- Clouds drifting across the moon.
  const cloudTex = track(canvasTexture(256, 128, (g) => {
    for (let i = 0; i < 9; i++) {
      const x = 50 + Math.random() * 156, y = 50 + Math.random() * 40, r = 25 + Math.random() * 35;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 128);
    }
  }));
  // Storm clouds: a ragged ring around the moon that slowly turns, a few strands crossing its face.
  const mT1 = new THREE.Vector3().crossVectors(MOON, new THREE.Vector3(0, 1, 0)).normalize();
  const mT2 = new THREE.Vector3().crossVectors(mT1, MOON).normalize();
  const cloudCount = small ? 14 : 22;
  const clouds = Array.from({ length: cloudCount }, (_, i) => {
    const strand = i < 2;
    const base = strand ? 0.35 : 0.75 + Math.random() * 0.22;
    const mat = track(new THREE.SpriteMaterial({ map: cloudTex, color: NIGHT.cloud, transparent: true, opacity: base, depthWrite: false, fog: false }));
    const c = new THREE.Sprite(mat);
    if (strand) c.scale.set(80, 7, 1);
    else c.scale.set(55 + Math.random() * 50, 22 + Math.random() * 18, 1);
    c.userData = { base, ang: (i / cloudCount) * Math.PI * 2 + Math.random() * 0.4, r: strand ? 3 + i * 9 : 46 + Math.random() * 40, spin: (Math.random() < 0.5 ? -1 : 1) * (0.004 + Math.random() * 0.006) };
    root.add(c);
    return c;
  });
  const placeCloud = (c) => {
    const u = c.userData;
    const r = u.r + (u.part || 0);
    c.position.copy(MOON).multiplyScalar(200).addScaledVector(mT1, Math.cos(u.ang) * r * 1.3).addScaledVector(mT2, Math.sin(u.ang) * r * 0.8);
  };
  clouds.forEach(placeCloud);

  // A cloud deck spread across the whole sky (the ring above only gathers round the sun or moon).
  // Fixed directions from the camera, like the sky dome, so it reads as far away; each weather sets how much shows.
  const deckRnd = seeded(77);
  // Cumulus: puffs heaped on a flat base, the base shaded grey, so each reads as a cloud and not as haze.
  const cumulus = track(canvasTexture(256, 128, (g) => {
    for (let i = 0; i < 22; i++) {
      const r = 14 + deckRnd() * 30, x = 30 + deckRnd() * 196, y = 104 - r * 0.55 - deckRnd() * 22 * (1 - Math.abs(x - 128) / 128);
      const p = g.createRadialGradient(x, y, 0, x, y, r);
      p.addColorStop(0, 'rgba(255,255,255,1)');
      p.addColorStop(0.65, 'rgba(255,255,255,0.85)');
      p.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = p;
      g.fillRect(0, 0, 256, 128);
    }
    g.globalCompositeOperation = 'source-atop';
    const shade = g.createLinearGradient(0, 40, 0, 106);
    shade.addColorStop(0, 'rgba(120,135,150,0)');
    shade.addColorStop(1, 'rgba(120,135,150,0.55)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 256, 128);
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(0, 106, 256, 22); // flat base
  }));
  const deckAxis = new THREE.Vector3(0, 1, 0);
  const deck = Array.from({ length: small ? 18 : 30 }, () => {
    const mat = track(new THREE.SpriteMaterial({ map: cumulus, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    const c = new THREE.Sprite(mat);
    const az = deckRnd() * Math.PI * 2, el = 0.08 + deckRnd() * 0.5; // from just above the horizon to high overhead
    c.userData = { dir: new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), base: 0.8 + deckRnd() * 0.2, drift: 0.004 + deckRnd() * 0.004 };
    const w = 50 + deckRnd() * 60;
    c.scale.set(w, w * 0.5, 1);
    c.renderOrder = -1;
    root.add(c);
    return c;
  });

  // Teal mist drifting low over the water.
  const mistMat = track(new THREE.SpriteMaterial({ map: cloudTex, color: NIGHT.mist, transparent: true, opacity: NIGHT.mistA, depthWrite: false }));

  // Rain: streaks in a box that follows the camera; the shader makes them fall and wraps them round.
  const rainN = small ? 1500 : 4000;
  const rp = new Float32Array(rainN * 6), rEnd = new Float32Array(rainN * 2), rSeed = new Float32Array(rainN * 2);
  for (let i = 0; i < rainN; i++) {
    const x = (Math.random() - 0.5) * 70, y = Math.random() * 40, z = (Math.random() - 0.5) * 70, k = Math.random();
    rp.set([x, y, z, x, y, z], i * 6);
    rEnd.set([0, 1], i * 2);
    rSeed.set([k, k], i * 2);
  }
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rEnd, 1));
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rSeed, 1));
  const rain = new THREE.LineSegments(rainGeo, track(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aEnd, aSeed;
      uniform float uTime, uRain;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * (22.0 + aSeed * 8.0), 40.0) - 14.0;
        p += vec3(-0.3, 1.0, 0.0) * aEnd; // a short streak, slanted by the wind
        vA = step(aSeed, uRain * 0.55) * (0.35 - aEnd * 0.25); // denser rain shows more streaks
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { if (vA <= 0.0) discard; gl_FragColor = vec4(0.66, 0.76, 0.8, vA); }`,
  })));
  rain.frustumCulled = false;
  root.add(rain);

  // Snow or blossom petals: soft points drifting down and swaying in a box that follows the camera, like the rain.
  const flakeN = small ? 1200 : 3000;
  const fp0 = new Float32Array(flakeN * 3), fSeed = new Float32Array(flakeN);
  for (let i = 0; i < flakeN; i++) {
    fp0.set([(Math.random() - 0.5) * 70, Math.random() * 40, (Math.random() - 0.5) * 70], i * 3);
    fSeed[i] = Math.random();
  }
  const flakeGeo = track(new THREE.BufferGeometry());
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(fp0, 3));
  flakeGeo.setAttribute('aSeed', new THREE.BufferAttribute(fSeed, 1));
  const flakes = new THREE.Points(flakeGeo, track(new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime, uFlakes, uPx;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * (1.2 + aSeed * 0.9), 40.0) - 14.0;
        p.x += sin(uTime * 0.7 + aSeed * 40.0) * 1.4;
        p.z += cos(uTime * 0.5 + aSeed * 30.0) * 1.4;
        vA = step(aSeed, uFlakes * 0.8);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uPx * (0.6 + aSeed * 0.8) * 34.0 / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFlakeCol;
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vA;
        if (a <= 0.0) discard;
        gl_FragColor = vec4(uFlakeCol, a * 0.9);
      }`,
  })));
  flakes.frustumCulled = false;
  root.add(flakes);
  const mist = Array.from({ length: small ? 18 : 34 }, () => {
    const m = new THREE.Sprite(mistMat);
    const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 80;
    m.position.set(Math.cos(a) * r, 0.6 + Math.random() * 4.5, Math.sin(a) * r - 25);
    m.scale.set(40 + Math.random() * 30, 6 + Math.random() * 4, 1);
    m.userData.speed = 0.3 + Math.random() * 0.5;
    root.add(m);
    return m;
  });

  // Coast silhouettes: black sea stacks and twisted, dead trees, fading into the fog.
  const trees = [1, 2, 3].map((seed) => track(deadTree(seed)));
  [[24, -45, 6, 1], [29, -52, 9, 2], [-48, -55, 11, 3], [-43, -50, 5, 4], [62, -82, 8, 5], [-16, -72, 7, 6], [-62, -70, 6, 7]].forEach(([x, z, h, seed]) => {
    if (clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) return;
    const m = new THREE.Mesh(track(seaStack(seed, h)), rockMat);
    m.position.set(x, -0.5, z);
    root.add(m);
    if (seed % 3 !== 1) {
      const t = new THREE.Mesh(trees[seed % 3], shadowMat);
      t.position.set(x, h * 0.92 - 0.5, z);
      t.scale.setScalar(1.3 + (seed % 2) * 0.6);
      t.rotation.y = seed;
      root.add(t);
    }
  });
  [[-44, 5.6, -96, 2.6], [-36, 6.2, -93, 2], [-13, 3.6, -125, 2.2], [44, 2.2, -150, 1.8], [-40, 6.8, -90, 1.6]].forEach(([x, y, z, k], i) => {
    const t = new THREE.Mesh(trees[i % 3], shadowMat);
    t.position.set(x, y, z);
    t.scale.setScalar(k);
    t.rotation.y = i * 1.7;
    root.add(t);
  });

  // ---- Wings: moonlit gulls circling the masts, and great dark creatures wheeling across the moon.
  const birdMat = track(new THREE.MeshBasicMaterial({ color: '#010406', side: THREE.DoubleSide, fog: false }));
  const gullMat = track(new THREE.MeshBasicMaterial({ color: '#9fb6ba', side: THREE.DoubleSide }));
  const birds = Array.from({ length: 17 }, (_, i) => {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3));
    const b = new THREE.Mesh(g, i >= 11 ? birdMat : gullMat);
    b.frustumCulled = false; // vertices are rewritten every frame, so the bounds never are
    b.userData = { off: i * 1.3, dx: (i % 3) * 2.2 + Math.random(), dy: Math.floor(i / 2) * 1.1 + Math.random() * 0.5, big: i >= 11 };
    root.add(b);
    return b;
  });
  const moonAt = new THREE.Vector3();

  // ---- Per-frame update, called from React Three Fiber's frame loop (no loop of its own).
  const fwd = new THREE.Vector3();
  const flowStep = new THREE.Vector2();
  const side = new THREE.Vector3();
  // A weather as live values: colours become THREE.Colors, dir a unit vector, the rest stay numbers.
  const live = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k,
    typeof v === 'string' ? new THREE.Color(v) : Array.isArray(v) ? new THREE.Vector3(...v).normalize() : v]));
  const targets = Object.fromEntries(Object.entries(WEATHER).map(([k, v]) => [k, live(v)]));
  const W = live(WEATHER.tropical); // the weather right now, easing toward the chosen one
  const dawn = live(DAWN);
  const MY = live(MYSTIC);
  const V = live(WEATHER.tropical); // W blended toward MYSTIC by the island stage
  const COLS = ['zenith', 'horizon', 'moonGlow', 'moon', 'deep', 'hemi', 'key', 'cloud'];
  const out = Object.fromEntries(COLS.map((k) => [k, new THREE.Color()]));
  let flash = 0;

  // shipAt: where the ship floats. dawn 0..1 turns night into sunrise, fog 0..1 rolls in a fog bank,
  // mystic 0..1 turns any weather to the Forgotten Isle's moonlit night, speed: how fast the sea runs past the hull,
  // glow 0..1 brightens the lanterns (pointer hovering the ship). weather: a key of WEATHER, eased into
  // over a few seconds (at once with snap). onLightning: called when lightning strikes.
  // Steering after the pointer: where it points on the sea, and how far the ship may stray toward it.
  const pointerRay = new THREE.Raycaster(), seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const aim = new THREE.Vector3(), aimOff = new THREE.Vector3();
  const REACH = 6;
  const wrapTurn = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // to -PI..PI
  function update(t, dt, camera, { shipAt, heading = HEADING, dawn: d = 0, fog = 0, mystic = 0, speed = 1, glow = 0, weather = 'tropical', snap = false, onLightning, steer = { x: 0, y: 0 } }) {
    U.uTime.value = t;

    const goal = targets[weather] || targets.tropical;
    const k = snap ? 1 : 1 - Math.exp(-dt * 0.8);
    for (const key in W) {
      const v = W[key];
      if (typeof v === 'number') W[key] = v + (goal[key] - v) * k;
      else if (v.isVector3) v.lerp(goal[key], k).normalize();
      else v.lerp(goal[key], k);
    }
    for (const key in W) {
      const v = W[key], to = MY[key] ?? v;
      if (typeof v === 'number') V[key] = v + (to - v) * mystic;
      else if (v.isVector3) V[key].copy(v).lerp(to, mystic).normalize();
      else V[key].copy(v).lerp(to, mystic);
    }
    const dd = d * V.night; // only a night sky clears to the blazing moon
    COLS.forEach((c) => out[c].copy(V[c]).lerp(dawn[c], dd));

    // Ship rides the swell: height from its centre, pitch and roll from bow/stern and port/starboard samples.
    const sx = shipAt.x, sz = shipAt.z;
    fwd.set(Math.cos(heading), 0, -Math.sin(heading));
    side.set(-fwd.z, 0, fwd.x);
    // Under way: the sea flows back past the hull at a slow walking pace, so the ship makes headway
    // while staying where every camera shot expects it. Summed frame by frame, so turning doesn't jump it.
    if (!snap) U.uFlow.value.addScaledVector(flowStep.set(fwd.x, fwd.z), dt * SPEED * speed);
    const fx = U.uFlow.value.x, fz = U.uFlow.value.y;
    const at = (v, k) => swell(sx + v.x * k + fx, sz + v.z * k + fz, t, V.sea);
    ship.position.set(sx, swell(sx + fx, sz + fz, t, V.sea) * 0.8 - 0.05 * SHIP_SCALE, sz);
    sails.forEach((m, i) => { m.scale.z = 1 + 0.07 * Math.sin(t * 1.3 + i * 0.7) + 0.03 * Math.sin(t * 3.1 + i); });
    ship.rotation.y = heading;
    const L = 3 * SHIP_SCALE, B = 0.9 * SHIP_SCALE;
    ship.rotation.z = Math.atan2(at(fwd, L) - at(fwd, -L), 2 * L) * 0.8;
    ship.rotation.x = -Math.atan2(at(side, B) - at(side, -B), 2 * B) * 0.7;
    // Sailing toward the pointer (steer: eased screen position, -1..1): find the spot on the sea under it,
    // move toward it (at most REACH from the ship's course, so it never runs into an island or out of shot)
    // and turn the bow to face it, heeling a little into the turn.
    pointerRay.setFromCamera(steer, camera);
    if (pointerRay.ray.intersectPlane(seaPlane, aim)) {
      aimOff.set(aim.x - sx, 0, aim.z - sz);
      if (aimOff.length() > REACH) aimOff.setLength(REACH);
    }
    ship.position.x += aimOff.x;
    ship.position.z += aimOff.z;
    const turn = THREE.MathUtils.smoothstep(aimOff.length(), 0.5, 3) * wrapTurn(Math.atan2(-aimOff.z, aimOff.x) - heading);
    ship.rotation.y += turn * 0.6;
    ship.rotation.x += turn * 0.08;
    U.uShip.value.set(ship.position.x, ship.position.z, ship.rotation.y); // foam and glint follow the steered hull
    // Mirrored about the water line (0.05 * SHIP_SCALE above the ship's origin): pitch and roll flip sign.
    reflection.position.set(ship.position.x, ship.position.y + 0.1 * SHIP_SCALE, ship.position.z);
    reflection.rotation.set(-ship.rotation.x, ship.rotation.y, -ship.rotation.z, 'YZX');

    // How dark the scene is (0 by day, 1 by night, rain or storm), from the eased ambient light, so the ship's
    // own light fades in and out with the weather instead of switching.
    const amb = (0.2126 * out.hemi.r + 0.7152 * out.hemi.g + 0.0722 * out.hemi.b) * V.hemiI;
    const dark = 1 - smooth(amb, 0.3, 1.2);
    const f = U.uFlash.value; // lightning
    rim.value.copy(RIM).multiplyScalar(0.3 * dark + 0.8 * f);
    moonSpot.intensity = 1.4 * dark + 5 * f;
    rigging.color.copy(ROPE).lerp(ROPE_LIT, 0.5 * dark + 0.5 * Math.min(1, f));
    lit.forEach((m) => { m.roughness = m.userData.rough * (1 - 0.45 * Math.min(1, V.rain)); }); // wet sheen in the rain
    lanterns.forEach((l, i) => { l.intensity = l.userData.base * (1 + glow * 1.6 + dark * 0.8) * (0.82 + 0.18 * Math.sin(t * 11 + i * 2) * Math.sin(t * 6.3 + i)); });
    fire.material.opacity = 0.55 + 0.25 * Math.sin(t * 9) * Math.sin(t * 4.1);

    const fp = flag.geometry.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = flagBase[i * 3];
      fp.setZ(i, Math.sin(x * 5 - t * 7) * 0.1 * x + Math.sin(x * 9 - t * 11) * 0.02 * x);
    }
    fp.needsUpdate = true;
    flag.geometry.computeVertexNormals();

    clouds.forEach((c) => {
      c.userData.ang += c.userData.spin * dt;
      c.userData.part = d * 40; // the storm parts at the final destination
      placeCloud(c);
      c.material.opacity = c.userData.base * (1 - 0.55 * dd) * V.clouds;
    });
    mist.forEach((m) => {
      m.position.x += m.userData.speed * dt;
      if (m.position.x > 100) m.position.x = -100;
    });
    moonAt.copy(camera.position).addScaledVector(V.dir, 150); // the great wings wheel across the sun, tied to the camera like the sky
    birds.forEach((b, i) => {
      const u = b.userData;
      const arr = b.geometry.attributes.position.array;
      if (u.big) {
        const a = t * 0.06 + u.off;
        b.position.copy(moonAt).addScaledVector(mT1, Math.cos(a) * 30).addScaledVector(mT2, Math.sin(a * 1.7) * 10 + 3);
        b.lookAt(camera.position);
        const w = 2.2 + (i % 3) * 0.6, f = Math.sin(t * 2.6 + u.off) * 0.45 * w;
        // two swept, bat-like wings meeting at the body (the second pair of triangles stays empty)
        arr.set([0, 0, 0, -w, f, 0, -0.45 * w, -0.12 * w, 0, 0, 0, 0, 0.45 * w, -0.12 * w, 0, w, f, 0]);
      } else {
        // Gulls wheel round the masts, gliding, with a few beats now and then.
        const a = t * 0.2 + u.off * 0.55, r = 9 + (i % 4) * 2.5;
        b.position.set(sx + Math.cos(a) * r, 12 + u.dy * 0.8 + Math.sin(t * 0.5 + u.off) * 0.8, sz + Math.sin(a) * r * 0.7);
        b.lookAt(camera.position);
        const w = 0.5, beat = Math.sin(t * 0.7 + u.off) > 0.4 ? 1 : 0.15;
        const f = Math.sin(t * 6 + u.off) * 0.35 * w * beat;
        // crooked gull wing: shoulder up to the wrist, then the hand angled down to the tip
        const wing = (k) => [0, 0, 0, k * 0.45 * w, 0.22 * w + f, 0, k * 0.35 * w, -0.06 * w, 0, k * 0.45 * w, 0.22 * w + f, 0, k * w, f * 1.6 - 0.04 * w, 0, k * 0.35 * w, -0.06 * w, 0];
        arr.set([...wing(-1), ...wing(1)]);
      }
      b.geometry.attributes.position.needsUpdate = true;
    });

    // Lightning: a sudden flicker over sky and sea that dies away fast.
    if (!snap && V.bolt > 0.01 && Math.random() < dt * V.bolt * 0.15) { flash = 1; onLightning?.(); }
    flash = Math.max(0, flash - dt * 2.5);
    U.uFlash.value = flash * (0.6 + 0.4 * Math.sin(t * 60)) * Math.min(1, V.bolt * 4);

    // Apply the weather (and, for a night sky, the clearing at the final destination).
    U.uZenith.value.copy(out.zenith);
    U.uHorizon.value.copy(out.horizon);
    U.uMoonGlow.value.copy(out.moonGlow);
    U.uMoon.value.copy(out.moon);
    U.uDeep.value.copy(out.deep);
    U.uGlint.value.copy(V.glint);
    U.uMoonDir.value.copy(V.dir);
    U.uDisc.value = Math.max(V.disc, dd);
    U.uDiscCos.value = V.discCos;
    U.uCrater.value = V.night;
    U.uSea.value = V.sea;
    U.uRain.value = V.rain;
    hemi.color.copy(out.hemi);
    hemi.intensity = V.hemiI + U.uFlash.value * 2.5;
    moonLight.color.copy(out.key);
    moonLight.intensity = V.keyI;
    moonLight.position.copy(V.dir).multiplyScalar(100);
    clouds.forEach((c) => c.material.color.copy(out.cloud));
    deck.forEach((c) => {
      c.userData.dir.applyAxisAngle(deckAxis, c.userData.drift * dt); // the deck drifts slowly round the sky
      c.position.copy(camera.position).addScaledVector(c.userData.dir, 190);
      c.material.color.copy(out.cloud);
      c.material.opacity = c.userData.base * V.deck;
      c.visible = V.deck > 0.01;
    });
    mistMat.color.copy(V.mist);
    mistMat.opacity = V.mistA;
    shadowMat.opacity = V.dead; // the dead, twisted trees belong to the dark weathers
    shadowMat.visible = V.dead > 0.02;
    islandMat.color.copy(V.land); // the scattered islands and sea stacks take the weather's colours
    rockMat.color.copy(V.stack);
    U.uStars.value = V.stars * (1 - 0.3 * d);
    U.uFog.value = fog;
    scene.fog.color.copy(U.uHorizon.value);
    scene.fog.near = THREE.MathUtils.lerp(V.fogNear, 4, fog);
    scene.fog.far = THREE.MathUtils.lerp(V.fogFar, 55, fog);
    rain.position.copy(camera.position);
    rain.visible = V.rain > 0.01;
    U.uFlakes.value = V.flakes;
    U.uFlakeCol.value.copy(V.flakeCol);
    flakes.position.copy(camera.position);
    flakes.visible = V.flakes > 0.01;

    sky.position.copy(camera.position);
  }

  return {
    ship,
    glowTex,
    update,
    dispose() {
      scene.remove(root);
      scene.fog = null;
      disposables.forEach((x) => x.dispose());
    },
  };
}

// Tiny seeded random, so every visit grows the same trees and rocks.
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// A leafless, wind-twisted tree: bent limbs that fork and thin out, merged into one geometry.
function deadTree(seed) {
  const rnd = seeded(seed * 97);
  const UP = new THREE.Vector3(0, 1, 0);
  const parts = [];
  const limb = (start, dir, len, r, depth) => {
    const p = start.clone(), d = dir.clone();
    for (let k = 0; k < 3; k++) {
      d.add(new THREE.Vector3(rnd() - 0.5 + 0.25, (rnd() - 0.4) * 0.4, rnd() - 0.5).multiplyScalar(0.55)).normalize(); // leans with the wind
      const seg = len / 3;
      const g = new THREE.CylinderGeometry(r * 0.72, r, seg, 5, 1);
      g.translate(0, seg / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d));
      g.translate(p.x, p.y, p.z);
      parts.push(g);
      p.addScaledVector(d, seg);
      r *= 0.72;
    }
    if (depth > 0) {
      const n = 2 + (rnd() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) limb(p, d.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.5, rnd() - 0.5)).normalize(), len * 0.62, r, depth - 1);
    }
  };
  limb(new THREE.Vector3(), UP, 3.2, 0.2, 3);
  const g = mergeGeometries(parts);
  parts.forEach((x) => x.dispose());
  return g;
}

// A jagged sea stack rising out of the water.
function seaStack(seed, h) {
  const rnd = seeded(seed * 31);
  const g = new THREE.CylinderGeometry(0.6 + rnd() * 0.8, 2.2 + rnd() * 1.5, h, 8, 6);
  g.translate(0, h / 2, 0);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const y = a.getY(i), k = 1 + Math.sin(y * 1.7 + seed) * 0.18 + (rnd() - 0.5) * 0.35;
    a.setX(i, a.getX(i) * k);
    a.setZ(i, a.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export function islandGeo(track, seed) {
  let g = new THREE.IcosahedronGeometry(1, 5);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const a = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.z * 2.7 + seed * 2) * 0.2 + Math.sin(v.x * 7.3 + v.z * 5.1 + seed) * 0.06;
    v.multiplyScalar(1 + n);
    if (v.y < 0) v.y *= 0.2;
    a.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return track(g);
}

// Skull and crossbones drawn around (cx, cy) at scale k, in `bone` on a `dark` ground.
function jollyRoger(g, cx, cy, k, bone, dark) {
  g.save();
  g.translate(cx - 128 * k, cy - 100 * k);
  g.scale(k, k);
  g.strokeStyle = g.fillStyle = bone;
    g.lineCap = 'round';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(92, 100); g.lineTo(164, 140);
    g.moveTo(164, 100); g.lineTo(92, 140);
    g.stroke();
    [[88, 98], [88, 142], [168, 98], [168, 142]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); });
    g.beginPath(); g.arc(128, 68, 32, 0, Math.PI * 2); g.fill();
    g.fillRect(110, 84, 36, 22);
    g.fillStyle = dark;
    g.beginPath(); g.arc(116, 66, 8, 0, Math.PI * 2); g.arc(140, 66, 8, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(128, 76); g.lineTo(123, 86); g.lineTo(133, 86); g.fill();
    g.fillRect(119, 96, 2, 10); g.fillRect(127, 96, 2, 10); g.fillRect(135, 96, 2, 10);
  g.restore();
}

function flagTexture() {
  return canvasTexture(256, 160, (g) => {
    g.fillStyle = '#0b0b0d';
    g.fillRect(0, 0, 256, 160);
    jollyRoger(g, 128, 100, 1, '#E6D5B8', '#0b0b0d');
  });
}

// Clean cream canvas (kind: 'plain' | 'skull' | 'stripe'): sewn cloths, a bolt-rope edge, and either
// the Jolly Roger or bold red-and-black stripes. Also used as its own bump map.
function sailTexture(kind) {
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#f1e6cc';
    g.fillRect(0, 0, w, h);
    if (kind === 'stripe') {
      for (let x = 0; x < w; x += 64) { g.fillStyle = (x / 64) % 2 ? '#1c1414' : '#b3261e'; g.fillRect(x, 0, 64, h); }
    }
    for (let i = 0; i < 1500; i++) { // fibre
      g.fillStyle = `rgba(120,95,60,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 14);
    }
    // sewn cloths: a faint seam every cloth
    for (let x = 40; x < w; x += 48) { g.fillStyle = 'rgba(90,70,40,0.18)'; g.fillRect(x, 0, 2, h); }
    // bolt rope round the edges
    g.strokeStyle = '#6b4a2a'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
    if (kind === 'skull') jollyRoger(g, 256, 250, 1.9, '#141010', '#f1e6cc');
  });
  t.anisotropy = 4;
  return t;
}

// Hull planking: strakes of slightly different boards, grain, caulked seams, staggered butt joints, trenails.
function plankTexture() {
  const t = canvasTexture(512, 512, (g, w, h) => {
    const rows = 16, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -Math.random() * 200;
      while (x < w) {
        const len = 140 + Math.random() * 160;
        const l = 32 + Math.random() * 14;
        g.fillStyle = `hsl(${24 + Math.random() * 6}, ${45 + Math.random() * 10}%, ${l}%)`; // warm polished timber
        g.fillRect(x, r * rh, len, rh);
        for (let k = 0; k < 6; k++) { // grain
          g.strokeStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.12})`;
          g.lineWidth = 0.6 + Math.random();
          const y0 = r * rh + Math.random() * rh;
          g.beginPath();
          g.moveTo(x, y0);
          for (let s = 0; s <= len; s += 20) g.lineTo(x + s, y0 + Math.sin(s * 0.05 + k) * 1.5);
          g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(x, r * rh, 2, rh); // butt joint
        g.fillStyle = 'rgba(0,0,0,0.5)';
        for (const yy of [0.3, 0.7]) { g.beginPath(); g.arc(x + 7, r * rh + rh * yy, 1.3, 0, Math.PI * 2); g.fill(); }
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.85)'; g.fillRect(0, r * rh, w, 2); // caulked seam
    }
    for (let i = 0; i < 40; i++) { // salt and wear
      g.fillStyle = `rgba(200,190,170,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 80, 2 + Math.random() * 6);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// The ship is a big galleon: everything is modelled at 1 and the whole ship scaled up.
const SHIP_SCALE = 1.6;
const SPEED = 0.45; // headway, world units per second

// Half the hull's width at (x along the keel, y height): a pinched bow, tapered stern, rounded bilge,
// and tumblehome (the sides curving back in toward the deck), as on a real galleon.
const smooth = THREE.MathUtils.smoothstep;
const halfBeam = (x, y) => {
  const bow = x > 1.0 ? 1 - Math.pow(Math.min((x - 1.0) / 2.4, 1), 1.8) * 0.9 : 1;
  const stern = x < -2.3 ? 1 - (-2.3 - x) * 0.25 : 1;
  const keel = THREE.MathUtils.lerp(0.18, 1, Math.pow(smooth(y, -0.75, 0.55), 0.6));
  const tumble = 1 - 0.13 * smooth(y, 0.7, 1.8);
  return bow * stern * keel * tumble;
};

function buildShip(track, haloMat) {
  const ship = new THREE.Group();
  const planks = track(plankTexture());
  const wood = track(new THREE.MeshStandardMaterial({ color: '#6b5c47', roughness: 0.9 }));
  const hullMat = track(new THREE.MeshStandardMaterial({ map: planks, bumpMap: planks, bumpScale: 2.5, roughness: 0.82, vertexColors: true }));
  const darkWood = track(new THREE.MeshStandardMaterial({ color: '#3a3227', roughness: 0.9 }));
  const brass = track(new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.35, metalness: 0.8 }));
  const sail = (kind) => {
    const tex = track(sailTexture(kind));
    return track(new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.6, roughness: 0.9, side: THREE.DoubleSide }));
  };
  const sailMat = sail('plain');
  const skullSailMat = sail('skull');
  const stripeSailMat = sail('stripe');
  const jibMat = track(new THREE.MeshStandardMaterial({ color: '#f1e6cc', roughness: 0.9, side: THREE.DoubleSide }));
  const red = track(new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.5 }));
  const iron = track(new THREE.MeshStandardMaterial({ color: '#1d1d21', roughness: 0.45, metalness: 0.7 }));
  const glowMat = track(new THREE.MeshBasicMaterial({ color: C.glow }));
  // Rim light: a cool edge glow that grows where a surface turns away from the camera, so it follows the
  // ship's own shape. One shared colour, set each frame by how dark the weather is (and lightning).
  const rim = { value: new THREE.Color(0, 0, 0) };
  const withRim = (s) => {
    s.uniforms.uRim = rim;
    s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);');
  };
  const lit = [hullMat, wood, darkWood, red, sailMat, skullSailMat, stripeSailMat, jibMat];
  lit.forEach((m) => { m.onBeforeCompile = withRim; m.userData.rough = m.roughness; });
  // Cool moonlight from high astern onto the sails and upper works; off by day.
  const moonSpot = new THREE.SpotLight('#b8c8e0', 0, 0, 0.7, 0.8, 0);
  moonSpot.position.set(-3, 12, 5);
  moonSpot.target.position.set(0, 3.5, 0);
  ship.add(moonSpot, moonSpot.target);
  const UP = new THREE.Vector3(0, 1, 0);
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  const deck = 1.08;

  const spar = (a, b, r, mat = darkWood) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.75, r, d.length(), 7)), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    ship.add(m);
    return m;
  };

  // Hull: a side profile extruded across the beam, then pinched into a bow and a V-shaped keel.
  const s = new THREE.Shape();
  s.moveTo(-3.1, 1.75);
  s.lineTo(-1.9, 1.75);
  s.lineTo(-1.7, 1.15);
  s.quadraticCurveTo(0.6, 1.0, 2.4, 1.1);
  s.lineTo(3.3, 1.5);
  s.quadraticCurveTo(3.1, 0.2, 2.2, -0.35);
  s.quadraticCurveTo(0, -0.75, -2.5, -0.5);
  s.lineTo(-3.2, 0.35);
  s.closePath();
  let hull = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 18 });
  hull.translate(0, 0, -0.85);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, p.getZ(i) * halfBeam(x, y));
  }
  hull.deleteAttribute('normal');
  hull.deleteAttribute('uv');
  const merged = track(mergeVertices(hull));
  hull.dispose();
  merged.computeVertexNormals();
  {
    const pos = merged.attributes.position, nrm = merged.attributes.normal;
    const uv = new Float32Array(pos.count * 2), col = new Float32Array(pos.count * 3);
    const S = 1 / 1.9; // one texture tile = 16 strakes ~ 1.9 units
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ny = Math.abs(nrm.getY(i)), nx = Math.abs(nrm.getX(i));
      if (ny > 0.75) uv.set([x * S, z * S], i * 2); // deck: planks run fore and aft
      else if (nx > 0.75) uv.set([z * S, y * S], i * 2); // transom
      else uv.set([x * S, y * S], i * 2); // sides
      const k = y < 0.12 ? 0.32 : y < 0.2 ? 0.32 + (y - 0.12) / 0.08 * 0.68 : 1; // tar below the waterline
      col.set([k, k * 0.95, k * 0.9], i * 3);
    }
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  ship.add(new THREE.Mesh(merged, hullMat));

  // Bulwarks: stanchions and a cap rail following the sheer and the narrowing bow.
  const sheer = (x) => (x < 2.4 ? 1.12 : 1.12 + (x - 2.4) * 0.42);
  for (const sd of [1, -1]) {
    let prev = null;
    for (let x = -1.65; x <= 2.95; x += 0.23) {
      const z = sd * (0.95 * halfBeam(x, sheer(x)) - 0.03), top = V(x, sheer(x) + 0.26, z);
      spar(V(x, sheer(x), z), top, 0.018, wood);
      if (prev) spar(prev, top, 0.022, wood);
      prev = top;
    }
  }

  // Red wale stripe, glowing gun ports, and a cannon run out of each one.
  const portGeo = track(new THREE.PlaneGeometry(0.17, 0.12));
  const barrelGeo = track(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 8));
  barrelGeo.rotateX(Math.PI / 2);
  [[0.6, -1.45, 6], [0.34, -1.7, 7]].forEach(([y, x0, n]) => { // upper and lower gun decks
    for (let k = 0; k < n; k++) {
      const x = x0 + k * 0.55, hb = 0.95 * halfBeam(x, y);
      for (const sd of [1, -1]) {
        const m = new THREE.Mesh(portGeo, glowMat);
        m.position.set(x, y, sd * (hb + 0.01));
        if (sd < 0) m.rotation.y = Math.PI;
        ship.add(m);
        const glow = new THREE.Sprite(haloMat); // lamplight spilling from the gun decks
        glow.position.set(x, y, sd * (hb + 0.05));
        glow.scale.setScalar(0.5);
        ship.add(glow);
        const gun = new THREE.Mesh(barrelGeo, iron);
        gun.position.set(x, y, sd * (hb + 0.11));
        ship.add(gun);
      }
    }
  });
  // Broad red band trimmed in gold, laid in short segments so it hugs the curving hull.
  const band = (y, hgt, mat, out) => {
    for (const sd of [1, -1]) {
      for (let x = -1.7; x < 2.6; x += 0.1) {
        const a = V(x, y, sd * (0.95 * halfBeam(x, y) + out)), b = V(x + 0.1, y, sd * (0.95 * halfBeam(x + 0.1, y) + out));
        const m = new THREE.Mesh(track(new THREE.BoxGeometry(a.distanceTo(b) + 0.01, hgt, 0.02)), mat);
        m.position.copy(a).lerp(b, 0.5);
        m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        ship.add(m);
      }
    }
  };
  band(0.86, 0.22, red, 0.01);
  band(0.98, 0.035, brass, 0.02);
  band(0.74, 0.035, brass, 0.02);
  // Stern windows
  const winGeo = track(new THREE.PlaneGeometry(0.22, 0.26));
  [-0.42, 0, 0.42].forEach((z) => {
    const m = new THREE.Mesh(winGeo, glowMat);
    m.position.set(-3.33, 1.3, z);
    m.rotation.y = -Math.PI / 2;
    ship.add(m);
    const glow = new THREE.Sprite(haloMat);
    glow.position.set(-3.4, 1.3, z);
    glow.scale.setScalar(0.8);
    ship.add(glow);
  });
  // Quarter-gallery windows along the stern castle.
  const qGeo = track(new THREE.PlaneGeometry(0.16, 0.2));
  for (const sd of [1, -1]) {
    [-2.95, -2.6, -2.25].forEach((x) => {
      const m = new THREE.Mesh(qGeo, glowMat);
      m.position.set(x, 1.42, sd * (0.95 * halfBeam(x, 1.42) + 0.01));
      if (sd < 0) m.rotation.y = Math.PI;
      ship.add(m);
      const glow = new THREE.Sprite(haloMat);
      glow.position.set(x, 1.42, sd * (0.95 * halfBeam(x, 1.42) + 0.06));
      glow.scale.setScalar(0.5);
      ship.add(glow);
    });
  }

  // Masts and spars
  const masts = [[1.7, 5.4], [0, 6.1], [-1.9, 4.4]];
  masts.forEach(([x, h]) => spar(V(x, deck - 0.3), V(x, deck + h), 0.08));
  const nest = new THREE.Mesh(track(new THREE.CylinderGeometry(0.27, 0.2, 0.24, 12)), darkWood);
  nest.position.set(1.7, deck + 4.98, 0);
  ship.add(nest);
  spar(V(3.2, 1.45), V(5.4, 2.35), 0.06);
  // Figurehead: a golden sunburst on the bow, facing forward.
  const sun = new THREE.Group();
  const disc = new THREE.Mesh(track(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 24)), track(new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.4, metalness: 0.3 })));
  disc.rotation.z = Math.PI / 2;
  sun.add(disc);
  const rayGeo = track(new THREE.ConeGeometry(0.09, 0.26, 6));
  const rayMat = track(new THREE.MeshStandardMaterial({ color: '#e8742a', roughness: 0.5 }));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2, ray = new THREE.Mesh(rayGeo, rayMat);
    ray.position.set(0, Math.cos(a) * 0.4, Math.sin(a) * 0.4);
    ray.rotation.x = a; // cone points outward from the disc
    sun.add(ray);
  }
  sun.position.set(3.4, 1.4, 0);
  ship.add(sun);

  // Square sails, bellied forward by the wind from astern.
  const sailGeo = (w, h, belly) => {
    const g = track(new THREE.PlaneGeometry(w, h, 10, 8));
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i) / (w / 2), v = a.getY(i) / (h / 2);
      a.setZ(i, belly * (1 - u * u) * (1 - ((v + 0.2) / 1.2) ** 2));
    }
    g.computeVertexNormals();
    return g;
  };
  const rig = [
    [1.7, [[2.4, 1.5, 1.6], [1.9, 1.3, 3.25], [1.4, 0.9, 4.35]]],
    [0, [[2.8, 1.7, 1.8], [2.2, 1.5, 3.7], [1.6, 1.0, 5.1]]],
    [-1.9, [[2.0, 1.3, 1.9], [1.5, 1.1, 3.35]]],
  ];
  const sails = [];
  const yardEnds = [];
  rig.forEach(([mx, set]) => {
    set.forEach(([w, h, y]) => {
      for (const sd of [1, -1]) yardEnds.push([V(mx + 0.1, deck + y + h / 2, sd * (w / 2 + 0.15)), mx, sd]);
      const m = new THREE.Mesh(sailGeo(w, h, 0.32), mx === 0 && y === 1.8 ? skullSailMat : mx < 0 ? stripeSailMat : sailMat);
      sails.push(m);
      m.position.set(mx + 0.12, deck + y, 0);
      m.rotation.y = Math.PI / 2;
      ship.add(m);
      spar(V(mx + 0.1, deck + y + h / 2, -(w / 2 + 0.15)), V(mx + 0.1, deck + y + h / 2, w / 2 + 0.15), 0.035);
    });
  });
  const jib = track(new THREE.BufferGeometry().setFromPoints([V(5.2, 2.3), V(1.85, deck + 4.0), V(2.4, deck + 0.55)]));
  jib.computeVertexNormals();
  ship.add(new THREE.Mesh(jib, jibMat));
  const jib2 = track(new THREE.BufferGeometry().setFromPoints([V(5.35, 2.33), V(1.78, deck + 4.9), V(3.0, deck + 0.75)]));
  jib2.computeVertexNormals();
  ship.add(new THREE.Mesh(jib2, jibMat));
  const spanker = new THREE.Shape();
  spanker.moveTo(-1.98, deck + 0.7);
  spanker.lineTo(-1.98, deck + 3.1);
  spanker.lineTo(-3.45, deck + 2.55);
  spanker.lineTo(-3.75, deck + 0.75);
  spanker.closePath();
  ship.add(new THREE.Mesh(track(new THREE.ShapeGeometry(spanker)), jibMat));
  spar(V(-1.95, deck + 3.1), V(-3.5, deck + 2.52), 0.03); // gaff
  spar(V(-1.95, deck + 0.68), V(-3.85, deck + 0.72), 0.035); // boom

  // Rigging
  const tops = masts.map(([x, h]) => V(x, deck + h));
  const lines = [
    tops[0], V(5.4, 2.35), tops[1], tops[0], tops[1], V(-3.0, 1.8), tops[2], V(-3.1, 1.8), tops[1], V(1.7, deck + 2.4),
  ];
  masts.forEach(([x, h]) => {
    const head = V(x, deck + h * 0.8);
    for (const sd of [1, -1]) {
      const feet = [-0.45, -0.25, -0.05, 0.15].map((dx) => V(x + dx, deck + 0.3, sd * 0.93));
      feet.forEach((f) => lines.push(head, f));
      for (let t = 0.07; t < 0.8; t += 0.06) { // ratlines: the rope ladder across the shrouds
        lines.push(feet[0].clone().lerp(head, t), feet[3].clone().lerp(head, t));
      }
    }
  });
  // Long ropes: braces sagging from every yard-arm down to the rail, and a few frayed ends hanging loose.
  const sag = (a, b, drop, outward = 0) => {
    const mid = a.clone().lerp(b, 0.5).add(V(0, -drop, outward));
    let prev = a;
    for (let k = 1; k <= 10; k++) {
      const t = k / 10;
      const q = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(b, t * t);
      lines.push(prev, q);
      prev = q;
    }
  };
  yardEnds.forEach(([end, mx, sd], i) => {
    sag(end, V(mx - 0.6, deck + 0.35, sd * 0.9), 0.35, sd * 0.25);
    if (i % 3 === 0) sag(end, end.clone().add(V(-0.15, -1.3 - (i % 4) * 0.25, sd * 0.1)), 0.05, sd * 0.12);
  });
  sag(tops[0], tops[1], 0.4);
  sag(tops[1], tops[2], 0.35);
  const rigging = track(new THREE.LineBasicMaterial({ color: '#0e0905', transparent: true, opacity: 0.85 }));
  ship.add(new THREE.LineSegments(track(new THREE.BufferGeometry().setFromPoints(lines)), rigging));

  // Jolly Roger on the main mast, streaming forward with the wind.
  const flagGeo = track(new THREE.PlaneGeometry(1.7, 1.06, 16, 8));
  flagGeo.translate(0.85, 0, 0);
  const flagTex = track(flagTexture());
  const flag = new THREE.Mesh(flagGeo, track(new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 1 })));
  flag.position.set(0.05, deck + 6.1 - 0.55, 0);
  ship.add(flag);

  // Treasure chest lashed to the quarterdeck.
  const chest = new THREE.Group();
  chest.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.28, 0.34)), wood));
  const lid = new THREE.Mesh(track(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 12, 1, false, 0, Math.PI)), wood);
  lid.rotation.set(0, 0, Math.PI / 2);
  lid.position.y = 0.14;
  chest.add(lid);
  const bandGeo = track(new THREE.BoxGeometry(0.05, 0.3, 0.36));
  [-0.15, 0.15].forEach((x) => {
    const band = new THREE.Mesh(bandGeo, brass);
    band.position.x = x;
    chest.add(band);
  });
  chest.position.set(-2.4, 1.92, 0);
  ship.add(chest);

  // Lanterns: a bright bulb, a soft halo and a warm light that flickers.
  const bulbGeo = track(new THREE.SphereGeometry(0.075, 10, 8));
  const lanterns = [[3.25, 1.78, 0], [-3.25, 2.05, 0.6], [-3.25, 2.05, -0.6], [0.9, 1.6, 0]].map(([x, y, z], i) => {
    const bulb = new THREE.Mesh(bulbGeo, glowMat);
    bulb.position.set(x, y, z);
    ship.add(bulb);
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(bulb.position);
    halo.scale.setScalar(i === 3 ? 0.6 : 1.3);
    ship.add(halo);
    const light = new THREE.PointLight(C.glow, 6, 8, 2);
    light.userData.base = 6;
    light.position.copy(bulb.position);
    ship.add(light);
    return light;
  });

  return { ship, lanterns, sails, flag, flagBase: Float32Array.from(flagGeo.attributes.position.array), rim, lit, moonSpot, rigging };
}
