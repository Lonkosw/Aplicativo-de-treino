import * as THREE from 'three';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.6, ...o });
function shade(g) { g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }
function mesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl); return m;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// a rescue helicopter, nose to +x, open door on +z, skids at y = 0. Floor of the cabin at y ~ 0.72
export function helicopter() {
  const g = new THREE.Group();
  const paint = phys(0xf2a516), white = phys(0xf4f4f2), dark = std(0x2a2c30, { metalness: 0.5, roughness: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1d3550, roughness: 0.05, metalness: 0.2, clearcoat: 1 });
  g.add(mesh(new THREE.SphereGeometry(1, 48, 32), paint, [0, 1.35, 0], [0, 0, 0], [1.9, 0.82, 0.86]));
  g.add(mesh(new THREE.SphereGeometry(1, 48, 32), white, [0, 1.12, 0], [0, 0, 0], [1.86, 0.5, 0.875]));
  g.add(mesh(new THREE.SphereGeometry(1, 48, 32, -0.9, 1.8, 0.35, 1.3), glass, [0.25, 1.4, 0], [0, Math.PI / 2, 0], [1.68, 0.78, 0.9]));
  // open door: a dark cut on +z
  g.add(mesh(new THREE.BoxGeometry(1.0, 0.95, 0.02), std(0x18191c, { roughness: 0.9 }), [-0.35, 1.25, 0.84], [0, 0, 0]));
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.06, 0.25), dark, [-0.35, 0.74, 0.8]));
  // tail boom + fins
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.3, 3.4, 24), paint, [-3.2, 1.55, 0], [0, 0, Math.PI / 2 - 0.05]));
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.9, 0.06), paint, [-4.85, 1.95, 0], [0, 0, -0.35]));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.05, 1.0), white, [-4.6, 1.6, 0]));
  // skids
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.0, 12), dark, [0, 0.05, s * 0.85], [0, 0, Math.PI / 2]));
    for (const x of [-0.7, 0.7]) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10), dark, [x, 0.42, s * 0.72], [s * 0.35, 0, 0]));
  }
  // mast + rotor
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.35, 16), dark, [0, 2.15, 0]));
  const rotor = new THREE.Group(); rotor.position.set(0, 2.36, 0); g.add(rotor);
  for (let i = 0; i < 4; i++) rotor.add(mesh(new THREE.BoxGeometry(4.6, 0.03, 0.22), dark, [2.3 * Math.cos(i * Math.PI / 2), 0, -2.3 * Math.sin(i * Math.PI / 2)], [0, i * Math.PI / 2, 0]));
  rotor.add(mesh(new THREE.SphereGeometry(0.16, 16, 12), dark));
  const blur = mesh(new THREE.CircleGeometry(4.7, 64), new THREE.MeshBasicMaterial({ color: 0x2a2c30, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), [0, 2.36, 0], [-Math.PI / 2, 0, 0]);
  g.add(blur);
  const tail = new THREE.Group(); tail.position.set(-4.9, 2.0, 0.1); g.add(tail);
  for (let i = 0; i < 2; i++) tail.add(mesh(new THREE.BoxGeometry(0.06, 1.0, 0.03), dark, [0, 0, 0], [0, 0, i * Math.PI / 2]));
  shade(g); blur.castShadow = false;
  g.update = (t) => { rotor.rotation.y = t * 27; tail.rotation.z = t * 40; };
  return g;
}

// a cartoon cloud made of balls; size ~ r
export function cloud(seed = 1, r = 1) {
  const g = new THREE.Group(), R = rng(seed);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xc8dcf4, emissiveIntensity: 0.35 });
  const n = 7 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, d = R() * 0.9;
    const s = (0.55 + R() * 0.55) * r;
    g.add(mesh(new THREE.SphereGeometry(1, 20, 14), m, [Math.cos(a) * d * r * 1.3, (R() - 0.3) * 0.35 * r, Math.sin(a) * d * r * 0.8], [0, 0, 0], [s, s * 0.8, s]));
  }
  return g;
}

export function rock() {
  const geo = new THREE.IcosahedronGeometry(0.32, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const h = Math.sin(p.getX(i) * 127.1 + p.getY(i) * 311.7 + p.getZ(i) * 74.7) * 43758.5453; const k = 0.8 + (h - Math.floor(h)) * 0.35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); }
  geo.computeVertexNormals();
  return shade(mesh(geo, std(0x7a7470, { roughness: 0.95, flatShading: true })));
}

// red and white canopy, open = 0..1. Hangs from (0,0,0) = harness point, canopy centre at y = H
export function parachute(H = 4.2, R = 3.0) {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 8;
  const c = cv.getContext('2d');
  for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#f4f2ee' : '#e23a2e'; c.fillRect(i * 512 / 12, 0, 512 / 12 + 1, 8); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, 1.25), mat);
  canopy.castShadow = true;
  const cg = new THREE.Group(); g.add(cg); cg.add(canopy);
  const lineM = new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.6 });
  const lines = [];
  for (let i = 0; i < 12; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), lineM); g.add(l); lines.push(l); }
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  g.canopy = canopy;
  g.update = (open, breathe = 0) => {
    const o = Math.max(0.001, open);
    const r = R * (0.12 + 0.88 * o) * (1 + breathe * 0.03);
    const h = H * (0.35 + 0.65 * Math.min(1, o * 1.3));
    cg.position.y = h - r * 0.35;
    canopy.scale.set(r, r * (0.5 + 0.5 * (1 - o)) * 0.9, r);
    const rimY = cg.position.y + Math.cos(1.25) * canopy.scale.y, rimR = Math.sin(1.25) * r;
    lines.forEach((l, i) => {
      const ang = (i / 12) * Math.PI * 2;
      a.set((i % 2 ? 0.12 : -0.12), 0, 0); b.set(Math.cos(ang) * rimR, rimY, Math.sin(ang) * rimR);
      l.position.copy(a).add(b).multiplyScalar(0.5);
      const d = b.clone().sub(a); l.scale.set(1, d.length(), 1); l.quaternion.setFromUnitVectors(up, d.normalize());
    });
  };
  g.update(1);
  return g;
}

// wooden "BINGO TONIGHT" sign
export function bingoSign() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#fff6e0'; c.fillRect(0, 0, 512, 256);
  c.strokeStyle = '#c0392b'; c.lineWidth = 16; c.strokeRect(10, 10, 492, 236);
  c.fillStyle = '#c0392b'; c.font = '900 120px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('BINGO', 256, 110);
  c.fillStyle = '#2c3e50'; c.font = '800 48px Inter, Arial, sans-serif'; c.fillText('TONIGHT 7PM', 256, 196);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const wood = std(0x8a5a32, { roughness: 0.8 });
  g.add(mesh(new THREE.BoxGeometry(1.5, 0.8, 0.06), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), wood], [0, 1.4, 0]));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.08, 1.4, 0.08), wood, [s * 0.6, 0.7, -0.05]));
  return shade(g);
}

export function grass() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d'); const R = rng(3);
  c.fillStyle = '#6fb34a'; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) { c.fillStyle = R() < 0.5 ? '#5ea23d' : '#82c45a'; c.fillRect(R() * 256, R() * 256, 2, 3); }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(30, 30); tex.colorSpace = THREE.SRGBColorSpace;
  const m = mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), [0, -0.002, 0], [-Math.PI / 2, 0, 0]);
  m.receiveShadow = true;
  return m;
}

// white wind streaks that rush past along +y (for falling). update(t, speed)
export function windLines(n = 40, seed = 5, box = [3, 8, 3]) {
  const g = new THREE.Group(), R = rng(seed);
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  const L = [];
  for (let i = 0; i < n; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 4), m.clone());
    let x, z; do { x = (R() - 0.5) * 2 * box[0]; z = (R() - 0.5) * 2 * box[2]; } while (Math.hypot(x, z) < 0.6);
    L.push({ l, x, z, y0: R() * box[1] * 2, len: 0.6 + R() * 1.2 }); g.add(l);
  }
  g.update = (t, speed = 10, op = 0.5) => {
    for (const s of L) {
      const y = ((s.y0 + t * speed) % (box[1] * 2)) - box[1];
      s.l.position.set(s.x, y, s.z); s.l.scale.y = s.len * Math.min(1, speed / 10); s.l.material.opacity = op * (1 - Math.abs(y) / box[1]);
    }
  };
  return g;
}
