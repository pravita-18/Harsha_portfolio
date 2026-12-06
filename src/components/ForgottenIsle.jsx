import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HEADING } from './worldScene.js';

// The Forgotten Isle: the landfall after the dark ocean. A massive island dead ahead of the bow, cliffs all round,
// a jungle plateau, a mountain behind, a mossy temple, a hidden waterfall into a lagoon, caves and old stones.
// Local axes: +z faces the ship. Everything is built once; one clock (life) drives all of its motion.

export const BOW = new THREE.Vector2(Math.cos(HEADING), -Math.sin(HEADING)); // the ship's heading on the sea (x, z)
export const ISLE_FAR = 200, ISLE_NEAR = 105; // distance ahead of the ship, before and after the approach

const R = 48; // coast radius
const TEMPLE = [-12, 10], TEMPLE_Y = 24;
const COVE = [13, 40];

// Palette: dark navy, deep forest green, charcoal grey, muted antique gold.
const PAL = { sand: '#4a4538', rock: '#3a3e40', moss: '#23362a', forest: '#14271c', peak: '#4a4e52', gold: '#8a6d35', mist: '#2f424a' };

const rand = (seed) => () => { const x = Math.sin(seed++ * 12.9898) * 43758.5453; return x - Math.floor(x); };
const hash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
const noise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
};
const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3) * 0.15;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Ground height at (x, z): a rolling plateau behind sheer sea cliffs, a great peak at the back and a lesser one,
// a levelled clearing for the temple, and a cove cut into the cliffs for the lagoon.
export function groundY(x, z) {
  const a = Math.atan2(z, x), ca = Math.cos(a) * 2, sa = Math.sin(a) * 2; // noise round the coast, so no two headlands match
  const r = Math.hypot(x, z * 1.15) / R * (1 + 0.1 * fbm(ca + 5, sa));
  let h = (20 + 7 * fbm(x * 0.06 + 3, z * 0.06 - 7)) * (0.8 + 0.35 * fbm(ca - 4, sa + 9));
  h += 70 * Math.exp(-((x + 6) ** 2 + (z + 20) ** 2) / 578) * (0.85 + 0.3 * fbm(x * 0.12, z * 0.12));
  h += 16 * Math.exp(-((x - 22) ** 2 + (z + 8) ** 2) / 200);
  h += (TEMPLE_Y - h) * sstep(14, 8, Math.hypot(x - TEMPLE[0], z - TEMPLE[1]));
  h = h * sstep(1.04, 0.9, r) - Math.max(0, r - 1) * 30 - 1.5 * sstep(0.95, 1.05, r);
  return h + (0.3 - h) * sstep(11, 7, Math.hypot(x - COVE[0], z - COVE[1]));
}

// Where the island's landmarks stand, in island coordinates [x, y, z] (y: a little above the ground).
const on = (x, z, lift) => [x, groundY(x, z) + lift, z];
const CAVE = [-23.6, 34.9]; // the treasure cave: the third cave mouth along the front cliffs
const PLACE_AT = {
  cabin: on(-32, 12, 5),
  library: [TEMPLE[0], TEMPLE_Y + 9, TEMPLE[1]],
  training: on(27, 14, 4),
  cave: [CAVE[0], 7, CAVE[1]],
  camp: on(-6, 30, 4),
  lighthouse: on(33, 16, 13),
};

const terrainGeo = () => {
  const g = new THREE.PlaneGeometry(R * 2.6, R * 2.6, 150, 150).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const C = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, new THREE.Color(v)]));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    c.copy(C.forest).lerp(C.moss, 0.5 + 0.5 * fbm(x * 0.2, z * 0.2));
    c.lerp(C.rock, sstep(0.78, 0.5, n.getY(i))); // cliffs and steep slopes are bare charcoal rock
    c.lerp(C.peak, sstep(58, 75, y));
    c.lerp(C.sand, sstep(2.5, 0.8, y)); // a dark, moonlit strip of sand at the waterline
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};

// Moss creeping over dressed stone blocks, drawn once into a small texture.
const mossTex = () => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d'), r = rand(7);
  g.fillStyle = '#45463f'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) for (let x = (y / 16) % 2 ? -12 : 0; x < 128; x += 24) {
    const v = 52 + Math.floor(r() * 22);
    g.fillStyle = `rgb(${v},${v},${v - 6})`; g.fillRect(x + 1, y + 1, 22, 14);
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${28 + r() * 15},${48 + r() * 20},${30 + r() * 10},${0.4 + r() * 0.5})`;
    g.beginPath(); g.arc(r() * 128, 60 + r() * 68, 3 + r() * 12, 0, Math.PI * 2); g.fill(); // heavier toward the bottom
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

// Shaders that still sink into the scene's fog, so the falls and the surf fade with the island.
const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  varying vec2 vUv; varying vec2 vP;
  void main() {
    vUv = uv; vP = position.xy;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const NOISE = /* glsl */ `
  float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`;
const fogged = (life, frag) => new THREE.ShaderMaterial({
  fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: life },
  vertexShader: VERT,
  fragmentShader: `#include <fog_pars_fragment>\nuniform float uTime; varying vec2 vUv; varying vec2 vP;\n${NOISE}\nvoid main() {${frag}\n#include <fog_fragment>\n}`,
});

// Falling water: streaks of noise sliding down, thinning at the edges and breaking up as they fall.
const FALL = /* glsl */ `
  float s = vn(vec2(vUv.x * 9.0, vUv.y * 2.0 + uTime * 2.2)) * 0.6 + vn(vec2(vUv.x * 24.0, vUv.y * 6.0 + uTime * 3.4)) * 0.4;
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(1.0, 0.95, vUv.y);
  gl_FragColor = vec4(mix(vec3(0.25, 0.34, 0.37), vec3(0.78, 0.86, 0.88), s), edge * (0.45 + 0.55 * s));`;
// Surf round the coast: bands of foam rolling in and breaking, uneven along the shore.
const SURF = /* glsl */ `
  float r = length(vP), a = atan(vP.y, vP.x);
  float band = smoothstep(0.94, 0.99, r) * smoothstep(1.12, 1.0, r);
  float roll = pow(0.5 + 0.5 * sin(r * 70.0 + uTime * 1.6 + sin(a * 5.0) * 2.0), 3.0);
  float n = vn(vec2(a * 30.0, uTime * 0.3));
  gl_FragColor = vec4(vec3(0.55, 0.63, 0.66), band * roll * (0.3 + 0.7 * n) * 0.55);`;

// A tropical tree: trunk and a lumpy crown, one merged geometry for the instanced forest.
const treeGeo = () => mergeGeometries([
  new THREE.CylinderGeometry(0.18, 0.3, 4, 5).translate(0, 2, 0).toNonIndexed(),
  new THREE.IcosahedronGeometry(1.9, 0).scale(1, 0.75, 1).translate(0, 4.6, 0),
  new THREE.IcosahedronGeometry(1.3, 0).scale(1, 0.8, 1).translate(0.8, 5.6, 0.4),
]);

export default function ForgottenIsle({ glowTex, life, approach, small, far = ISLE_FAR, near = ISLE_NEAR, children }) {
  const root = useRef(null);
  const fogs = useRef(null);
  const birds = useRef(null);
  const fire = useRef(null);

  const s = useMemo(() => {
    const leaves = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    leaves.onBeforeCompile = (sh) => { // the canopy sways in the night wind, more toward the crown
      sh.uniforms.uTime = life;
      sh.vertexShader = `uniform float uTime;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
        transformed.x += sin(uTime * 0.9 + ph) * 0.012 * transformed.y * transformed.y;
        transformed.z += cos(uTime * 0.7 + ph * 1.3) * 0.008 * transformed.y * transformed.y;`);
    };

    // The forest: trees wherever the ground is high and gentle enough, clear of the temple and the cove.
    const r = rand(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const spots = [];
    const want = small ? 450 : 900;
    for (let k = 0; k < want * 4 && spots.length < want; k++) {
      const x = (r() * 2 - 1) * R, z = (r() * 2 - 1) * R, y = groundY(x, z);
      const slope = Math.hypot(groundY(x + 1, z) - groundY(x - 1, z), groundY(x, z + 1) - groundY(x, z - 1)) / 2;
      if (y < 3 || y > 62 || slope > 1.4) continue;
      if (Math.hypot(x - TEMPLE[0], z - TEMPLE[1]) < 9 || Math.hypot(x - COVE[0], z - COVE[1]) < 12) continue;
      if (['cabin', 'training', 'camp', 'lighthouse'].some((k) => Math.hypot(x - PLACE_AT[k][0], z - PLACE_AT[k][2]) < 6)) continue; // clearings
      spots.push([x, y, z]);
    }
    const trees = new THREE.InstancedMesh(treeGeo(), leaves, spots.length);
    const c = new THREE.Color(), c2 = new THREE.Color('#2a4632');
    spots.forEach(([x, y, z], i) => {
      const k = 0.8 + r() * 0.9;
      m.compose(v.set(x, y - 0.3, z), q.setFromAxisAngle(up, r() * 6.28), sc.set(k, k * (0.9 + r() * 0.4), k));
      trees.setMatrixAt(i, m);
      trees.setColorAt(i, c.set(PAL.forest).lerp(c2, r()));
    });

    // Falls: from the lip of the cove's back wall down into the lagoon.
    const toC = new THREE.Vector2(COVE[0], COVE[1]).normalize();
    const lip = [COVE[0] - toC.x * 10.5, COVE[1] - toC.y * 10.5];

    // Caves: dark mouths at the foot of the front cliffs, one with a faint light deep inside.
    const caves = [[0.95], [1.25], CAVE, [2.4]].map(([a, cz]) => {
      const x = cz === undefined ? Math.cos(a) * R * 0.97 : a, z = cz ?? Math.sin(a) * R * 0.97 / 1.15;
      return [x, z, Math.atan2(x, z)];
    });

    // Fog banks drifting between the trees and round the mountain.
    const banks = Array.from({ length: small ? 10 : 16 }, (_, i) => {
      const a = r() * 6.28, d = R * (0.2 + r() * 0.75);
      return { x: Math.cos(a) * d, y: i % 3 ? 22 + r() * 10 : 38 + r() * 18, z: Math.sin(a) * d * 0.85, s: 26 + r() * 22 };
    });

    return {
      terrain: terrainGeo(), land: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
      stone: new THREE.MeshStandardMaterial({ map: mossTex(), roughness: 1 }),
      gold: new THREE.MeshStandardMaterial({ color: PAL.gold, metalness: 0.7, roughness: 0.45, emissive: '#2a1d08', emissiveIntensity: 0.6 }),
      trees, lip, top: groundY(lip[0], lip[1]), fallRot: Math.atan2(toC.x, toC.y), caves, banks,
      fall: fogged(life, FALL), surf: fogged(life, SURF),
      cave: new THREE.MeshBasicMaterial({ color: '#020304' }),
      lagoon: new THREE.MeshStandardMaterial({ color: '#0b1d22', roughness: 0.12, metalness: 0.6 }),
      bird: new THREE.MeshBasicMaterial({ color: '#06090b', side: THREE.DoubleSide }),
      wood: new THREE.MeshStandardMaterial({ color: '#3b2c1f', roughness: 0.95 }),
      canvas: new THREE.MeshStandardMaterial({ color: '#5a5040', roughness: 1, flatShading: true }),
      lamp: new THREE.MeshBasicMaterial({ color: '#f2b05a' }),
      wing: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, 0, 0, -0.25, 1.3, 0.05, 0], 3)),
      fogMat: new THREE.SpriteMaterial({ map: glowTex, color: PAL.mist, opacity: 0.28, transparent: true, depthWrite: false }),
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- built once for the visit

  useFrame(() => {
    const t = life.value;
    // The approach: the island draws nearer as the visitor scrolls through the landfall.
    const a = approach.value, e = a * a * (3 - 2 * a), d = far - (far - near) * e;
    root.current.position.set(BOW.x * d, 0, BOW.y * d);
    const flick = 0.75 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1);
    fire.current.children[0].material.opacity = 0.7 * flick; // the camp fire
    fire.current.children[1].intensity = 30 * flick;
    fogs.current.children.forEach((f, i) => {
      const b = s.banks[i];
      f.position.set(b.x + Math.sin(t * 0.04 + i) * 8, b.y + Math.sin(t * 0.1 + i * 2) * 1.5, b.z + Math.cos(t * 0.03 + i) * 4);
    });
    // Birds: most wheel round the mountain, a few cross the sky in a loose line; wings beat, then glide.
    birds.current.children.forEach((g, i) => {
      const cross = i >= 7, off = i * 1.9;
      let x, y, z, vx, vz;
      if (cross) {
        x = ((t * 7 + i * 4) % 280) - 140; z = -10 + (i - 8) * 5; y = 66 + i; vx = 1; vz = 0;
      } else {
        const ang = t * (0.12 + i * 0.01) + off, rad = 26 + i * 4;
        x = Math.cos(ang) * rad - 6; z = Math.sin(ang) * rad - 20; y = 52 + (i % 4) * 6 + Math.sin(t * 0.3 + off) * 3;
        vx = -Math.sin(ang); vz = Math.cos(ang);
      }
      g.position.set(x, y, z);
      g.rotation.set(0, Math.atan2(vx, vz), cross ? 0 : -0.25);
      const flap = (Math.sin(t * 0.5 + off) > 0 ? 0.6 : 0.1) * Math.sin(t * 7 + off);
      g.children[0].rotation.z = flap;
      g.children[1].rotation.z = -flap;
    });
  });

  const step = (w, h, y) => <mesh material={s.stone} position={[0, y, 0]}><boxGeometry args={[w, h, w]} /></mesh>;
  const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  return (
    <group ref={root} rotation={[0, Math.atan2(-BOW.x, -BOW.y), 0]}>
      <mesh geometry={s.terrain} material={s.land} />
      <primitive object={s.trees} />
      <mesh material={s.surf} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]} scale={[R, R / 1.15, 1]}>
        <ringGeometry args={[0.94, 1.12, 128, 1]} />
      </mesh>

      {/* The temple: a stepped pyramid swallowed by the jungle, a shrine on top with a dim gold light inside. */}
      <group position={[TEMPLE[0], TEMPLE_Y - 0.5, TEMPLE[1]]}>
        {step(14, 2.4, 1.2)}{step(11, 2.4, 3.6)}{step(8, 2.4, 6)}{step(5.5, 2, 8.2)}
        <mesh material={s.stone} position={[0, 4.6, 6.2]} rotation={[0.82, 0, 0]}><boxGeometry args={[3, 11.5, 0.8]} /></mesh>
        <mesh material={s.stone} position={[0, 10.9, 0]}><boxGeometry args={[4, 3.4, 4]} /></mesh>
        <mesh material={s.stone} position={[0, 12.9, 0]}><boxGeometry args={[4.8, 0.6, 4.8]} /></mesh>
        <mesh material={s.cave} position={[0, 10.5, 2.01]}><planeGeometry args={[1.4, 2.4]} /></mesh>
        <mesh material={s.gold} position={[0, 13.7, 0]}><coneGeometry args={[0.9, 1.2, 4]} /></mesh>
        <mesh material={s.gold} position={[0, 12.1, 2.05]}><torusGeometry args={[0.45, 0.08, 6, 20]} /></mesh>
        {[-1.7, 1.7].map((x) => <mesh key={x} material={s.stone} position={[x, 11, 2.3]}><cylinderGeometry args={[0.3, 0.35, 3.4, 8]} /></mesh>)}
        <mesh material={s.stone} position={[4.6, 3.1, 4.2]} rotation={[0, 0.4, Math.PI / 2]}><cylinderGeometry args={[0.35, 0.4, 4, 8]} /></mesh>
        <sprite position={[0, 10.5, 2.3]} scale={5}><spriteMaterial map={glowTex} color="#b8924a" opacity={0.55} {...glow} /></sprite>
        <pointLight position={[0, 10.5, 3.5]} color="#c9a15a" intensity={40} distance={28} decay={1.6} />
      </group>

      {/* The hidden waterfall and its lagoon, mist rising where the water lands. */}
      <mesh material={s.fall} position={[s.lip[0], s.top / 2, s.lip[1] + 0.8]} rotation={[0, s.fallRot, 0]}>
        <planeGeometry args={[4.5, s.top + 0.5]} />
      </mesh>
      <mesh material={s.lagoon} position={[COVE[0], 0.55, COVE[1]]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[9, 40]} /></mesh>
      <sprite position={[s.lip[0], 2, s.lip[1] + 2]} scale={[12, 5, 1]}><spriteMaterial map={glowTex} color="#8fa3a8" opacity={0.35} transparent depthWrite={false} /></sprite>

      {/* Ancient stone: twin pillars half-drowned at the cove mouth, a broken lintel, a ring of standing stones. */}
      {[[4, 47], [22, 46]].map(([x, z], i) => (
        <mesh key={i} material={s.stone} position={[x, 4, z]} rotation={[0.05 * (i ? -1 : 1), 0, 0.06]}><boxGeometry args={[1.6, 11, 1.6]} /></mesh>
      ))}
      <mesh material={s.stone} position={[9, 0.6, 48]} rotation={[0.2, 0.3, 0.12]}><boxGeometry args={[10, 1.2, 1.4]} /></mesh>
      {/* The training ground: a ring of standing stones round a yard of practice posts. */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2, x = PLACE_AT.training[0] + Math.cos(a) * 5, z = PLACE_AT.training[2] + Math.sin(a) * 5, h = 3 + (i % 3) * 0.8;
        return <mesh key={i} material={s.stone} position={[x, groundY(x, z) + h / 2 - 0.3, z]} rotation={[0.08 * Math.sin(i * 3), a, 0.1 * Math.cos(i * 5)]}><boxGeometry args={[0.9, h, 0.6]} /></mesh>;
      })}

      {[[-1.6, -0.8], [1.4, 0.6], [0, 1.9]].map(([dx, dz], i) => {
        const x = PLACE_AT.training[0] + dx, z = PLACE_AT.training[2] + dz, y = groundY(x, z);
        return (
          <group key={`p${i}`} position={[x, y, z]} rotation={[0, i * 1.1, 0]}>
            <mesh material={s.wood} position={[0, 1.1, 0]}><cylinderGeometry args={[0.12, 0.15, 2.2, 6]} /></mesh>
            <mesh material={s.wood} position={[0, 1.6, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.07, 0.07, 1.4, 5]} /></mesh>
            {i === 2 && <mesh material={s.canvas} position={[0, 1.2, 0.18]}><cylinderGeometry args={[0.55, 0.55, 0.12, 14]} /></mesh>}
          </group>
        );
      })}

      {/* The cabin: a weathered hut in the forest, a lamp burning in the window. */}
      <group position={[PLACE_AT.cabin[0], PLACE_AT.cabin[1] - 5.3, PLACE_AT.cabin[2]]} rotation={[0, 0.3, 0]}>
        <mesh material={s.wood} position={[0, 1.5, 0]}><boxGeometry args={[5, 3, 4]} /></mesh>
        {[1, -1].map((sd) => <mesh key={sd} material={s.wood} position={[0, 3.55, sd * 1.05]} rotation={[sd * 0.62, 0, 0]}><boxGeometry args={[5.6, 0.18, 2.7]} /></mesh>)}
        <mesh material={s.stone} position={[1.6, 3.9, -0.6]}><boxGeometry args={[0.6, 1.8, 0.6]} /></mesh>
        <mesh material={s.cave} position={[-1, 1, 2.01]}><planeGeometry args={[0.9, 1.9]} /></mesh>
        <mesh material={s.lamp} position={[1, 1.7, 2.01]}><planeGeometry args={[0.8, 0.7]} /></mesh>
        <sprite position={[1, 1.7, 2.3]} scale={3}><spriteMaterial map={glowTex} color="#f2b05a" opacity={0.6} {...glow} /></sprite>
        <pointLight position={[1, 1.8, 3]} color="#f2b05a" intensity={14} distance={14} decay={1.6} />
      </group>

      {/* The explorer's camp: two tents, crates and a fire on the cliff top. */}
      <group position={[PLACE_AT.camp[0], PLACE_AT.camp[1] - 4.3, PLACE_AT.camp[2]]}>
        {[[-2.4, -1, 0.5], [2.2, -1.4, -0.4]].map(([x, z, r], i) => (
          <mesh key={i} material={s.canvas} position={[x, 1.2, z]} rotation={[0, Math.PI / 4 + r, 0]}><coneGeometry args={[1.9, 2.5, 4]} /></mesh>
        ))}
        {[[0.6, 2.2], [1.3, 2.6]].map(([x, z], i) => <mesh key={i} material={s.wood} position={[x + 1.5, 0.35 + i * 0.1, z]} rotation={[0, i, 0]}><boxGeometry args={[0.8, 0.7, 0.7]} /></mesh>)}
        {[0, 1.1, 2.2].map((a) => <mesh key={a} material={s.wood} position={[0, 0.15, 1.2]} rotation={[0, a, Math.PI / 2]}><cylinderGeometry args={[0.09, 0.09, 1.3, 5]} /></mesh>)}
        <group ref={fire} position={[0, 0.7, 1.2]}>
          <sprite scale={[2.4, 3, 1]}><spriteMaterial map={glowTex} color="#ff9a4a" opacity={0.7} {...glow} /></sprite>
          <pointLight color="#ff9a4a" intensity={30} distance={18} decay={1.6} />
        </group>
      </group>

      {/* The treasure cave's hoard, glinting deep inside its mouth. */}
      <group position={[CAVE[0], 0.6, CAVE[1]]} rotation={[0, Math.atan2(CAVE[0], CAVE[1]), 0]}>
        <mesh material={s.gold} position={[0, 0.3, -0.6]}><coneGeometry args={[1.1, 0.8, 7]} /></mesh>
        <sprite position={[0, 1.2, -0.2]} scale={6}><spriteMaterial map={glowTex} color="#d6a84f" opacity={0.75} {...glow} /></sprite>
        <pointLight position={[0, 1.5, 1.5]} color="#d6a84f" intensity={20} distance={16} decay={1.6} />
      </group>

      {s.caves.map(([x, z, rot], i) => (
        <group key={i} position={[x, 0.2, z]} rotation={[0, rot, 0]}>
          <mesh material={s.cave} scale={[2.6 + (i % 2), 4 + i, 2]}><sphereGeometry args={[1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
          {i === 1 && <sprite position={[0, 1.6, 0.5]} scale={4}><spriteMaterial map={glowTex} color="#6f8f8a" opacity={0.5} {...glow} /></sprite>}
        </group>
      ))}

      <group ref={fogs}>
        {s.banks.map((b, i) => <sprite key={i} material={s.fogMat} scale={[b.s, b.s * 0.35, 1]} />)}
      </group>
      <group ref={birds}>
        {Array.from({ length: 11 }, (_, i) => (
          <group key={i} scale={1.4}>
            <mesh geometry={s.wing} material={s.bird} />
            <mesh geometry={s.wing} material={s.bird} scale={[-1, 1, 1]} />
          </group>
        ))}
      </group>
      {children}
    </group>
  );
}
