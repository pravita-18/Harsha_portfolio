import * as THREE from 'three';

const LIME = 0xc6ff4d;

// "Explorer core": a solid faceted crystal (determination) inside an open lattice
// (curiosity), with an orbit ring and drifting satellites (paths still to explore).
export function createHeroScene(canvas, { still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const disposables = [];
  const track = (...items) => { disposables.push(...items); return items[0]; };

  // Lights
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.radius = 6;
  scene.add(key);
  const rim = new THREE.PointLight(LIME, 30, 20, 1.6);
  rim.position.set(-3, -1, 3);
  scene.add(rim);
  const back = new THREE.PointLight(0x6f7cff, 12, 20, 2);
  back.position.set(2, 2, -4);
  scene.add(back);

  const rig = new THREE.Group();
  scene.add(rig);

  // Core crystal
  const core = new THREE.Mesh(
    track(new THREE.IcosahedronGeometry(1.15, 0)),
    track(new THREE.MeshPhysicalMaterial({
      color: 0x15181b, metalness: 0.6, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, flatShading: true,
    })),
  );
  core.castShadow = true;
  rig.add(core);

  // Outer lattice
  const latticeGeo = track(new THREE.IcosahedronGeometry(1.9, 1));
  const lattice = new THREE.LineSegments(
    track(new THREE.EdgesGeometry(latticeGeo)),
    track(new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 0.55 })),
  );
  rig.add(lattice);

  // Lattice vertices as small nodes
  const nodeMat = track(new THREE.MeshBasicMaterial({ color: LIME }));
  const nodeGeo = track(new THREE.SphereGeometry(0.028, 8, 8));
  const pos = latticeGeo.attributes.position;
  const seen = new Set();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(2)},${pos.getY(i).toFixed(2)},${pos.getZ(i).toFixed(2)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const n = new THREE.Mesh(nodeGeo, nodeMat);
    n.position.fromBufferAttribute(pos, i);
    lattice.add(n);
  }

  // Orbit ring
  const ring = new THREE.Mesh(
    track(new THREE.TorusGeometry(2.7, 0.008, 8, 200)),
    track(new THREE.MeshBasicMaterial({ color: 0xf5f5f0, transparent: true, opacity: 0.35 })),
  );
  ring.rotation.set(1.2, 0.3, 0);
  rig.add(ring);

  // Satellites travelling the ring
  const satGeo = track(new THREE.OctahedronGeometry(0.13, 0));
  const satMat = track(new THREE.MeshStandardMaterial({ color: 0xf5f5f0, metalness: 0.3, roughness: 0.4, flatShading: true }));
  const sats = [0, 2.1, 4.2].map((phase) => {
    const s = new THREE.Mesh(satGeo, satMat);
    s.castShadow = true;
    s.userData.phase = phase;
    ring.add(s);
    return s;
  });

  // Dust field
  const count = window.innerWidth < 768 ? 350 : 900;
  const dust = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 3.2 + Math.random() * 4;
    const t = Math.random() * Math.PI * 2;
    const p = Math.acos(2 * Math.random() - 1);
    dust.set([r * Math.sin(p) * Math.cos(t), r * Math.sin(p) * Math.sin(t), r * Math.cos(p)], i * 3);
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const points = new THREE.Points(dustGeo, track(new THREE.PointsMaterial({
    color: 0x92989b, size: 0.022, transparent: true, opacity: 0.7, depthWrite: false,
  })));
  scene.add(points);

  // Soft shadow catcher
  const floor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(20, 20)),
    track(new THREE.ShadowMaterial({ opacity: 0.35 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.6;
  floor.receiveShadow = true;
  scene.add(floor);

  // State driven from outside
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const state = { progress: 0, intro: still ? 1 : 0 };

  let baseY = 0;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the object comfortably framed on narrow screens.
    camera.position.z = w < 768 ? 14 : 9;
    baseY = w < 768 ? 2.4 : 0; // on phones, float above the text instead of behind it
    rig.position.x = w < 1024 ? 0 : 1.6;
    camera.updateProjectionMatrix();
    if (!running) render();
  };
  let running = false;
  let raf = 0;
  let t = 0;
  let last = performance.now();

  const render = () => {
    const now = performance.now();
    t += Math.min((now - last) / 1000, 0.05);
    last = now;
    // clamp so resuming after a pause doesn't jump
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;

    const s = 0.001 + state.intro * (1 - state.progress * 0.35);
    rig.scale.setScalar(s);
    rig.rotation.y = t * 0.15 + mouse.x * 0.6 + state.progress * 2;
    rig.rotation.x = mouse.y * 0.4 + state.progress * 0.6;
    rig.position.y = baseY + Math.sin(t * 0.8) * 0.08 + state.progress * 1.5;

    core.rotation.set(t * 0.3, t * 0.2, 0);
    lattice.rotation.y = -t * 0.08;
    lattice.scale.setScalar(1 + state.progress * 0.6);
    lattice.material.opacity = 0.55 * (1 - state.progress * 0.7);
    sats.forEach((sat) => {
      const a = t * 0.4 + sat.userData.phase;
      sat.position.set(Math.cos(a) * 2.7, Math.sin(a) * 2.7, 0);
      sat.rotation.y = t;
    });
    points.rotation.y = t * 0.02 + mouse.x * 0.15;
    points.rotation.x = mouse.y * 0.1;
    rim.position.x = -3 + mouse.x * 3;
    rim.position.y = -1 + mouse.y * 2;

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
