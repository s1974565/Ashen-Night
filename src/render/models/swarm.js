// The swarm (잿떼): feral mining machines, radius ≈ 1.
import * as THREE from 'three';
import { ENEMIES, VISUALS } from '../../config/index.js';
import { around, ball, box, collect, cone, cyl, dome, ring, tube, wedge } from './kit.js';
import { massif } from './massif.js';

const PI = Math.PI;

/** A segmented abdomen: `n` overlapping plated rings shrinking toward the tail, with glowing gaps. */
function abdomen(k, { x, y, len, r, n = 3, flat = 0.75, droop = 0.1, seam = true, pulse }) {
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1), rr = r * (1 - 0.32 * t);
    const at = [x - len * t, y - droop * t, 0];
    k.body(ball(rr, 1), { at, scale: [1.05, flat, 1], m: i % 2 ? 'hull' : 'plate', pulse });
    if (seam && i < n - 1) {
      k.glow(ring(rr * 0.88, rr * 0.06, 8), { at: [at[0] - len / (2 * (n - 1)), at[1], 0], rot: [0, PI / 2, 0], scale: [1, flat, 1], c: 'seam', pulse });
    }
  }
}

const BUILDERS = {
  /** 진드기: the swarm's chaff. Flat plated tick, pincer jaws, six skittering legs. Kept cheap: it comes in hundreds. */
  mite(k) {
    k.body(ball(0.5, 1), { at: [-0.38, 0.72, 0], scale: [1.2, 0.82, 1.0] });
    k.body(dome(0.5, 7, 3), { at: [-0.38, 0.78, 0], scale: [1.25, 0.85, 1.06], m: 'plate' });
    k.mirror((s) => k.body(cone(0.06, 0.32), { at: [-0.3, 1.22, 0.14 * s], rot: [0.35 * s, 0, 0.5], m: 'armor' }));
    k.glow(box(0.05, 0.04, 0.7), { at: [-0.22, 1.18, 0], c: 'seam' });
    k.body(ball(0.3), { at: [0.12, 0.66, 0], scale: [1.1, 0.9, 1.05], m: 'plate' });
    k.body(box(0.3, 0.26, 0.34), { at: [0.42, 0.58, 0], rot: [0, 0, -0.25], m: 'hull' });
    k.mirror((s) => k.body(cone(0.065, 0.38), { at: [0.68, 0.48, 0.11 * s], rot: [0, 0.35 * s, -PI / 2 - 0.2], m: 'plate',
      jaw: { pivot: [0.5, 0.5, 0.11 * s], k: s * 0.8 } }));
    k.eyes([[0.55, 0.66, 0.09]], 0.06);
    k.glow(ball(0.09), { at: [-0.98, 0.7, 0], c: 'hot' });
    k.legPairs([[0.2, 0.68], [0.02, 0.05], [-0.15, -0.65]], { hipY: 0.55, hipZ: 0.25, kneeY: 0.86, kneeZ: 0.62, footZ: 0.9, w: 0.085 });
  },

  /** 도약충: grasshopper hunter. Narrow body, huge spring hind legs with glowing knees, raised scythe arms. */
  leaper(k) {
    abdomen(k, { x: -0.38, y: 0.78, len: 0.55, r: 0.3, n: 3, flat: 0.7, droop: 0.12 });
    k.body(ball(0.27, 1), { at: [0.14, 0.95, 0], scale: [1.3, 0.85, 0.9], rot: [0, 0, 0.45], m: 'plate' });
    const head = { pivot: [0.32, 1.12, 0], k: 0.35 };
    k.body(cone(0.17, 0.45, 5), { at: [0.52, 1.2, 0], rot: [0, 0, -PI / 2 + 0.5], m: 'plate', head });
    k.eyes([[0.45, 1.27, 0.09], [0.55, 1.2, 0.06]], 0.05);
    k.mirror((s) => {
      // scythe arms: shoulder → elbow up → blade down and forward; they lift when it winds up
      const arm = { pivot: [0.3, 1.05, 0.16 * s], k: 0.9 };
      k.strut('body', [0.3, 1.05, 0.16 * s], [0.55, 1.5, 0.26 * s], 0.065, { m: 'plate', head: arm });
      k.body(wedge(0.8, 0.16, 0.05), { at: [0.55, 1.48, 0.26 * s], rot: [0, 0, -1.25], m: 'armor', head: arm });
      k.glow(box(0.62, 0.025, 0.025), { at: [0.7, 1.12, 0.26 * s], rot: [0, 0, -1.25], c: 'seam', head: arm });
      // spring hind legs: thick plated femur rising to a high glowing knee, long shin planted far back
      k.leg([-0.05, 0.8, 0.22 * s], [-0.5, 1.38, 0.45 * s], [-1.05, 0, 0.5 * s], 0.15, s > 0 ? 0 : PI, { kneeGlow: 'hot', armor: true });
      k.leg([0.12, 0.74, 0.18 * s], [0.4, 0.82, 0.55 * s], [0.62, 0, 0.75 * s], 0.05, s > 0 ? PI : 0);
    });
    k.glow(box(0.5, 0.035, 0.04), { at: [-0.3, 1.0, 0], c: 'seam' });
  },

  /** 갑충: armoured beetle. Split dome shell, a heavy frontal shield with a visor slit and a ram horn. */
  beetle(k) {
    k.body(ball(0.7, 1), { at: [-0.2, 0.62, 0], scale: [1.25, 0.66, 1.0] });
    k.mirror((s) => {
      k.body(ball(0.72, 1), { at: [-0.28, 0.8, 0.26 * s], scale: [1.3, 0.62, 0.6], rot: [0.18 * s, 0, 0], m: 'plate' });
      k.glow(box(1.4, 0.03, 0.04), { at: [-0.25, 1.0, 0.48 * s], rot: [0.5 * s, 0, 0], c: 'seam' });
    });
    k.body(box(1.6, 0.06, 0.06), { at: [-0.25, 1.28, 0], m: 'joint' });
    // frontal shield: a curved, back-swept armour arc with a glowing visor slit, a lower lip and a ram horn
    const arc = (r, h, a) => tube(r, r * 0.92, h, 7, true, PI / 2 - a, a * 2);
    k.body(arc(0.72, 0.72, 0.85), { at: [0.2, 0.6, 0], rot: [0, 0, 0.35], scale: [1, 1, 1.1], m: 'armor' });
    k.body(arc(0.78, 0.12, 0.8), { at: [0.2, 0.22, 0], m: 'plate' });
    k.glow(ring(0.72, 0.03, 9, 1.3), { at: [0.17, 0.72, 0], rot: [PI / 2, 0, -0.65], c: 'eye' });
    k.mirror((s) => k.body(cone(0.07, 0.4), { at: [0.72, 1.02, 0.28 * s], rot: [0.2 * s, 0, -0.9], m: 'armor' }));
    k.body(wedge(0.5, 0.3, 0.2), { at: [0.82, 0.3, 0], rot: [0, 0, 0.1], m: 'armor' });
    k.legPairs([[0.3, 0.75], [-0.1, -0.05], [-0.45, -0.85]], { hipY: 0.42, hipZ: 0.5, kneeY: 0.68, kneeZ: 0.92, footZ: 1.12, w: 0.15, armor: true });
  },

  /** 산포기: artillery bug. A glowing acid sac in a rib cage and a launcher neck that rears to fire. */
  spitter(k) {
    const sac = { pivot: [-0.4, 1.12, 0], k: 0.12 };
    k.glow(ball(0.55, 1), { at: [-0.4, 1.12, 0], scale: [1.1, 1.0, 0.95], c: 'core', pulse: sac });
    for (let i = 0; i < 4; i++) {
      k.body(ring(0.58 - Math.abs(i - 1.5) * 0.05, 0.05, 9, PI * 1.25),
        { at: [-0.75 + i * 0.22, 1.12, 0], rot: [0, PI / 2, -PI * 0.12], m: 'plate', pulse: sac });
    }
    k.body(box(1.0, 0.06, 0.08), { at: [-0.4, 1.7, 0], m: 'joint', pulse: sac });
    k.body(ball(0.32, 1), { at: [0.18, 0.66, 0], scale: [1.25, 0.85, 0.95], m: 'plate' });
    const neck = { pivot: [0.25, 0.8, 0], k: 0.45 };
    k.strut('body', [0.25, 0.78, 0], [0.72, 1.75, 0], 0.13, { taper: 1.25, seg: 6, m: 'hull', head: neck });
    for (let i = 0; i < 3; i++) {
      k.body(ring(0.15 + i * 0.01, 0.035, 7), { at: [0.36 + i * 0.12, 1.0 + i * 0.25, 0], rot: [PI / 2, 0.45, 0], m: 'plate', head: neck });
    }
    k.glow(ring(0.15, 0.045, 8), { at: [0.74, 1.79, 0], rot: [PI / 2, 0.45, 0], c: 'hot', head: neck });
    k.eyes([[0.45, 0.68, 0.11], [0.4, 0.78, 0.07]], 0.045);
    k.mirror((s) => k.body(cone(0.05, 0.3), { at: [0.55, 0.55, 0.1 * s], rot: [0, 0.3 * s, -PI / 2 - 0.4], m: 'plate',
      jaw: { pivot: [0.42, 0.58, 0.1 * s], k: s * 0.6 } }));
    k.legPairs([[0.25, 0.85], [-0.15, -0.1], [-0.45, -0.95]], { hipY: 0.6, hipZ: 0.22, kneeY: 0.98, kneeZ: 0.72, footZ: 0.95, w: 0.075 });
  },

  /** 자폭충: a waddling bomb. Fat body, caged yellow fuse sac that swells, hazard chevrons, a lit fuse spike. */
  bomber(k) {
    k.body(ball(0.55, 1), { at: [0.1, 0.45, 0], scale: [1.15, 0.7, 0.95] });
    const sac = { pivot: [-0.2, 0.85, 0], k: 0.2 };
    k.glow(ball(0.48, 1), { at: [-0.2, 0.85, 0], c: 'core', pulse: sac });
    k.body(ring(0.47, 0.05, 10), { at: [-0.2, 0.85, 0], rot: [PI / 2, 0, 0], m: 'plate', pulse: sac });
    for (let i = 0; i < 3; i++) k.body(ring(0.5, 0.04, 10, PI), { at: [-0.2, 0.85, 0], rot: [0, (i / 3) * PI, 0], m: 'joint', pulse: sac });
    k.strut('body', [-0.2, 1.26, 0], [-0.42, 1.34, 0], 0.04, { m: 'joint', pulse: sac });
    k.glow(ball(0.08), { at: [-0.44, 1.36, 0], c: 'hot', pulse: sac });
    k.body(box(0.3, 0.24, 0.5), { at: [0.66, 0.42, 0], m: 'plate' });
    for (let i = 0; i < 3; i++) {
      k.mirror((s) => k.glow(box(0.05, 0.05, 0.2), { at: [0.55 - i * 0.18, 0.72 - i * 0.02, 0.18 * s], rot: [0, 0.7 * s, 0], c: 'core' }));
    }
    k.eyes([[0.8, 0.48, 0.1]], 0.055);
    k.legPairs([[0.3, 0.6], [0.0, 0.0], [-0.3, -0.55]], { hipY: 0.36, hipZ: 0.4, kneeY: 0.55, kneeZ: 0.75, footZ: 0.92, w: 0.08 });
  },

  /** 돌격기: the ram. Hunched armour front with two forward horns, spined back, a glowing rear weak spot. */
  charger(k) {
    k.body(ball(0.66, 1), { at: [0.0, 0.86, 0], scale: [1.3, 1.0, 1.0] });
    abdomen(k, { x: -0.6, y: 0.62, len: 0.45, r: 0.42, n: 2, flat: 0.8, droop: 0.12 });
    k.glow(ball(0.24, 1), { at: [-1.02, 0.56, 0], c: 'core' }); // weak spot
    // armoured head and shoulders
    k.body(tube(0.9, 0.82, 0.95, 7, true, PI / 2 - 0.9, 1.8), { at: [-0.15, 0.82, 0], rot: [0, 0, 0.28], m: 'armor' });
    k.body(dome(0.68, 8, 3), { at: [0.2, 1.08, 0], scale: [1.3, 0.72, 1.05], m: 'armor' });
    k.mirror((s) => {
      k.body(box(0.22, 0.55, 0.45), { at: [0.45, 0.78, 0.66 * s], rot: [0, 0.8 * s, -0.3], m: 'armor' });
      k.body(cone(0.13, 0.95, 5), { at: [1.12, 0.5, 0.28 * s], rot: [0.12 * s, 0, -PI / 2 + 0.3], m: 'plate' });
    });
    k.body(box(0.3, 0.18, 0.6), { at: [0.95, 0.32, 0], m: 'joint', head: { pivot: [0.8, 0.4, 0], k: -0.3 } });
    for (let i = 0; i < 5; i++) k.body(cone(0.07, 0.34 - i * 0.03), { at: [0.2 - i * 0.25, 1.38 - i * 0.12, 0], rot: [0, 0, 0.55], m: 'plate' });
    k.glow(ring(0.9, 0.035, 8, 1.3), { at: [-0.13, 0.98, 0], rot: [PI / 2, 0, -0.65], c: 'eye' });
    k.mirror((s) => k.glow(box(0.9, 0.04, 0.04), { at: [-0.05, 0.95, 0.58 * s], rot: [0.4 * s, 0, -0.1], c: 'seam' }));
    k.legPairs([[0.4, 0.95], [0.0, 0.0], [-0.35, -0.85]], { hipY: 0.55, hipZ: 0.45, kneeY: 0.88, kneeZ: 0.82, footZ: 1.0, w: 0.19, armor: true });
  },

  /** 날벌레: wasp drone. Segmented body, glowing stinger, two pairs of buzzing wings, legs dangling. */
  flyer(k) {
    k.body(ball(0.28, 1), { at: [0.1, 0, 0], scale: [1.3, 0.85, 0.85], m: 'plate' });
    k.body(ball(0.18), { at: [0.48, 0.02, 0], m: 'hull' });
    abdomen(k, { x: -0.3, y: -0.05, len: 0.55, r: 0.24, n: 3, flat: 0.85, droop: 0.1 });
    k.body(cone(0.07, 0.35), { at: [-1.05, -0.17, 0], rot: [0, 0, PI / 2 + 0.2], m: 'plate' });
    k.glow(ball(0.06), { at: [-1.2, -0.2, 0], c: 'hot' });
    k.eyes([[0.58, 0.06, 0.09]], 0.07);
    k.mirror((s) => {
      for (const [x, ph, len] of [[0.12, 0, 1.25], [-0.15, 0.9, 1.0]]) {
        const wing = { phase: ph, root: 0.1, span: len };
        k.body(box(0.36, 0.02, len), { at: [x, 0.2, (0.1 + len / 2) * s], rot: [0.1 * s, 0.25 * s, 0], m: 'membrane', wing });
        k.glow(box(0.025, 0.025, len * 0.95), { at: [x + 0.17, 0.21, (0.1 + len / 2) * s], rot: [0.1 * s, 0.25 * s, 0], c: 'seam', wing });
      }
      for (const x of [0.2, 0, -0.15]) k.strut('body', [x, -0.15, 0.1 * s], [x - 0.15, -0.6, 0.25 * s], 0.025, { m: 'joint' });
    });
  },

  /** 약탈기: the enemy walker. Hunched armoured cab on reverse-jointed legs, a coil cannon and a claw. */
  reaver(k) {
    const cab = [0.1, 3.4, 0];
    k.body(box(0.6, 0.4, 0.9), { at: [0, 3.0, 0], m: 'joint' });
    k.body(ball(0.6, 1), { at: cab, scale: [1.35, 0.72, 0.95], rot: [0, 0, -0.3], m: 'hull' });
    k.body(box(1.05, 0.14, 1.15), { at: [-0.05, 3.85, 0], rot: [0, 0, -0.22], m: 'armor' });
    k.body(box(0.65, 0.14, 0.95), { at: [-0.62, 3.68, 0], rot: [0, 0, 0.35], m: 'armor' });
    k.mirror((s) => k.body(box(0.7, 0.5, 0.1), { at: [0.2, 3.35, 0.6 * s], rot: [0.25 * s, 0, -0.25], m: 'armor' }));
    const head = { pivot: [0.7, 3.25, 0], k: 0.25 };
    k.body(ball(0.3), { at: [0.9, 3.15, 0], scale: [1.4, 0.7, 0.9], rot: [0, 0, -0.35], m: 'armor', head });
    k.glow(box(0.05, 0.06, 0.36), { at: [1.27, 3.08, 0], rot: [0, 0, -0.35], c: 'eye', head });
    k.eyes([[1.18, 2.98, 0.1]], 0.045, 'hot');
    for (let i = 0; i < 3; i++) {
      k.mirror((s) => k.glow(box(0.35, 0.04, 0.04), { at: [-0.5 - i * 0.1, 3.85 - i * 0.12, 0.28 * s], rot: [0, 0, 0.35], c: 'seam' }));
    }
    k.mirror((s) => {
      k.strut('body', [-0.7, 3.95, 0.25 * s], [-1.0, 4.7, 0.3 * s], 0.025, { m: 'joint' }); // antennae
      k.glow(ball(0.05), { at: [-1.0, 4.72, 0.3 * s], c: 'hot' });
      const hip = [0, 3.0, 0.45 * s];
      const L = k.leg(hip, [0.55, 1.95, 0.52 * s], [0.2, 0.05, 0.52 * s], 0.2, s > 0 ? 0 : PI, { mid: [-0.38, 0.75, 0.52 * s], armor: true, kneeGlow: 'seam' });
      k.body(box(0.65, 0.1, 0.32), { at: [0.28, 0.05, 0.52 * s], m: 'armor', leg: L });
      k.body(cone(0.06, 0.35), { at: [-0.52, 0.28, 0.52 * s], rot: [0, 0, 0.9], m: 'plate', leg: L });
    });
    // coil cannon (right) and claw (left)
    const gun = { pivot: [0.2, 3.25, 0.78], k: 0.12 };
    k.body(box(0.6, 0.38, 0.38), { at: [0.2, 3.25, 0.78], m: 'armor', head: gun });
    k.strut('body', [0.3, 3.2, 0.8], [2.1, 3.2, 0.8], 0.14, { taper: 1, seg: 6, m: 'joint', head: gun, pivot: gun.pivot });
    for (let i = 0; i < 5; i++) k.glow(ring(0.17, 0.035, 8), { at: [0.8 + i * 0.25, 3.2, 0.8], rot: [0, PI / 2, 0], c: 'core', head: gun });
    k.glow(ball(0.11), { at: [2.12, 3.2, 0.8], c: 'hot', head: gun });
    const claw = { pivot: [0.15, 3.35, -0.62], k: 0.5 };
    k.strut('body', [0.15, 3.35, -0.64], [0.6, 2.7, -0.74], 0.1, { m: 'plate', head: claw });
    k.strut('body', [0.6, 2.7, -0.74], [1.05, 2.95, -0.74], 0.07, { m: 'joint', head: claw });
    k.body(wedge(0.4, 0.15, 0.05), { at: [1.05, 2.97, -0.74], rot: [0, 0, -0.6], m: 'plate', head: claw });
    k.body(wedge(0.35, 0.12, 0.05), { at: [1.05, 2.92, -0.74], rot: [0, 0, -1.4], m: 'plate', head: claw });
  },

  /** 포대: a dug-in mortar. Four braced legs, an armoured turret ring, a heavy tube and glowing shell sacs. */
  mortar(k) {
    k.body(cyl(0.75, 0.95, 0.3, 8), { at: [0, 0.32, 0], m: 'hull' });
    k.body(ring(0.82, 0.12, 10), { at: [0, 0.45, 0], rot: [PI / 2, 0, 0], m: 'armor' });
    k.body(box(0.85, 0.5, 0.85), { at: [-0.1, 0.72, 0], m: 'armor' });
    k.mirror((s) => k.body(box(0.7, 0.45, 0.1), { at: [-0.05, 0.75, 0.47 * s], rot: [0.2 * s, 0, 0], m: 'plate' }));
    const tube = { pivot: [-0.2, 0.85, 0], k: -0.18 };
    k.strut('body', [-0.3, 0.75, 0], [0.62, 1.38, 0], 0.27, { taper: 0.9, seg: 7, m: 'joint', head: tube });
    for (let i = 0; i < 3; i++) k.body(ring(0.27, 0.05, 8), { at: [-0.02 + i * 0.24, 0.95 + i * 0.16, 0], rot: [PI / 2, 0.97, 0], m: 'armor', head: tube });
    k.glow(ring(0.21, 0.06, 8), { at: [0.64, 1.4, 0], rot: [PI / 2, 0.97, 0], c: 'hot', head: tube });
    for (let i = 0; i < 3; i++) {
      const a = PI * 0.7 + i * 0.3;
      k.glow(ball(0.15, 1), { at: [Math.cos(a) * 0.6, 0.62, Math.sin(a) * 0.6], c: 'core',
        pulse: { pivot: [Math.cos(a) * 0.6, 0.62, Math.sin(a) * 0.6], k: 0.15 } });
    }
    k.eyes([[0.38, 0.85, 0.12], [0.4, 0.75, 0.2]], 0.045);
    for (const [x, z] of [[0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]) {
      k.leg([x * 0.6, 0.45, z * 0.5], [x * 1.3, 0.75, z * 1.0], [x * 1.75, 0, z * 1.25], 0.11, 0, { armor: true });
    }
  },

  /** 가시탑: a turret that was grown, not built. Splayed roots, a crooked stalk of overlapping scales and thorns, a caged glowing bulb on top. */
  thorn(k) {
    const lean = 0.3; // how far ahead of its foot the bulb hangs
    const spine = (t) => [lean * t - 0.22 * Math.sin(t * PI), 0.1 + 1.8 * t]; // [ahead, up] along the stalk
    const beside = (t, r, a, up = 0) => { const [x, y] = spine(t); return [x + Math.cos(a) * r, y + up, Math.sin(a) * r]; };
    around(5, (a, i) => {
      const reach = 1.05 + (i % 2) * 0.2, on = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
      k.strut('body', on(0.12, 0.62), on(reach * 0.62, 0.3), 0.15, { m: 'joint', taper: 0.8 });
      k.strut('body', on(reach * 0.6, 0.32), on(reach, -0.1), 0.13, { m: 'plate', taper: 0.25 });
      k.body(cone(0.06, 0.36), { at: on(reach * 0.62, 0.45), rot: [0, -a, -0.5], m: 'armor' });
    }, 0.3);
    for (let i = 0; i < 3; i++) k.strut('body', beside(i / 3, 0, 0), beside((i + 1) / 3, 0, 0), 0.34 - i * 0.05, { taper: 0.85, seg: 6 });
    for (let tier = 0; tier < 4; tier++) {
      const t = 0.12 + tier * 0.24, r = 0.36 - tier * 0.05, turn = tier * 0.63;
      around(5, (a, i) => k.body(box(0.08, 0.6 - tier * 0.06, 0.46 - tier * 0.06),
        { at: beside(t, r, a), rot: [0, -a, -0.3], m: (i + tier) % 2 ? 'plate' : 'armor' }), turn);
      around(3, (a) => k.body(cone(0.07, 0.56 - tier * 0.07), { at: beside(t, r + 0.22, a, 0.2), rot: [0, -a, -1.05], m: 'armor' }), turn + 0.3);
      if (tier) k.glow(ring(r * 0.95, 0.03, 8), { at: beside(t - 0.13, 0, 0), rot: [PI / 2, 0, 0], c: 'seam' });
    }
    const bulb = { pivot: [lean, 2.36, 0], k: 0.34 }, claws = { pivot: bulb.pivot, k: 0.16 }; // the claws open as it swells
    k.glow(ball(0.4, 1), { at: bulb.pivot, scale: [1, 1.15, 1], pulse: bulb });
    around(5, (a) => {
      const on = (r, y) => [lean + Math.cos(a) * r, y, Math.sin(a) * r];
      k.strut('body', on(0.2, 1.82), on(0.54, 2.3), 0.1, { m: 'plate', pulse: claws });
      k.strut('body', on(0.53, 2.26), on(0.3, 2.98), 0.085, { m: 'armor', taper: 0.15, pulse: claws });
    }, 0.5);
  },

  /** 화로: a squat furnace of dark iron. Glowing mouths between the ribs all around its belly (its weak band), hottest at the bed; a chimney on top. */
  furnace(k) {
    const MOUTHS = 6, step = (PI * 2) / MOUTHS, on = (r, y, a) => [Math.cos(a) * r, y, Math.sin(a) * r];
    k.body(cyl(1.04, 1.3, 0.62, 12), { at: [0, 0.24, 0], m: 'plate' });
    k.body(ring(1.06, 0.1, 16), { at: [0, 0.56, 0], rot: [PI / 2, 0, 0], m: 'armor' });
    around(7, (a, i) => {
      k.body(ball(0.3 + (i % 3) * 0.05), { at: on(1.24, 0.02, a), scale: [1, 0.7, 1], rot: [i, a, 0], m: 'hull' }); // slag at its foot
      k.glow(box(0.4, 0.03, 0.05), { at: on(1.22, 0.34, a + 0.45), rot: [0, -a - 0.45, -0.5], c: 'seam' });
    });
    // the fire behind the ribs
    for (const [c, y0, y1] of [['hot', 0.72, 1.3], ['glow', 1.3, 2.05], ['core', 2.05, 2.86]]) {
      k.glow(cyl(0.84, 0.84, y1 - y0, 12, true), { at: [0, (y0 + y1) / 2, 0], c });
    }
    around(MOUTHS, (a) => {
      k.strut('body', on(1, 0.5, a), on(1.12, 1.6, a), 0.2, { m: 'armor', taper: 1, seg: 5 });
      k.strut('body', on(1.12, 1.55, a), on(0.92, 2.9, a), 0.2, { m: 'plate', taper: 0.9, seg: 5 });
      k.body(box(0.16, 0.3, 0.3), { at: on(1.2, 1.6, a), rot: [0, -a, 0], m: 'steel' });
      const m = a + step / 2;
      k.body(box(0.42, 0.14, 0.72), { at: on(1.1, 0.82, m), rot: [0, -m, -0.22], m: 'armor' }); // sill
      k.body(box(0.26, 0.26, 0.7), { at: on(0.98, 2.74, m), rot: [0, -m, 0.2], m: 'armor' }); // lintel
      for (const s of [-0.13, 0.13]) k.strut('body', on(1.02, 0.8, m + s), on(0.96, 2.7, m + s), 0.032, { m: 'joint', taper: 1 }); // bars
    });
    k.body(cyl(0.5, 1.06, 0.5, 12), { at: [0, 3.08, 0], m: 'plate' });
    k.body(ring(1, 0.09, 16), { at: [0, 2.86, 0], rot: [PI / 2, 0, 0], m: 'armor' });
    k.glow(ring(0.5, 0.035, 12), { at: [0, 3.32, 0], rot: [PI / 2, 0, 0], c: 'seam' });
    k.body(cyl(0.32, 0.46, 0.84, 9), { at: [0, 3.68, 0], m: 'rust' });
    k.body(ring(0.34, 0.07, 10), { at: [0, 4.1, 0], rot: [PI / 2, 0, 0], m: 'armor' });
    k.glow(cyl(0.29, 0.29, 0.05, 9), { at: [0, 4.09, 0], c: 'hot' });
    around(3, (a) => k.strut('body', on(0.86, 2.95, a), on(0.33, 3.86, a), 0.05, { m: 'girder', taper: 1 }), 0.4); // stays
  },

  /** 불씨 지뢰: a clump of plates and thorns flat on the ground, an ember in its middle. Kept cheap: a base has dozens. */
  mine(k) {
    k.body(dome(0.6, 6, 2), { scale: [1, 0.52, 1] });
    around(6, (a, i) => {
      const r = 0.6 + (i % 2) * 0.08;
      k.body(box(0.62, 0.07, 0.56), { at: [Math.cos(a) * r, 0.2, Math.sin(a) * r], rot: [0, -a, -0.42], m: i % 2 ? 'plate' : 'armor' });
      k.body(cone(0.08, 0.5), { at: [Math.cos(a + 0.5) * 0.74, 0.28, Math.sin(a + 0.5) * 0.74], rot: [0, -a - 0.5, -0.95], m: 'armor' });
    });
    around(3, (a) => {
      k.body(cone(0.07, 0.44), { at: [Math.cos(a) * 0.4, 0.45, Math.sin(a) * 0.4], rot: [0, -a, -0.3], m: 'armor' });
      k.glow(box(0.5, 0.05, 0.05), { at: [Math.cos(a + 0.5) * 0.5, 0.32, Math.sin(a + 0.5) * 0.5], rot: [0, -a - 0.5, -0.4], c: 'seam' });
    }, 0.4);
    k.glow(dome(0.27, 5, 2), { at: [0, 0.28, 0], pulse: { pivot: [0, 0.28, 0], k: 0.25 } });
  },

  /** 군체: the brood carrier. Broad plated body hauling glowing egg pods, eight legs, mandibles. */
  brood(k) {
    k.body(ball(0.8, 1), { at: [-0.1, 0.78, 0], scale: [1.3, 0.72, 1.05] });
    for (let i = 0; i < 4; i++) {
      k.body(dome(0.62, 7, 2), { at: [0.55 - i * 0.42, 0.95 - Math.abs(i - 1) * 0.04, 0], scale: [0.6, 0.75, 1.35], m: i % 2 ? 'plate' : 'armor' });
    }
    k.body(box(0.5, 0.45, 0.75), { at: [0.95, 0.66, 0], rot: [0, 0, -0.2], m: 'armor' });
    k.eyes([[1.18, 0.75, 0.18], [1.15, 0.86, 0.1]], 0.06, 'hot');
    k.mirror((s) => k.body(cone(0.07, 0.45), { at: [1.35, 0.5, 0.16 * s], rot: [0, 0.4 * s, -PI / 2 - 0.3], m: 'plate',
      jaw: { pivot: [1.15, 0.5, 0.16 * s], k: s * 0.7 } }));
    const pods = [[-0.25, 1.38, 0, 0.27], [0.2, 1.3, 0.38, 0.2], [0.2, 1.3, -0.38, 0.2], [-0.7, 1.22, 0.42, 0.24],
      [-0.7, 1.22, -0.42, 0.24], [-1.1, 1.0, 0, 0.26]];
    pods.forEach(([x, y, z, r], i) => {
      const pulse = { pivot: [x, y, z], k: 0.12, phase: i };
      k.glow(ball(r, 1), { at: [x, y, z], scale: [1, 1.2, 1], c: 'core', pulse });
      k.body(ring(r * 1.02, 0.03, 8), { at: [x, y, z], rot: [PI / 2, 0, 0], m: 'joint', pulse });
    });
    k.legPairs([[0.6, 1.05], [0.2, 0.3], [-0.2, -0.3], [-0.6, -1.05]], { hipY: 0.55, hipZ: 0.7, kneeY: 0.95, kneeZ: 1.1, footZ: 1.28, w: 0.12, armor: true });
  },

  /** 둥지: a dug-in hive mound. Slag boulders, spikes, vent chimneys and a pulsing furnace core in the crater. */
  nest(k) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2, r = 0.72 + (i % 2) * 0.12;
      k.body(ball(0.4 + (i % 3) * 0.07), { at: [Math.cos(a) * r, 0.3, Math.sin(a) * r], scale: [1, 0.9 + (i % 2) * 0.45, 1],
        rot: [i, i * 2, 0], m: i % 3 ? 'hull' : 'plate' });
      k.body(cone(0.08, 0.7 + (i % 3) * 0.15), { at: [Math.cos(a) * (r + 0.12), 0.75, Math.sin(a) * (r + 0.12)],
        rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], m: 'armor' });
      k.glow(box(0.04, 0.5, 0.06), { at: [Math.cos(a + 0.3) * 0.95, 0.28, Math.sin(a + 0.3) * 0.95], rot: [0, -a, 0.3], c: 'seam' });
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.4;
      k.body(cyl(0.09, 0.14, 0.7, 6), { at: [Math.cos(a) * 0.55, 0.9, Math.sin(a) * 0.55], rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25], m: 'joint' });
      k.glow(ring(0.09, 0.03, 6), { at: [Math.cos(a) * 0.6, 1.25, Math.sin(a) * 0.6], rot: [PI / 2, 0, 0], c: 'hot' });
    }
    k.body(cyl(0.6, 0.95, 0.4, 9), { at: [0, 0.2, 0], m: 'hull' });
    const core = { pivot: [0, 0.72, 0], k: 0.18 };
    k.glow(ball(0.42, 1), { at: [0, 0.72, 0], c: 'hot', pulse: core });
    k.glow(ring(0.55, 0.05, 12), { at: [0, 0.6, 0], rot: [PI / 2, 0, 0], c: 'eye' });
    for (let i = 0; i < 6; i++) {
      k.body(box(0.05, 0.55, 0.08), { at: [Math.cos(i * 1.05) * 0.3, 0.95, Math.sin(i * 1.05) * 0.3],
        rot: [Math.sin(i * 1.05) * 0.5, 0, -Math.cos(i * 1.05) * 0.5], m: 'joint', pulse: core });
    }
  },

  /** 거상: the walking furnace. A towering plated body on four arched legs, a heavy jawed head, back launchers. */
  colossus(k) {
    k.body(ball(1.0, 1), { at: [-0.1, 1.72, 0], scale: [1.6, 0.8, 1.1] });
    for (let i = 0; i < 4; i++) {
      const x = 0.7 - i * 0.5;
      k.body(dome(0.95 - i * 0.05, 8, 3), { at: [x, 2.0 - i * 0.04, 0], scale: [0.6, 0.75, 1.25], m: i % 2 ? 'plate' : 'armor' });
      k.mirror((s) => k.body(cone(0.09, 0.5), { at: [x - 0.05, 2.62 - i * 0.04, 0.4 * s], rot: [0.3 * s, 0, 0.4], m: 'armor' }));
      k.glow(box(0.05, 0.05, 1.5 - i * 0.12), { at: [x - 0.3, 2.1 - i * 0.04, 0], c: 'seam' });
    }
    // back launchers (barrage): two banks of glowing tubes
    k.mirror((s) => {
      for (let i = 0; i < 3; i++) {
        k.body(cyl(0.11, 0.12, 0.45, 6), { at: [-0.55 - i * 0.22, 2.68, 0.34 * s], rot: [0, 0, 0.3], m: 'joint' });
        k.glow(ball(0.08), { at: [-0.62 - i * 0.22, 2.9, 0.34 * s], c: 'hot' });
      }
      k.glow(box(1.8, 0.04, 0.05), { at: [-0.1, 1.45, 0.96 * s], c: 'seam' });
    });
    // neck and head: rears on slam and beam
    const head = { pivot: [0.95, 1.6, 0], k: 0.35 };
    k.body(ball(0.38, 1), { at: [1.15, 1.55, 0], scale: [1.2, 0.85, 0.9], m: 'hull', head });
    k.body(dome(0.48, 7, 3), { at: [1.5, 1.52, 0], scale: [1.35, 0.8, 1.0], rot: [0, 0, -0.15], m: 'armor', head });
    k.body(box(0.5, 0.2, 0.75), { at: [1.62, 1.2, 0], m: 'armor', head: { pivot: [1.35, 1.25, 0], k: -0.45 } }); // lower jaw opens
    k.mirror((s) => k.body(cone(0.09, 0.8), { at: [2.08, 1.15, 0.28 * s], rot: [0.2 * s, 0, -PI / 2 - 0.45], m: 'plate',
      jaw: { pivot: [1.75, 1.2, 0.28 * s], k: s * 0.5 } }));
    k.glow(ball(0.12, 1), { at: [2.0, 1.36, 0], c: 'hot', head }); // beam emitter
    for (let i = 0; i < 6; i++) {
      const z = ((i % 3) - 1) * 0.16, y = 1.56 + Math.floor(i / 3) * 0.13;
      k.glow(ball(0.05), { at: [2.0 - Math.abs(z) * 0.6, y, z * 1.3], c: 'hot', head });
    }
    k.glow(ball(0.32, 1), { at: [0.85, 1.25, 0], c: 'core', pulse: { pivot: [0.85, 1.25, 0], k: 0.1 } }); // chest furnace
    for (let i = 0; i < 4; i++) k.body(box(0.08, 0.08, 0.75), { at: [1.08, 1.0 + i * 0.13, 0], m: 'joint' });
    k.mirror((s) => {
      for (const [x, ph] of [[0.75, s > 0 ? 0 : PI], [-0.75, s > 0 ? PI : 0]]) {
        const sx = Math.sign(x);
        const hip = [x, 1.5, 0.6 * s], knee = [x + 0.3 * sx, 2.45, 1.45 * s], foot = [x + 0.55 * sx, 0, 2.0 * s];
        const L = k.leg(hip, knee, foot, 0.3, ph, { mid: [x + 0.5 * sx, 1.2, 1.9 * s], armor: true, spike: true, kneeGlow: 'seam' });
        k.body(cone(0.2, 0.5, 6), { at: [foot[0], 0.22, foot[2]], rot: [PI, 0, 0], m: 'armor', leg: L });
      }
    });
  },

  massif, // 산괴: in a file of its own
};

const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const tint = (hex, toward, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(toward), k).getHexString();

/** Body and glow colours derived from a type's config colours: wet, dark chitin over a soft waxy body. */
function enemyPalette(type) {
  const { color: glow, body } = ENEMIES[type];
  const hull = tint(shade(body, VISUALS.material.bodyLift), '#4a3a30', 0.3);
  return {
    hull, plate: tint(shade(hull, 1.25), '#5c4634', 0.35), armor: tint(shade(hull, 1.5), '#6a5644', 0.35),
    joint: tint(shade(hull, 0.62), '#2a201c', 0.3), membrane: tint(hull, '#6a4a30', 0.45),
    glow, eye: tint(glow, '#ffe6b0', 0.2), hot: tint(glow, '#fff0c8', 0.35), seam: tint(shade(glow, 0.75), '#ff3a12', 0.55), core: shade(glow, 0.6),
    gain: VISUALS.material.enemyGlow, // dim seams lean red, like embers
    ...VISUALS.enemies[type].palette,
  };
}

/** {body, glow, height} for a swarm type (geometry in model units); tess is the quality's tessellation level. */
export function* buildEnemyModel(type, tess = 0) {
  return yield* collect(enemyPalette(type), tess, BUILDERS[type]).build({ weak: ENEMIES[type].weak });
}
