import * as THREE from 'three';
import { makeHuman } from './human.js';
import { glowSprite, rippleOverlay } from './props.js';
import { helicopter, cloud, rock, parachute, bingoSign, grass, windLines } from './sky.js';
import { kf, lerp, smooth, easeOut, easeIn, easeInOut, range, clamp, V, cam, place, shake, ikArm } from './anim.js';

export const DURATION = 22.4;

// [start, text, end?]
export const CAPTIONS = [
  [0.00, 'If your grandpa'], [1.04, 'jumped out'], [1.60, 'of a helicopter'],
  [2.72, 'most people think'], [3.52, "he'd drop"], [4.00, 'like a rock'],
  [4.88, 'But a falling'], [5.60, 'body only'], [6.20, 'speeds up'], [6.96, 'to about'], [7.57, '200 km/h'],
  [9.44, 'Spread out flat'], [10.64, 'the air'], [11.00, 'pushes back'], [11.70, 'on his whole body'],
  [12.72, 'And when'], [13.10, 'the parachute'], [13.60, 'opens'], [14.08, 'that push'], [14.60, 'gets so big'],
  [15.40, 'he slows'], [15.90, 'to about'], [16.36, '20 km/h'],
  [17.92, 'So grandpa'], [18.60, 'lands softly'], [19.84, 'just in time'], [20.40, 'for bingo', 21.9],
];
export const FADES = [[4.72, 4.86, 4.92, 5.06]];

// ---------- helpers ----------
function skyOnly(scene) { scene.traverse(o => { if (o.isMesh && o.material && o.material.isShadowMaterial) o.visible = false; }); }
function cloudField(scene, n, seed, spread, yRange, r = [1.5, 3.5], keepOut = 2.5) {
  let s = seed;
  const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const list = [];
  for (let i = 0; i < n; i++) {
    let x, z; do { x = (R() - 0.5) * 2 * spread; z = (R() - 0.5) * 2 * spread; } while (Math.hypot(x, z) < keepOut);
    const c = cloud(i + seed, lerp(r[0], r[1], R())); scene.add(c);
    list.push({ c, x, z, y0: yRange[0] + R() * (yRange[1] - yRange[0]) });
  }
  // move all clouds up by `rise`, wrapping inside yRange
  list.update = (rise) => { const H = yRange[1] - yRange[0]; for (const k of list) { const y = yRange[0] + ((((k.y0 - yRange[0]) + rise) % H) + H) % H; k.c.position.set(k.x, y, k.z); } };
  list.update(0);
  return list;
}
const STAND = {
  lSh: [0.05, 0, 0.16], rSh: [0.05, 0, -0.16], lEl: [-0.25, 0, 0], rEl: [-0.25, 0, 0],
  lHip: [0, 0, 0.07], rHip: [0, 0, -0.07], lAn: [0, 0, -0.07], rAn: [0, 0, 0.07],
};
const SEATED = {
  drop: -0.2, lHip: [-1.45, 0, 0.1], rHip: [-1.45, 0, -0.1], lKn: [1.35, 0, 0], rKn: [1.35, 0, 0], lAn: [0.2, 0, 0], rAn: [0.2, 0, 0],
  lSh: [0.25, 0, 0.35], rSh: [0.25, 0, -0.35], lEl: [-0.2, 0, 0], rEl: [-0.2, 0, 0], spine: [0.15, 0, 0],
};
// belly-down skydiving arch (body-local)
const ARCH = {
  spine: [-0.12, 0, 0], chest: [-0.1, 0, 0], neck: [-0.45, 0, 0], head: [-0.25, 0, 0],
  lSh: [0, 0, 1.4], rSh: [0, 0, -1.4], lEl: [0, 0, 1.0], rEl: [0, 0, -1.0],
  lHip: [0.2, 0, 0.3], rHip: [0.2, 0, -0.3], lKn: [1.0, 0, 0], rKn: [1.0, 0, 0],
};
const FLAIL = (t) => ({
  spine: [0.1, 0, 0], neck: [-0.2, 0.15 * Math.sin(t * 9), 0], head: [-0.1, 0, 0.1 * Math.sin(t * 13)],
  lSh: [-2.2 + 0.5 * Math.sin(t * 14), 0, 0.6], rSh: [-2.2 + 0.5 * Math.sin(t * 14 + 2), 0, -0.6],
  lEl: [-0.6 + 0.4 * Math.sin(t * 11), 0, 0], rEl: [-0.6 + 0.4 * Math.sin(t * 12), 0, 0],
  lHip: [-0.5 + 0.5 * Math.sin(t * 10), 0, 0.15], rHip: [-0.3 + 0.5 * Math.sin(t * 10 + 3), 0, -0.15], lKn: [0.8, 0, 0], rKn: [0.8, 0, 0],
});
function blend(a, b, k) {
  const o = {}; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === 'drop') { o.drop = lerp(a.drop || 0, b.drop || 0, k); continue; }
    const x = a[key] || [0, 0, 0], y = b[key] || [0, 0, 0]; o[key] = [0, 1, 2].map(i => lerp(x[i], y[i], k));
  } return o;
}
// put the body belly-down with the pelvis at p
function bellyDown(h, p, pitch = Math.PI / 2, roll = 0) {
  h.root.rotation.set(pitch, 0, roll, 'XYZ');
  h.root.position.set(0, 0, 0); h.root.updateMatrixWorld(true);
  const pel = h.j.pelvis.getWorldPosition(V(0, 0, 0));
  h.root.position.set(p.x - pel.x, p.y - pel.y, p.z - pel.z);
}

// ============ SHOT 1: helicopter above the clouds, grandpa sits in the open door ============
const DOOR = V(-0.35, 0.74, 0.86);
function shot1({ makeStage }) {
  const scene = makeStage({ shadowSize: 4, sunDir: [3, 6, 5] }); skyOnly(scene);
  const heli = helicopter(); scene.add(heli);
  const gp = makeHuman('gramps'); heli.add(gp.root); gp.root.position.set(DOOR.x, -0.13, DOOR.z - 0.05);
  const clouds = cloudField(scene, 16, 11, 22, [-14, -3], [2, 4.5], 5);
  const c = cam(40);
  return {
    scene, camera: c,
    update(t) {
      heli.update(t); heli.position.y = 0.12 * Math.sin(t * 1.7); heli.rotation.z = 0.02 * Math.sin(t * 1.1);
      clouds.update(-t * 0.6);
      const look = smooth(range(t, 1.0, 2.0));
      gp.setPose({ ...SEATED, neck: [0.25 + 0.3 * look, -0.25 * (1 - look), 0], head: [0.2 * look, 0.1, 0], lAn: [0.2 + 0.25 * Math.sin(t * 4), 0, 0], rAn: [0.2 + 0.25 * Math.sin(t * 4 + 1.5), 0, 0], lKn: [1.35 + 0.15 * Math.sin(t * 4), 0, 0], rKn: [1.35 + 0.15 * Math.sin(t * 4 + 1.5), 0, 0] });
      gp.setMouth(0);
      const k = easeInOut(range(t, 0, 2.72));
      const s = shake(t, 1.2);
      place(c, [lerp(2.6, 1.0, k) + s[0], lerp(2.9, 1.55, k) + s[1], lerp(10.5, 4.6, k)], [lerp(-0.6, -0.45, k), lerp(1.1, 1.05, k), 0.8]);
      return { dof: { focus: c.position.distanceTo(V(-0.35, 1.2, 1.0)), aperture: 0.0012, maxblur: 0.006 }, bloom: 0.3 };
    },
  };
}

// ============ SHOT 2: he pushes off and drops, a rock drops next to him ============
function shot2({ makeStage }) {
  const scene = makeStage({ shadowSize: 4, sunDir: [3, 6, 5] }); skyOnly(scene);
  const heli = helicopter(); scene.add(heli);
  const gp = makeHuman('gramps'); scene.add(gp.root);
  const rk = rock(); scene.add(rk);
  const clouds = cloudField(scene, 18, 23, 20, [-30, -6], [2.5, 5], 3);
  const c = cam(44);
  const TJ = 0.45;
  return {
    scene, camera: c,
    update(t) {
      heli.update(t); heli.position.y = 0.12 * Math.sin((t + 2.7) * 1.7);
      clouds.update(0);
      const it = Math.max(0, t - TJ);
      const fall = 0.5 * 9.8 * it * it;
      const fwd = Math.min(it, 0.5) * 1.4;
      const panic = smooth(range(t, TJ, TJ + 0.25));
      gp.root.position.set(DOOR.x, -0.13 + heli.position.y - fall, DOOR.z - 0.05 + fwd);
      gp.root.rotation.set(-0.5 * panic + 0.3 * Math.sin(it * 3), 0.6 * it, 0);
      gp.setPose(blend({ ...SEATED, neck: [0.5, 0, 0], head: [0.2, 0, 0], lSh: [0.1 - 0.4 * smooth(range(t, 0, TJ)), 0, 0.35], rSh: [0.1 - 0.4 * smooth(range(t, 0, TJ)), 0, -0.35] }, FLAIL(t), panic));
      gp.setMouth(panic * (0.8 + 0.15 * Math.sin(t * 20)));
      rk.position.set(DOOR.x + 1.25, 0.85 + heli.position.y - fall * 1.0, DOOR.z + 0.05 + fwd * 0.9);
      rk.rotation.set(it * 2, it * 3, 0);
      const s = shake(t, 1.5);
      const k = easeOut(range(t, TJ, 2.16));
      place(c, [0.9 + s[0], 2.6 + s[1], 2.6], [lerp(-0.2, -0.1, k), lerp(0.4, -6, k), lerp(1.1, 1.8, k)]);
      return { dof: { focus: 3, aperture: 0.0008, maxblur: 0.005 }, bloom: 0.3 };
    },
  };
}

// ============ SHOT 3: ride along the fall, clouds rushing up ============
function shot3({ makeStage }) {
  const scene = makeStage({ shadowSize: 3, sunDir: [2, 6, 4] }); skyOnly(scene);
  const gp = makeHuman('gramps'); scene.add(gp.root);
  const clouds = cloudField(scene, 26, 37, 16, [-40, 40], [1.5, 3.5], 3);
  const wind = windLines(50, 3, [2.5, 6, 2.5]); scene.add(wind);
  const c = cam(40);
  const DUR = 4.56;
  return {
    scene, camera: c,
    update(t) {
      const speed = lerp(6, 40, smooth(range(t, 0, 3.0)));
      const rise = 6 * t + 34 * Math.max(0, t - 0.2) * smooth(range(t, 0, 3.0)) * 0.8;
      clouds.update(rise); wind.update(t, speed * 0.6, 0.55);
      const k = smooth(range(t, 0.2, 2.0));
      const flap = 0.04 * Math.sin(t * 31);
      gp.setPose(blend(FLAIL(t), { ...ARCH, neck: [-0.45, 0.08 * Math.sin(t * 7), flap], head: [-0.25, 0, flap] }, k));
      gp.setMouth(lerp(0.85, 0.55, k) + 0.12 * Math.sin(t * 23));
      bellyDown(gp, V(0, 0, 0), lerp(0.9, Math.PI / 2, k) + 0.05 * Math.sin(t * 2), lerp(0.5 * Math.sin(t * 3), 0.04 * Math.sin(t * 1.3), k));
      const a = lerp(0.7, 1.25, easeInOut(range(t, 0, DUR)));
      const R = lerp(3.4, 2.6, easeInOut(range(t, 0, DUR)));
      const s = shake(t, 2.5 + 2 * k, 5);
      place(c, [Math.sin(a) * R + s[0], lerp(-0.2, -0.55, k) + s[1], Math.cos(a) * R + 0.4], [0, 0.0, 0.45]);
      return { dof: { focus: R, aperture: 0.002, maxblur: 0.008 }, bloom: 0.3 };
    },
  };
}

// ============ SHOT 4: spread flat, red ripple = air pushing on his whole body ============
function shot4({ makeStage }) {
  const scene = makeStage({ shadowSize: 3, sunDir: [2, 6, 4] }); skyOnly(scene);
  const gp = makeHuman('gramps'); scene.add(gp.root);
  const clouds = cloudField(scene, 22, 51, 18, [-40, 40], [1.5, 3.5], 3);
  const wind = windLines(60, 9, [2.5, 6, 2.5]); scene.add(wind);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  disc.rotation.x = Math.PI / 2; disc.scale.set(1.05, 1.0, 1); disc.position.set(0, -0.24, 0.45);
  scene.add(disc);
  const rp = rippleOverlay(disc); rp.material.side = THREE.DoubleSide;
  const c = cam(40);
  return {
    scene, camera: c,
    update(t) {
      clouds.update(40 * t + 120); wind.update(t + 4, 40, 0.5);
      gp.setPose({ ...ARCH, lSh: [0, 0, 1.4 + 0.05 * Math.sin(t * 5)], rSh: [0, 0, -1.4 - 0.05 * Math.sin(t * 5)] });
      gp.setMouth(0.15);
      bellyDown(gp, V(0, 0, 0), Math.PI / 2 + 0.03 * Math.sin(t * 2), 0.03 * Math.sin(t * 1.4));
      const u = rp.material.uniforms;
      u.uCenter.value.set(0, 0, 0);
      u.uRadius.value = 0.15 + easeOut(range(t, 0.2, 2.2)) * 1.3;
      u.uAmp.value = smooth(range(t, 0.1, 0.4));
      u.uRings.value = 26; u.uSpot.value = 0.25; u.uSpotAmp.value = 0.6; u.uTime.value = t * 0.8;
      u.uBlot.value = 0.5 * smooth(range(t, 1.2, 2.6));
      const k = easeInOut(range(t, 0, 3.28));
      const s = shake(t, 2, 9);
      place(c, [lerp(1.4, 0.7, k) + s[0], lerp(-3.4, -3.9, k) + s[1], lerp(2.6, 1.4, k)], [0, 0, 0.45], 0);
      return { dof: { focus: c.position.length(), aperture: 0.0015, maxblur: 0.006 }, bloom: 0.35 };
    },
  };
}

// ============ SHOT 5: the parachute bursts open, big red push on the canopy ============
function shot5({ makeStage }) {
  const scene = makeStage({ shadowSize: 6, sunDir: [2, 6, 4] }); skyOnly(scene);
  const gp = makeHuman('gramps'); scene.add(gp.root);
  const ch = parachute(4.2, 3.0); scene.add(ch);
  const rp = rippleOverlay(ch.canopy); rp.material.side = THREE.DoubleSide;
  const clouds = cloudField(scene, 24, 77, 22, [-40, 40], [2, 4], 6);
  const wind = windLines(50, 13, [3, 7, 3]); scene.add(wind);
  const c = cam(50);
  const TO = 0.75; // canopy starts to open
  return {
    scene, camera: c,
    update(t) {
      const op = t < TO ? 0 : Math.min(1.06, easeOut(range(t, TO, TO + 0.7)) * 1.06) - 0.06 * smooth(range(t, TO + 0.7, TO + 1.1));
      const swing = smooth(range(t, TO + 0.2, TO + 1.0));
      const rise = 40 * t - 30 * Math.max(0, t - TO - 0.2) * swing;
      clouds.update(rise); wind.update(t, lerp(40, 6, swing), lerp(0.5, 0.15, swing));
      // pull the cord, then swing upright
      const pull = smooth(range(t, 0.15, 0.55)) * (1 - smooth(range(t, 1.0, 1.4)));
      const hang = { spine: [0.05, 0, 0], neck: [0.1, 0, 0], lSh: [-2.7, 0, 0.25], rSh: [-2.7, 0, -0.25], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0], lHip: [-0.15, 0, 0.08], rHip: [-0.05, 0, -0.08], lKn: [0.25, 0, 0], rKn: [0.15, 0, 0] };
      const pose = blend({ ...ARCH, rSh: [lerp(0, -1.0, pull), 0, lerp(-1.4, -0.3, pull)], rEl: [lerp(0, -1.6, pull), 0, lerp(-1, 0, pull)] }, hang, swing);
      gp.setPose(pose);
      gp.setMouth(t < TO + 0.4 ? 0.2 : 0.8 * (1 - smooth(range(t, TO + 0.6, TO + 1.8))));
      const jerk = Math.sin(Math.min(1, Math.max(0, t - TO - 0.5) / 0.5) * Math.PI) * 0.4;
      bellyDown(gp, V(0, -jerk * 0.6, 0), lerp(Math.PI / 2, 0.08 * Math.sin(t * 2.5), swing), 0);
      gp.root.updateMatrixWorld(true);
      const anchor = gp.j.chest.localToWorld(V(0, 0.32, -0.12));
      ch.position.copy(anchor); ch.visible = t > TO;
      ch.update(op, Math.sin(t * 4) * (1 - swing * 0.5));
      ch.rotation.z = 0.06 * Math.sin(t * 1.3) * swing;
      const u = rp.material.uniforms;
      const it = t - TO - 0.45;
      u.uCenter.value.set(0, 1, 0);
      u.uRadius.value = it > 0 ? 0.2 + easeOut(range(it, 0, 1.4)) * 1.4 : 0;
      u.uAmp.value = it > 0 ? Math.min(1, it * 4) * (1 - 0.4 * smooth(range(it, 1.4, 2.0))) : 0;
      u.uRings.value = 22; u.uSpot.value = 0.3; u.uSpotAmp.value = 0.7; u.uTime.value = t;
      const k = easeInOut(range(t, 0, 2.68));
      const sh = shake(t, 1.5 + (t > TO + 0.4 ? 6 * Math.exp(-(t - TO - 0.4) * 4) : 0), 13);
      place(c, [lerp(2.4, 4.2, k) + sh[0], lerp(-0.6, -1.2, k) + sh[1], lerp(3.2, 6.6, k)], [0, lerp(0.2, 2.0, k), 0]);
      return { dof: { focus: c.position.length(), aperture: 0.0008, maxblur: 0.004 }, bloom: 0.3 };
    },
  };
}

// ============ SHOT 6: drifting down calmly ============
function shot6({ makeStage }) {
  const scene = makeStage({ shadowSize: 6, sunDir: [2, 6, 4] }); skyOnly(scene);
  const gp = makeHuman('gramps'); scene.add(gp.root);
  const ch = parachute(4.2, 3.0); scene.add(ch);
  const clouds = cloudField(scene, 24, 91, 30, [-40, 40], [2, 4], 13);
  const c = cam(46);
  return {
    scene, camera: c,
    update(t) {
      clouds.update(5.5 * t + 20);
      const sw = 0.06 * Math.sin(t * 1.4);
      gp.setPose({ spine: [0.05, 0, 0], neck: [0.25, 0.3 * Math.sin(t * 0.8), 0], head: [0.1, 0, 0], lSh: [-2.75, 0, 0.25], rSh: [-2.75, 0, -0.25], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0], lHip: [-0.1 + 0.15 * Math.sin(t * 2), 0, 0.08], rHip: [-0.1 - 0.15 * Math.sin(t * 2), 0, -0.08], lKn: [0.3, 0, 0], rKn: [0.3, 0, 0], lAn: [0.3, 0, 0], rAn: [0.3, 0, 0] });
      gp.setMouth(0);
      gp.root.rotation.set(0, 0.3, sw);
      gp.root.position.set(0, -0.95, 0);
      gp.root.updateMatrixWorld(true);
      ch.position.copy(gp.j.chest.localToWorld(V(0, 0.32, -0.12)));
      ch.rotation.z = sw * 0.6; ch.update(1, Math.sin(t * 3));
      const k = easeInOut(range(t, 0, 2.52));
      const a = lerp(-0.3, 0.25, k);
      place(c, [Math.sin(a) * 8.5, lerp(3.2, 2.2, k), Math.cos(a) * 8.5], [0, 1.3, 0]);
      return { dof: { focus: 8.5, aperture: 0.0006, maxblur: 0.004 }, bloom: 0.3 };
    },
  };
}

// ============ SHOT 7: soft landing next to the bingo sign ============
function shot7({ makeStage }) {
  const scene = makeStage({ shadowSize: 6, sunDir: [-3, 6, 5] });
  scene.add(grass());
  const sign = bingoSign(); sign.position.set(1.35, 0, -0.9); sign.rotation.y = -0.35; scene.add(sign);
  const gp = makeHuman('gramps'); scene.add(gp.root);
  const ch = parachute(4.2, 3.0); scene.add(ch);
  const c = cam(40);
  const TL = 0.9; // touchdown
  return {
    scene, camera: c,
    update(t) {
      const y = t < TL ? (TL - t) * 3.2 : 0;
      const it = t - TL;
      const squat = it > 0 ? Math.sin(Math.min(1, it / 0.5) * Math.PI) * 0.6 : 0;
      const turn = smooth(range(t, 1.9, 2.6));
      const fix = smooth(range(t, 2.8, 3.2)) * (1 - smooth(range(t, 3.7, 4.0)));
      const air = { lSh: [-2.75, 0, 0.25], rSh: [-2.75, 0, -0.25], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0], lHip: [-0.25, 0, 0.08], rHip: [-0.1, 0, -0.08], lKn: [0.3, 0, 0], rKn: [0.2, 0, 0], neck: [0.3, 0, 0] };
      const ground = {
        ...STAND, drop: -0.18 * squat, lHip: [-0.6 * squat, 0, 0.1], rHip: [-0.6 * squat, 0, -0.1], lKn: [1.2 * squat, 0, 0], rKn: [1.2 * squat, 0, 0], lAn: [-0.6 * squat, 0, -0.07], rAn: [-0.6 * squat, 0, 0.07],
        spine: [0.25 * squat, 0, 0], neck: [lerp(0.1, -0.05, turn), lerp(0, 0.5, turn), 0], head: [0, lerp(0, 0.25, turn), 0],
        lSh: [0.05 - 0.35 * squat, 0, 0.3 + 0.3 * squat], rSh: [lerp(0.05, -2.1, fix) - 0.35 * squat, 0, -0.3 - 0.3 * squat + 0.25 * fix], rEl: [lerp(-0.25, -1.75, fix), 0, 0],
      };
      gp.setPose(blend(air, ground, smooth(range(t, TL - 0.15, TL + 0.1))));
      gp.setMouth(t > 3.0 ? 0.35 : 0);
      gp.root.position.set(0, y, 0); gp.root.rotation.set(0, lerp(0.2, -0.25, turn), 0);
      gp.root.updateMatrixWorld(true);
      // canopy: comes down behind him and collapses on the grass
      const col = smooth(range(t, TL - 0.1, TL + 1.4));
      const top = gp.j.chest.localToWorld(V(0, 0.32, -0.12));
      ch.position.set(lerp(top.x, -0.6, col), lerp(top.y, 0.05, col), lerp(top.z, -1.2, col));
      ch.rotation.set(-1.25 * col, 0, 0.35 * col);
      ch.update(lerp(1, 0.25, col), Math.sin(t * 3) * (1 - col));
      const k = easeInOut(range(t, 0, 4.5));
      place(c, [lerp(0.6, 0.9, k), lerp(2.0, 1.35, k), lerp(5.6, 4.0, k)], [lerp(0.2, 0.55, k), lerp(1.7, 1.2, k), -0.4]);
      return { dof: { focus: c.position.distanceTo(V(0.3, 1.3, 0)), aperture: 0.0012, maxblur: 0.006 }, bloom: 0.25 };
    },
  };
}

export const SHOTS = [
  { start: 0.0, end: 2.72, build: shot1 },
  { start: 2.72, end: 4.88, build: shot2 },
  { start: 4.88, end: 9.44, build: shot3 },
  { start: 9.44, end: 12.72, build: shot4 },
  { start: 12.72, end: 15.4, build: shot5 },
  { start: 15.4, end: 17.92, build: shot6 },
  { start: 17.92, end: DURATION + 1, build: shot7 },
];
