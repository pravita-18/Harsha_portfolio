import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createWorld, islandGeo, C, WEATHER } from './worldScene.js';
import { islands } from '../world.jsx';
import { gsap, reducedMotion } from '../motion.js';
import { sound } from '../sound.js';

const hasWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
};

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const deg = THREE.MathUtils.degToRad;

// Where each destination sits, relative to the ship.
const LIGHTHOUSE = [-30, 0, -34];
const TREASURE = [16, 0, -20];
const LANTERNS = [-14, 0, -18];

// One camera shot per island (same order as islands in world.jsx), relative to the ship:
// az = angle around it (0 = toward the viewer), d = distance, h = height, at = point looked at,
// pan = slide the ship toward the right of the frame so text on the left stays readable,
// exp = exposure, fog = fog bank, dawn = night-to-sunrise.
const SHOTS = {
  home: { az: -17, d: 17.5, h: 1.7, at: [0, 5.2, -4], pan: 2.9, exp: 1.15 }, // low, looking up: the ship towers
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
const near = (i, spread = 1.1) => clamp01(1 - Math.abs(voyage.stage - i) / spread);
const stageOf = (id) => islands.findIndex((i) => i.id === id);

function Voyage({ still, small, onReady, scrim, entered }) {
  const { scene, gl, size, invalidate } = useThree();
  const world = useMemo(() => createWorld(scene, { small, pixelRatio: gl.getPixelRatio() }), [scene, gl, small]);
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
    const tw = gsap.to(voyage, { intro: 1, duration: 3.4, ease: 'power2.inOut', delay: 0.2 });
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
  const weather = useRef('sunny');
  useEffect(() => {
    const pick = (e) => {
      weather.current = e.detail;
      const w = WEATHER[e.detail] || WEATHER.night;
      sound.setWeather(w.rain, w.sea);
      invalidate();
    };
    window.addEventListener('weather', pick);
    return () => window.removeEventListener('weather', pick);
  }, [invalidate]);

  const wide = size.width >= 1100, mid = size.width >= 768;
  const ship = wide ? { x: 4.6, z: 0 } : mid ? { x: 2.4, z: -2 } : { x: 0.4, z: -6 };
  const panK = wide ? 1 : mid ? 0.6 : 0;
  const distK = mid ? 1 : 1.3;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05); // clamp so returning to the tab doesn't jump
    if (!still) t.current += dt;

    if (!fired.current) {
      fired.current = true;
      queueMicrotask(onReady);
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

    const az = deg(lerp('az')), out = 1 - voyage.intro;
    const d = lerp('d') * distK + out * 7, h = lerp('h') + out * 3;
    tmp.right.set(Math.cos(az), 0, -Math.sin(az));
    const look = (s, v) => v.set(ship.x + s.at[0], s.at[1], ship.z + s.at[2]).addScaledVector(tmp.right, -s.pan * panK);
    const lookAt = look(A, tmp.a).lerp(look(B, tmp.b), k);

    // Subtle parallax: the camera drifts with the pointer.
    if (!still) {
      pointer.current.x += (state.pointer.x - pointer.current.x) * 0.04;
      pointer.current.y += (state.pointer.y - pointer.current.y) * 0.04;
    }
    const cam = state.camera;
    cam.position.set(ship.x + Math.sin(az) * d, h + pointer.current.y * 0.35, ship.z + Math.cos(az) * d)
      .addScaledVector(tmp.right, pointer.current.x * 0.8);
    cam.lookAt(lookAt);

    const dawn = lerp('dawn');
    gl.toneMappingExposure = lerp('exp') * (0.03 + 0.97 * voyage.intro);
    voyage.glow += ((voyage.hover ? 1 : 0) - voyage.glow) * Math.min(1, dt * 6);
    world.update(t.current, dt, cam, { shipAt: ship, dawn, fog: lerp('fog'), glow: voyage.glow, weather: weather.current, snap: still, onLightning: sound.thunder });

    // Darken behind section text; ease off at dawn so the ending stays bright.
    const s = clamp01(voyage.stage * 1.6) * (1 - 0.45 * dawn);
    const el = scrim.current;
    if (el && Math.abs(s - (el._s ?? -1)) > 0.005) {
      el._s = s;
      el.style.opacity = s;
    }
  });

  return (
    <>
      <primitive
        object={world.ship}
        onPointerOver={() => { voyage.hover = true; }}
        onPointerOut={() => { voyage.hover = false; }}
        // Secret: knock three times and the ship's bell rings.
        onClick={() => {
          if (++bell.current === 3) window.dispatchEvent(new CustomEvent('secret', { detail: 'bell' }));
        }}
      />
      <group position={[ship.x, 0, ship.z]}>
        <Lighthouse position={LIGHTHOUSE} glowTex={world.glowTex} still={still} />
        <TreasureIsland position={TREASURE} glowTex={world.glowTex} />
        <SkyLanterns position={LANTERNS} glowTex={world.glowTex} still={still} />
      </group>
    </>
  );
}

// shortcut: landmark geometries and materials live for the whole visit, so they are not disposed on unmount.
const rock = new THREE.MeshStandardMaterial({ color: '#0b1d27', roughness: 1 });
const isleGeo = (seed) => islandGeo((g) => g, seed);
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

// Guild Harbour: a lighthouse whose beam sweeps the water.
function Lighthouse({ position, glowTex, still }) {
  const beam = useRef(null);
  const beamMat = useRef(null);
  const geo = useMemo(() => isleGeo(4), []);
  useFrame((_, dt) => {
    if (!still) beam.current.rotation.y += Math.min(dt, 0.05) * 0.7;
    beamMat.current.uniforms.uOpacity.value = 0.18 + 0.3 * near(stageOf('journey'), 1.6);
  });
  return (
    <group position={position}>
      <mesh geometry={geo} material={rock} scale={[13, 5, 10]} position={[0, -1.2, 0]} />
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
          <shaderMaterial ref={beamMat} args={[beamShader]} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} transparent depthWrite={false} />
        </mesh>
      </group>
      <pointLight position={[0, 12, 0]} color={C.glow} intensity={60} distance={45} decay={1.6} />
    </group>
  );
}

// Treasure Island: the chest opens as the voyage reaches the projects, or when the pointer finds it.
function TreasureIsland({ position, glowTex }) {
  const lid = useRef(null);
  const light = useRef(null);
  const halo = useRef(null);
  const sparks = useRef(null);
  const open = useRef(0);
  const geo = useMemo(() => isleGeo(7), []);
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
      <mesh geometry={geo} material={rock} scale={[9, 3.4, 7]} position={[0, -0.9, 0]} />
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

export default function World({ onReady, entered }) {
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
          <Voyage still={still} small={small} onReady={onReady} scrim={scrim} entered={entered} />
        </Canvas>
      ) : (
        <div className="world__fallback" />
      )}
      <div className="world__scrim" ref={scrim} />
      <div className="world__lantern" ref={lantern} />
    </div>
  );
}
