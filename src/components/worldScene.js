import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const C = {
  zenith: '#020614', horizon: '#0a2a31', deep: '#021014', crest: '#1d6b68',
  gold: '#D6A84F', parch: '#E6D5B8', glow: '#F4B942', moon: '#e4f5ff', moonGlow: '#79c6d6', glint: '#5fe3d6',
};

// An enormous full moon sits up and to the right, behind the ship, so its light path runs across the water to the viewer.
const MOON = new THREE.Vector3(0.34, 0.22, -1).normalize();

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
const swell = (x, z, t) => WAVES.reduce((h, w) => h + w.z * Math.sin(w.w * (w.x * x + w.y * z) - omega(w.w) * t), 0);

const SKY_GLSL = /* glsl */ `
  uniform vec3 uMoonDir, uZenith, uHorizon, uMoonGlow;
  vec3 sky(vec3 d) {
    float h = clamp(d.y, 0.0, 1.0);
    vec3 col = mix(uHorizon, uZenith, pow(h, 0.45));
    float m = max(dot(d, uMoonDir), 0.0);
    return col + uMoonGlow * (pow(m, 6.0) * 0.14 + pow(m, 40.0) * 0.55 + pow(m, 170.0) * 1.4);
  }
`;
const WAVE_GLSL = /* glsl */ `
  uniform vec4 uWaves[4];
  uniform vec4 uRipples[4];
  uniform float uTime;
  float omega(float k) { return sqrt(9.8 * k) * 0.55; }
  float swell(vec2 p) {
    float h = 0.0;
    for (int i = 0; i < 4; i++) { vec4 w = uWaves[i]; h += w.z * sin(w.w * dot(w.xy, p) - omega(w.w) * uTime); }
    return h;
  }
  vec2 slope(vec4 w, vec2 p) { return w.z * w.w * cos(w.w * dot(w.xy, p) - omega(w.w) * uTime) * w.xy; }
`;

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// Night palette, and the dawn it turns into at the final destination.
// Storm night, and the clearing it turns into at the final destination: the clouds part and the moon blazes.
const NIGHT = { zenith: C.zenith, horizon: C.horizon, moonGlow: C.moonGlow, moon: C.moon, deep: C.deep, hemi: '#1a4450', key: '#b9e1ee', cloud: '#0b131c' };
const DAWN = { zenith: '#04102a', horizon: '#0f3a44', moonGlow: '#a3ecf3', moon: '#f2fcff', deep: '#03181c', hemi: '#2a6470', key: '#d6f4ff', cloud: '#14212c' };

// Builds the sea, sky and ship into `scene` (owned by React Three Fiber). The caller drives the camera.
export function createWorld(scene, { small = false, pixelRatio = 1 } = {}) {
  const root = new THREE.Group();
  scene.add(root);
  scene.fog = new THREE.Fog(C.horizon, 30, 170);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const U = {
    uTime: { value: 0 },
    uStars: { value: 1 },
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
          vec2 uv = vec2(dot(d, t1), dot(d, cross(t1, uMoonDir))) * 55.0;
          float n = vnoise(uv) * 0.55 + vnoise(uv * 2.7) * 0.3 + vnoise(uv * 7.0) * 0.15; // maria and craters
          float limb = smoothstep(0.9943, 1.0, m); // limb darkening toward the edge of the disc
          col = mix(col, uMoon * 1.9 * (0.7 + 0.3 * n) * (0.82 + 0.18 * sqrt(limb)), smoothstep(0.99425, 0.99465, m)); // brighter than the sky, so it glows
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
  const seg = small ? 140 : 240;
  const oceanGeo = track(new THREE.PlaneGeometry(420, 420, seg, seg));
  oceanGeo.rotateX(-Math.PI / 2);
  oceanGeo.translate(0, 0, -150);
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
        return smoothstep(2.4, 1.0, e) * smoothstep(0.45, 1.0, n);
      }
      void main() {
        vec2 p = vWorld.xz;
        vec2 g = vec2(0.0);
        for (int i = 0; i < 4; i++) { g += slope(uWaves[i], p) + slope(uRipples[i], p); }
        float dist = length(cameraPosition.xz - p);
        vec3 N = normalize(mix(vec3(-g.x, 1.0, -g.y), vec3(0.0, 1.0, 0.0), smoothstep(40.0, 160.0, dist) * 0.85));
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 water = uDeep + uCrest * smoothstep(0.05, 0.5, vH) * 0.05;
        vec3 col = mix(water, sky(R), fres);
        float s = max(dot(R, uMoonDir), 0.0);
        col += uGlint * (pow(s, 450.0) * 5.0 + pow(s, 60.0) * 0.45);
        col = mix(col, sky(normalize(vec3(-V.x, 0.0, -V.z))), smoothstep(40.0, 190.0, dist));
        col += uGold * shipGold(p) * 0.22;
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
  const { ship, lanterns, flag, flagBase, sails } = buildShip(track, haloMat);
  ship.rotation.order = 'YZX'; // added to the scene by World.jsx, so it can take pointer events
  ship.scale.setScalar(SHIP_SCALE);

  // ---- Islands on the horizon, one with a fire burning on it.
  const islandMat = track(new THREE.MeshStandardMaterial({ color: '#0a1b25', roughness: 1 }));
  [[[26, 9, 12], [-40, -1.6, -95], 1], [[14, 6, 8], [-12, -1.2, -125], 2], [[11, 4, 6], [45, -1, -150], 3]].forEach(([s, p, seed]) => {
    const m = new THREE.Mesh(islandGeo(track, seed), islandMat);
    m.scale.set(...s);
    m.position.set(...p);
    root.add(m);
  });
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

  // Teal mist drifting low over the water.
  const mistMat = track(new THREE.SpriteMaterial({ map: cloudTex, color: '#1c5058', transparent: true, opacity: 0.22, depthWrite: false }));
  const mist = Array.from({ length: small ? 12 : 22 }, () => {
    const m = new THREE.Sprite(mistMat);
    const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 80;
    m.position.set(Math.cos(a) * r, 0.8 + Math.random() * 2.2, Math.sin(a) * r - 25);
    m.scale.set(40 + Math.random() * 30, 6 + Math.random() * 4, 1);
    m.userData.speed = 0.3 + Math.random() * 0.5;
    root.add(m);
    return m;
  });

  // Coast silhouettes: black sea stacks and twisted, dead trees, fading into the fog.
  const shadowMat = track(new THREE.MeshBasicMaterial({ color: '#010405' }));
  const rockMat = track(new THREE.MeshStandardMaterial({ color: '#04090b', roughness: 1 }));
  const trees = [1, 2, 3].map((seed) => track(deadTree(seed)));
  [[24, -45, 6, 1], [29, -52, 9, 2], [-48, -55, 11, 3], [-43, -50, 5, 4], [62, -82, 8, 5], [-16, -72, 7, 6], [-62, -70, 6, 7]].forEach(([x, z, h, seed]) => {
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

  // ---- A small flock crossing the sky.
  const birdMat = track(new THREE.LineBasicMaterial({ color: '#02070b' }));
  const birds = Array.from({ length: 11 }, (_, i) => {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const l = new THREE.Line(g, birdMat);
    l.userData = { off: i * 1.3, dx: (i % 3) * 2.2 + Math.random(), dy: Math.floor(i / 2) * 1.1 + Math.random() * 0.5 };
    root.add(l);
    return l;
  });

  // ---- Per-frame update, called from React Three Fiber's frame loop (no loop of its own).
  const heading = Math.PI + 0.42;
  const fwd = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const pal = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, new THREE.Color(v)]));
  const night = pal(NIGHT), dawn = pal(DAWN);
  const mixInto = (target, k, d) => target.copy(night[k]).lerp(dawn[k], d);

  // shipAt: where the ship floats. dawn 0..1 turns night into sunrise, fog 0..1 rolls in a fog bank,
  // glow 0..1 brightens the lanterns (pointer hovering the ship).
  function update(t, dt, camera, { shipAt, dawn: d = 0, fog = 0, glow = 0 }) {
    U.uTime.value = t;

    // Ship rides the swell: height from its centre, pitch and roll from bow/stern and port/starboard samples.
    const sx = shipAt.x, sz = shipAt.z;
    const at = (v, k) => swell(sx + v.x * k, sz + v.z * k, t);
    ship.position.set(sx, swell(sx, sz, t) * 0.8 - 0.05 * SHIP_SCALE, sz);
    U.uShip.value.set(sx, sz, heading);
    sails.forEach((m, i) => { m.scale.z = 1 + 0.07 * Math.sin(t * 1.3 + i * 0.7) + 0.03 * Math.sin(t * 3.1 + i); });
    ship.rotation.y = heading;
    const L = 3 * SHIP_SCALE, B = 0.9 * SHIP_SCALE;
    ship.rotation.z = Math.atan2(at(fwd, L) - at(fwd, -L), 2 * L) * 0.8;
    ship.rotation.x = -Math.atan2(at(side, B) - at(side, -B), 2 * B) * 0.7;

    lanterns.forEach((l, i) => { l.intensity = l.userData.base * (1 + glow * 1.6) * (0.82 + 0.18 * Math.sin(t * 11 + i * 2) * Math.sin(t * 6.3 + i)); });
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
      c.material.opacity = c.userData.base * (1 - 0.55 * d);
    });
    mist.forEach((m) => {
      m.position.x += m.userData.speed * dt;
      if (m.position.x > 100) m.position.x = -100;
    });
    birds.forEach((b, i) => {
      const u = b.userData;
      const x = ((t * 1.6 + 40) % 160) - 80 + u.dx;
      b.position.set(x, 15 + u.dy + Math.sin(t * 0.6 + u.off) * 0.6, i > 5 ? -90 : -48);
      const f = Math.sin(t * 7 + u.off) * 0.35;
      b.geometry.attributes.position.array.set([-0.7, f, 0, 0, -0.05, 0, 0.7, f, 0]);
      b.geometry.attributes.position.needsUpdate = true;
    });

    // Storm to clearing: sky and water brighten under the moon as the clouds draw back.
    ['zenith', 'horizon', 'moonGlow', 'moon', 'deep'].forEach((k) => mixInto(U[`u${k[0].toUpperCase()}${k.slice(1)}`].value, k, d));
    mixInto(hemi.color, 'hemi', d);
    mixInto(moonLight.color, 'key', d);
    clouds.forEach((c) => mixInto(c.material.color, 'cloud', d));
    U.uStars.value = 1 - 0.3 * d;
    U.uFog.value = fog;
    scene.fog.color.copy(U.uHorizon.value);
    scene.fog.near = 30 - fog * 26;
    scene.fog.far = 170 - fog * 115;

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

// Weathered dark canvas: sewn cloths, a reef band with reef points, bolt-rope edge, grime toward the foot,
// and a few small tears at the foot (cut out via alpha). Also used as its own bump map.
function sailTexture(skull) {
  const t = canvasTexture(512, 512, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#3b403f');
    base.addColorStop(0.7, '#272c2c');
    base.addColorStop(1, '#171b1b');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // fibre and stains
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '160,140,110'},${Math.random() * 0.06})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 14);
    }
    for (let i = 0; i < 7; i++) {
      const x = Math.random() * w, y = h * (0.3 + Math.random() * 0.7), r = 20 + Math.random() * 60;
      const st = g.createRadialGradient(x, y, 0, x, y, r);
      st.addColorStop(0, 'rgba(15,10,5,0.25)');
      st.addColorStop(1, 'rgba(15,10,5,0)');
      g.fillStyle = st;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // sewn cloths: dark seam with a light double stitch either side
    for (let x = 40; x < w; x += 48) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 0, 3, h);
      g.fillStyle = 'rgba(190,170,140,0.12)'; g.fillRect(x - 3, 0, 1, h); g.fillRect(x + 5, 0, 1, h);
    }
    // reef band and reef points
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 70, w, 10);
    g.fillStyle = 'rgba(200,180,150,0.35)';
    for (let x = 14; x < w; x += 26) g.fillRect(x, 80, 2, 14);
    // bolt rope round the edges
    g.strokeStyle = 'rgba(20,14,8,0.8)'; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
    if (skull) jollyRoger(g, 256, 250, 1.9, '#d8d2c0', '#272c2c');
    // ragged foot and small tears
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 10) g.lineTo(x, h - 4 - Math.random() * (Math.random() < 0.2 ? 60 : 12)); // centuries of wear
    g.lineTo(w, h);
    g.fill();
    if (!skull) {
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.ellipse(60 + Math.random() * 390, 260 + Math.random() * 180, 2 + Math.random() * 3, 6 + Math.random() * 10, Math.random() * 0.6, 0, Math.PI * 2);
        g.fill();
      }
    }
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
        const l = 26 + Math.random() * 14;
        g.fillStyle = `hsl(${24 + Math.random() * 8}, ${30 + Math.random() * 12}%, ${l}%)`;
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
const SHIP_SCALE = 1.4;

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
  const wood = track(new THREE.MeshStandardMaterial({ color: '#2c1c11', roughness: 0.85 }));
  const hullMat = track(new THREE.MeshStandardMaterial({ map: planks, bumpMap: planks, bumpScale: 2.5, roughness: 0.82, vertexColors: true }));
  const darkWood = track(new THREE.MeshStandardMaterial({ color: '#1b120b', roughness: 0.9 }));
  const brass = track(new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.35, metalness: 0.8 }));
  const sail = (skull) => {
    const tex = track(sailTexture(skull));
    return track(new THREE.MeshStandardMaterial({
      map: tex, bumpMap: tex, bumpScale: 1.5, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide, emissive: '#0d3236', emissiveIntensity: 0.4, // ghostly
    }));
  };
  const sailMat = sail(false);
  const skullSailMat = sail(true);
  const jibMat = track(new THREE.MeshStandardMaterial({ color: '#272c2c', roughness: 1, side: THREE.DoubleSide, emissive: '#0d3236', emissiveIntensity: 0.4 }));
  const red = track(new THREE.MeshStandardMaterial({ color: '#6e1810', roughness: 0.6 }));
  const iron = track(new THREE.MeshStandardMaterial({ color: '#1d1d21', roughness: 0.45, metalness: 0.7 }));
  const glowMat = track(new THREE.MeshBasicMaterial({ color: C.glow }));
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
      const weed = y > 0.12 && y < 0.5 ? 1 - Math.abs(y - 0.3) / 0.2 : 0; // a green-black stain of weed at the waterline
      col.set([k * (1 - weed * 0.45), k * (0.95 - weed * 0.15), k * (0.9 - weed * 0.35)], i * 3);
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
  const waleGeo = track(new THREE.BoxGeometry(4.2, 0.05, 0.02));
  for (const sd of [1, -1]) {
    const wale = new THREE.Mesh(waleGeo, red);
    wale.position.set(-0.4, 0.85, sd * (0.95 * halfBeam(0, 0.85) + 0.005));
    ship.add(wale);
  }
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
      const m = new THREE.Mesh(sailGeo(w, h, 0.32), mx === 0 && y === 1.8 ? skullSailMat : sailMat);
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
  ship.add(new THREE.LineSegments(
    track(new THREE.BufferGeometry().setFromPoints(lines)),
    track(new THREE.LineBasicMaterial({ color: '#0e0905', transparent: true, opacity: 0.85 })),
  ));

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

  return { ship, lanterns, sails, flag, flagBase: Float32Array.from(flagGeo.attributes.position.array) };
}
