import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = {
  zenith: '#040c13', horizon: '#1b3954', deep: '#04101a', crest: '#477C78',
  gold: '#D6A84F', parch: '#E6D5B8', glow: '#F4B942', moon: '#f6eedc', moonGlow: '#d8c7a4',
};

// Moon sits up and to the right, behind the ship, so its light path runs across the water toward the viewer.
const MOON = new THREE.Vector3(0.36, 0.27, -1).normalize();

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
    return col + uMoonGlow * (pow(m, 6.0) * 0.1 + pow(m, 60.0) * 0.35 + pow(m, 700.0) * 0.8);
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

export function createHeroScene(canvas, { still = false } = {}) {
  const small = window.innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(C.zenith);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.horizon, 30, 170);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);

  const disposables = [];
  const track = (x) => { disposables.push(x); return x; };

  const U = {
    uTime: { value: 0 },
    uMoonDir: { value: MOON },
    uZenith: { value: new THREE.Color(C.zenith) },
    uHorizon: { value: new THREE.Color(C.horizon) },
    uMoonGlow: { value: new THREE.Color(C.moonGlow) },
    uMoon: { value: new THREE.Color(C.moon) },
    uDeep: { value: new THREE.Color(C.deep) },
    uCrest: { value: new THREE.Color(C.crest) },
    uGlint: { value: new THREE.Color(C.glow) },
    uWaves: { value: WAVES },
    uRipples: { value: RIPPLES },
    uPR: { value: renderer.getPixelRatio() },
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
          vec2 uv = vec2(dot(d, t1), dot(d, cross(t1, uMoonDir))) * 260.0;
          float n = vnoise(uv) * 0.55 + vnoise(uv * 2.7) * 0.3;
          col = mix(col, uMoon * (0.78 + 0.32 * n), smoothstep(0.99925, 0.9994, m));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })),
  );
  sky.renderOrder = -2;
  scene.add(sky);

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
      uniform float uTime, uPR; uniform vec3 uMoonDir;
      varying float vA;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPR;
        vec3 d = normalize(position);
        float tw = 0.6 + 0.4 * sin(uTime * (0.7 + aPhase * 1.6) + aPhase * 40.0);
        vA = tw * smoothstep(0.03, 0.3, d.y) * (1.0 - smoothstep(0.94, 0.99, dot(d, uMoonDir)));
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(1.0, 0.95, 0.85, a * vA); }`,
  })));
  stars.renderOrder = -1;
  scene.add(stars);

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
      uniform vec3 uDeep, uCrest, uGlint;
      varying vec3 vWorld; varying float vH;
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
        col += uGlint * (pow(s, 1400.0) * 9.0 + pow(s, 160.0) * 0.5);
        col = mix(col, sky(normalize(vec3(-V.x, 0.0, -V.z))), smoothstep(40.0, 190.0, dist));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  scene.add(ocean);

  // ---- Light
  scene.add(new THREE.HemisphereLight('#36597a', '#07131D', 1.1));
  const moonLight = new THREE.DirectionalLight('#d9d2c0', 2.2);
  moonLight.position.copy(MOON).multiplyScalar(100);
  scene.add(moonLight);
  const fill = new THREE.DirectionalLight('#5d7f9e', 0.7);
  fill.position.set(-6, 5, 12);
  scene.add(fill);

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
  const { ship, lanterns, flag, flagBase } = buildShip(track, haloMat);
  ship.rotation.order = 'YZX';
  scene.add(ship);

  // ---- Islands on the horizon, one with a fire burning on it.
  const islandMat = track(new THREE.MeshStandardMaterial({ color: '#0a1b25', roughness: 1 }));
  [[[26, 9, 12], [-40, -1.6, -95], 1], [[14, 6, 8], [-12, -1.2, -125], 2], [[11, 4, 6], [45, -1, -150], 3]].forEach(([s, p, seed]) => {
    const m = new THREE.Mesh(islandGeo(track, seed), islandMat);
    m.scale.set(...s);
    m.position.set(...p);
    scene.add(m);
  });
  const fire = new THREE.Sprite(track(haloMat.clone()));
  fire.position.set(-37, 5.5, -93);
  fire.scale.setScalar(5);
  scene.add(fire);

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
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const mat = track(new THREE.SpriteMaterial({ map: cloudTex, color: '#3b5874', transparent: true, opacity: 0.35 + Math.random() * 0.25, depthWrite: false, fog: false }));
    const c = new THREE.Sprite(mat);
    c.position.set(-160 + i * 40 + Math.random() * 20, 30 + Math.random() * 45, -190 - Math.random() * 40);
    c.scale.set(70 + Math.random() * 40, 22 + Math.random() * 10, 1);
    c.userData.speed = 0.6 + Math.random() * 0.8;
    scene.add(c);
    return c;
  });

  // ---- A small flock crossing the sky.
  const birdMat = track(new THREE.LineBasicMaterial({ color: '#02070b' }));
  const birds = Array.from({ length: 6 }, (_, i) => {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const l = new THREE.Line(g, birdMat);
    l.userData = { off: i * 1.3, dx: (i % 3) * 2.2 + Math.random(), dy: Math.floor(i / 2) * 1.1 + Math.random() * 0.5 };
    scene.add(l);
    return l;
  });

  // ---- State driven from outside
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const state = { progress: 0, intro: still ? 1 : 0 };
  const layout = { shipX: 4.6, shipZ: 0, camZ: 15, camY: 2.6 };
  const heading = Math.PI + 0.42;
  const fwd = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const lookAt = new THREE.Vector3();

  let running = false;
  let raf = 0;
  let t = 0;
  let last = performance.now();

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    Object.assign(layout, w < 768
      ? { shipX: 0.4, shipZ: -6, camZ: 17, camY: 2.2 }
      : w < 1100 ? { shipX: 2.4, shipZ: -2, camZ: 16, camY: 2.5 } : { shipX: 4.6, shipZ: 0, camZ: 15, camY: 2.6 });
    camera.updateProjectionMatrix();
    if (!running) render();
  };

  const render = () => {
    const now = performance.now();
    t += Math.min((now - last) / 1000, 0.05); // clamp so resuming after a pause doesn't jump
    last = now;
    U.uTime.value = t;
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;
    const { progress: pr, intro } = state;

    // Ship rides the swell: height from its centre, pitch and roll from bow/stern and port/starboard samples.
    const sx = layout.shipX, sz = layout.shipZ;
    const at = (d, k) => swell(sx + d.x * k, sz + d.z * k, t);
    ship.position.set(sx, swell(sx, sz, t) * 0.8 - 0.05, sz);
    ship.rotation.y = heading;
    ship.rotation.z = Math.atan2(at(fwd, 3) - at(fwd, -3), 6) * 0.8;
    ship.rotation.x = -Math.atan2(at(side, 0.9) - at(side, -0.9), 1.8) * 0.7;

    lanterns.forEach((l, i) => { l.intensity = l.userData.base * (0.82 + 0.18 * Math.sin(t * 11 + i * 2) * Math.sin(t * 6.3 + i)); });
    fire.material.opacity = 0.55 + 0.25 * Math.sin(t * 9) * Math.sin(t * 4.1);

    const fp = flag.geometry.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = flagBase[i * 3];
      fp.setZ(i, Math.sin(x * 5 - t * 7) * 0.1 * x + Math.sin(x * 9 - t * 11) * 0.02 * x);
    }
    fp.needsUpdate = true;
    flag.geometry.computeVertexNormals();

    clouds.forEach((c) => {
      c.position.x += c.userData.speed * 0.02;
      if (c.position.x > 200) c.position.x = -200;
    });
    birds.forEach((b) => {
      const u = b.userData;
      const x = ((t * 1.6 + 40) % 160) - 80 + u.dx;
      b.position.set(x, 17 + u.dy + Math.sin(t * 0.6 + u.off) * 0.6, -48);
      const f = Math.sin(t * 7 + u.off) * 0.35;
      b.geometry.attributes.position.array.set([-0.7, f, 0, 0, -0.05, 0, 0.7, f, 0]);
      b.geometry.attributes.position.needsUpdate = true;
    });

    // Camera: dolly in on intro, rise as the visitor scrolls away, drift with the pointer.
    const out = 1 - intro;
    camera.position.set(mouse.x * 0.8, layout.camY + out * 3 + pr * 4 + mouse.y * 0.35, layout.camZ + out * 7);
    lookAt.set(layout.shipX * 0.35, 2.1 - pr * 1.2, -4);
    camera.lookAt(lookAt);
    sky.position.copy(camera.position);
    renderer.toneMappingExposure = (0.05 + intro * 1.55) * (1 - pr * 0.45);

    renderer.render(scene, camera);
  };

  resize();
  window.addEventListener('resize', resize);

  const loop = () => { render(); raf = requestAnimationFrame(loop); };

  return {
    state,
    setPointer(nx, ny) { mouse.tx = nx; mouse.ty = ny; },
    play() { if (still || running) return; running = true; last = performance.now(); loop(); },
    pause() { running = false; cancelAnimationFrame(raf); },
    renderOnce: render,
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}

function islandGeo(track, seed) {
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

function flagTexture() {
  return canvasTexture(256, 160, (g) => {
    g.fillStyle = '#0b0b0d';
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = g.fillStyle = '#E6D5B8';
    g.lineCap = 'round';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(92, 100); g.lineTo(164, 140);
    g.moveTo(164, 100); g.lineTo(92, 140);
    g.stroke();
    [[88, 98], [88, 142], [168, 98], [168, 142]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); });
    g.beginPath(); g.arc(128, 68, 32, 0, Math.PI * 2); g.fill();
    g.fillRect(110, 84, 36, 22);
    g.fillStyle = '#0b0b0d';
    g.beginPath(); g.arc(116, 66, 8, 0, Math.PI * 2); g.arc(140, 66, 8, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(128, 76); g.lineTo(123, 86); g.lineTo(133, 86); g.fill();
    g.fillRect(119, 96, 2, 10); g.fillRect(127, 96, 2, 10); g.fillRect(135, 96, 2, 10);
  });
}

function buildShip(track, haloMat) {
  const ship = new THREE.Group();
  const wood = track(new THREE.MeshStandardMaterial({ color: '#3a2617', roughness: 0.8 }));
  const darkWood = track(new THREE.MeshStandardMaterial({ color: '#1b120b', roughness: 0.9 }));
  const brass = track(new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.35, metalness: 0.8 }));
  const sailMat = track(new THREE.MeshStandardMaterial({ color: C.parch, roughness: 1, side: THREE.DoubleSide, emissive: '#3a2810', emissiveIntensity: 0.55 }));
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
    const bow = x > 1.0 ? 1 - Math.pow(Math.min((x - 1.0) / 2.4, 1), 1.8) * 0.9 : 1;
    const stern = x < -2.3 ? 1 - (-2.3 - x) * 0.25 : 1;
    const keel = THREE.MathUtils.lerp(0.25, 1, THREE.MathUtils.smoothstep(y, -0.75, 0.7));
    p.setZ(i, p.getZ(i) * bow * stern * keel);
  }
  hull.deleteAttribute('normal');
  hull.deleteAttribute('uv');
  const merged = track(mergeVertices(hull));
  hull.dispose();
  merged.computeVertexNormals();
  ship.add(new THREE.Mesh(merged, wood));

  // Gold wale stripe and glowing gun ports along both sides.
  const portGeo = track(new THREE.PlaneGeometry(0.17, 0.12));
  for (let k = 0; k < 6; k++) {
    for (const sd of [1, -1]) {
      const m = new THREE.Mesh(portGeo, glowMat);
      m.position.set(-1.45 + k * 0.55, 0.6, sd * 0.95);
      if (sd < 0) m.rotation.y = Math.PI;
      ship.add(m);
    }
  }
  const waleGeo = track(new THREE.BoxGeometry(4.2, 0.05, 0.02));
  for (const sd of [1, -1]) {
    const wale = new THREE.Mesh(waleGeo, brass);
    wale.position.set(-0.4, 0.85, sd * 0.94);
    ship.add(wale);
  }
  // Stern windows
  const winGeo = track(new THREE.PlaneGeometry(0.22, 0.26));
  [-0.42, 0, 0.42].forEach((z) => {
    const m = new THREE.Mesh(winGeo, glowMat);
    m.position.set(-3.33, 1.3, z);
    m.rotation.y = -Math.PI / 2;
    ship.add(m);
  });

  // Masts and spars
  const masts = [[1.7, 5.0], [0, 6.1], [-1.9, 4.4]];
  masts.forEach(([x, h]) => spar(V(x, deck - 0.3), V(x, deck + h), 0.08));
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
  rig.forEach(([mx, sails]) => {
    sails.forEach(([w, h, y]) => {
      const m = new THREE.Mesh(sailGeo(w, h, 0.32), sailMat);
      m.position.set(mx + 0.12, deck + y, 0);
      m.rotation.y = Math.PI / 2;
      ship.add(m);
      spar(V(mx + 0.1, deck + y + h / 2, -(w / 2 + 0.15)), V(mx + 0.1, deck + y + h / 2, w / 2 + 0.15), 0.035);
    });
  });
  const jib = track(new THREE.BufferGeometry().setFromPoints([V(5.2, 2.3), V(1.85, deck + 4.0), V(2.4, deck + 0.55)]));
  jib.computeVertexNormals();
  ship.add(new THREE.Mesh(jib, sailMat));

  // Rigging
  const tops = masts.map(([x, h]) => V(x, deck + h));
  const lines = [
    tops[0], V(5.4, 2.35), tops[1], tops[0], tops[1], V(-3.0, 1.8), tops[2], V(-3.1, 1.8), tops[1], V(1.7, deck + 2.4),
  ];
  masts.forEach(([x, h]) => {
    for (const sd of [1, -1]) for (const dx of [-0.35, 0.05]) lines.push(V(x, deck + h * 0.8), V(x + dx, deck, sd * 0.9));
  });
  ship.add(new THREE.LineSegments(
    track(new THREE.BufferGeometry().setFromPoints(lines)),
    track(new THREE.LineBasicMaterial({ color: '#0e0905', transparent: true, opacity: 0.85 })),
  ));

  // Jolly Roger on the main mast, streaming forward with the wind.
  const flagGeo = track(new THREE.PlaneGeometry(1.15, 0.72, 14, 6));
  flagGeo.translate(0.575, 0, 0);
  const flagTex = track(flagTexture());
  const flag = new THREE.Mesh(flagGeo, track(new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 1 })));
  flag.position.set(0.05, deck + 6.1 - 0.38, 0);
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

  return { ship, lanterns, flag, flagBase: Float32Array.from(flagGeo.attributes.position.array) };
}
