// The small ones of the swarm, which come in crowds: each has a body plan of its own, so that it reads by its outline alone.
// Radius ≈ 1, front = +X. The parts that take more damage (ENEMIES[type].weak) stay where a round can find them.
import { ball, box, cone, ring } from '../kit.js';
import { bands, blade, bulge, hide, horn, plate } from '../shapes.js';

const PI = Math.PI;

/** The plain one: a flat plated tick with a small head and jaws, wide on six skittering legs. */
function tick(k) {
  k.body(hide([[-1, 0.62], [-0.8, 0.66, 0.36, 0.2, 0.22], [-0.35, 0.7, 0.5, 0.3, 0.3], [0.1, 0.68, 0.34, 0.24, 0.26], [0.36, 0.64, 0.2, 0.16, 0.16]]));
  bands(k, [[-1.02, 0.68, 0.32, 0.28], [-0.45, 0.74, 0.62, 0.48], [0.2, 0.7, 0.4, 0.34]], 3, { seg: 6 });
  k.mirror((s) => k.body(cone(0.07, 0.36), { at: [-0.36, 1.17, 0.16 * s], rot: [0.35 * s, 0, 0.5], m: 'armor' }));
  k.glow(box(0.05, 0.05, 0.6), { at: [0.03, 1.09, 0], c: 'seam' });
  k.glow(ball(0.1), { at: [-0.98, 0.66, 0], c: 'hot' });
  k.body(hide([[0.22, 0.7, 0.22, 0.2], [0.52, 0.7, 0.21, 0.16, 0.18], [0.74, 0.61, 0.12, 0.08, 0.12]], 6), { m: 'plate' });
  k.eyes([[0.64, 0.76, 0.11]], 0.075);
  k.mirror((s) => {
    horn(k, [[0.64, 0.58, 0.12 * s], [0.88, 0.5, 0.2 * s], [1.02, 0.46, 0.06 * s]], 0.06,
      { seg: 3, m: 'joint', jaw: { pivot: [0.6, 0.54, 0.11 * s], k: s * 0.8 } });
  });
  k.legPairs([[0.2, 0.68], [0.02, 0.05], [-0.15, -0.65]], { hipY: 0.58, hipZ: 0.28, kneeY: 0.9, kneeZ: 0.64, footZ: 0.92, w: 0.09 });
}

/** A hog of a thing: four legs under a hunched back with a comb of fins, its head low, tusks first. */
function comb(k) {
  k.body(hide([[-0.92, 0.42], [-0.6, 0.62, 0.24, 0.34, 0.24], [-0.05, 0.74, 0.36, 0.4, 0.3], [0.4, 0.78, 0.27, 0.26, 0.24],
    [0.86, 0.72, 0.13, 0.1, 0.14]]), { m: 'plate' });
  [[-0.66, 0.84, 0.36], [-0.32, 1.04, 0.44], [0.06, 1.06, 0.4]].forEach(([x, y, h], i) => {
    k.body(blade([[0.2, -0.08], [-0.12, h], [-0.3, h * 0.72], [-0.2, -0.12]], 0.12), { at: [x, y - 0.06, 0], m: i % 2 ? 'plate' : 'armor' });
    k.mirror((s) => k.glow(box(0.2, 0.05, 0.04), { at: [x + 0.04, y - 0.16, 0.24 * s], rot: [0.6 * s, 0, 0.3], c: 'seam' }));
  });
  k.body(hide([[0.36, 0.86, 0.2, 0.2, 0.05], [0.62, 0.84, 0.21, 0.13, 0.03], [1.12, 0.7, 0.05, 0.03]], 5), { m: 'armor' });
  k.mirror((s) => {
    k.glow(ball(0.085), { at: [0.76, 0.76, 0.14 * s], scale: [1.5, 0.8, 0.8], c: 'eye' });
    horn(k, [[0.86, 0.66, 0.12 * s], [1.1, 0.56, 0.2 * s], [1.24, 0.72, 0.16 * s]], 0.075,
      { m: 'joint', seg: 4, jaw: { pivot: [0.86, 0.7, 0.1 * s], k: s * 0.5 } });
    const fore = k.leg([0.26, 0.7, 0.24 * s], [0.12, 0.4, 0.38 * s], [0.36, 0, 0.36 * s], 0.13, s > 0 ? 0 : PI);
    bulge(k, [0.3, 0.86, 0.24 * s], [0.12, 0.38, 0.38 * s], 0.17, { leg: { ...fore, w: 0.15 } });
    const hind = k.leg([-0.52, 0.62, 0.2 * s], [-0.34, 0.42, 0.36 * s], [-0.68, 0, 0.36 * s], 0.12, s > 0 ? PI : 0);
    bulge(k, [-0.6, 0.74, 0.2 * s], [-0.32, 0.4, 0.36 * s], 0.16, { leg: { ...hind, w: 0.15 } });
  });
}

/** Long and jointed: it runs on many short legs with its lamp up front and a hooked tail over its back. */
function creeper(k) {
  k.body(hide([[-0.8, 0.44, 0.16, 0.14], [-0.3, 0.46, 0.34, 0.22, 0.18], [0.2, 0.52, 0.36, 0.24, 0.2], [0.55, 0.74, 0.22, 0.18, 0.2],
    [0.94, 0.84, 0.1, 0.08]]));
  bands(k, [[-0.78, 0.46, 0.24, 0.22], [-0.2, 0.48, 0.46, 0.32], [0.55, 0.62, 0.34, 0.28]], 3, { seg: 5, m: ['armor', 'plate'] });
  horn(k, [[-0.72, 0.5, 0], [-1.12, 0.76, 0], [-1.06, 1.14, 0], [-0.74, 1.33, 0]], 0.13, { tip: 0.1, seg: 4, m: 'plate', sway: { k: 0.6 } });
  k.glow(ball(0.08), { at: [-1.16, 0.98, 0], c: 'hot', sway: { k: 0.27 } });
  k.glow(ball(0.13), { at: [0.86, 0.9, 0], scale: [0.9, 0.8, 1.3], c: 'eye' });
  k.mirror((s) => {
    horn(k, [[0.9, 0.78, 0.1 * s], [1.22, 0.7, 0.14 * s]], 0.05, { m: 'joint', jaw: { pivot: [0.88, 0.8, 0.1 * s], k: s * 0.8 } });
    [0.3, -0.12, -0.52].forEach((x, i) => k.leg([x, 0.46, 0.26 * s], [x + 0.05, 0.54, 0.62 * s],
      [x - 0.02, 0, 0.82 * s], 0.075, i * 2.1 + (s > 0 ? 0 : PI)));
  });
}

export const MITES = [tick, comb, creeper];

/** 도약충: a two-legged springer. It stands on folded hind legs taller than itself, arms like sickles held in, a long tail behind for balance. */
export function leaper(k) {
  k.body(hide([[-0.62, 0.86], [-0.38, 0.9, 0.17, 0.17, 0.15], [0.02, 1.0, 0.2, 0.18, 0.24], [0.36, 1.14, 0.2, 0.17, 0.2], [0.6, 1.3, 0.1, 0.1]]));
  bands(k, [[-0.45, 0.92, 0.18, 0.18], [0.0, 1.02, 0.24, 0.22], [0.5, 1.22, 0.2, 0.18]], 4, { seg: 5 });
  k.mirror((s) => k.glow(box(0.6, 0.04, 0.04), { at: [0.05, 1.0, 0.225 * s], rot: [0, 0, 0.32], c: 'seam' }));
  horn(k, [[-0.5, 0.88, 0], [-0.9, 0.76, 0], [-1.24, 0.86, 0], [-1.46, 1.1, 0]], 0.12, { tip: 0.12, m: 'plate', sway: { k: 0.8 } });
  const head = { pivot: [0.56, 1.26, 0], k: 0.3 };
  k.on({ head }, () => {
    k.body(hide([[0.46, 1.32, 0.11, 0.1], [0.68, 1.34, 0.16, 0.12], [0.92, 1.24, 0.1, 0.08], [1.22, 1.06]], 6), { m: 'plate' });
    k.mirror((s) => {
      k.body(blade([[0.06, -0.05], [-0.62, 0.13], [-0.66, 0.05], [-0.05, -0.12]], 0.1),
        { at: [0.62, 1.38, 0.1 * s], rot: [0.35 * s, 0.24 * s, -0.12], m: 'armor' });
      k.glow(ball(0.075), { at: [0.8, 1.33, 0.125 * s], scale: [1.5, 0.8, 0.7], c: 'eye' });
    });
  });
  k.mirror((s) => {
    const arm = { pivot: [0.4, 1.08, 0.2 * s], k: 1.15 }; // the sickles swing up as it winds up and leaps
    k.on({ head: arm }, () => {
      k.strut('body', [0.4, 1.08, 0.2 * s], [0.72, 0.74, 0.34 * s], 0.065, { m: 'plate' });
      k.body(blade([[-0.05, 0], [0.12, 0.3], [0.5, 0.42], [0.22, 0.16], [0.06, -0.05]], 0.1), { at: [0.72, 0.74, 0.34 * s], m: 'armor' });
      k.glow(box(0.34, 0.03, 0.03), { at: [0.94, 0.97, 0.34 * s], rot: [0, 0, 0.62], c: 'seam' });
    });
    const hip = [-0.12, 0.88, 0.24 * s], knee = [-0.86, 1.36, 0.44 * s];
    const L = k.leg(hip, knee, [0.02, 0, 0.52 * s], 0.13, 0, { mid: [-0.62, 0.26, 0.5 * s], kneeGlow: 'hot', shin: 'plate' });
    bulge(k, [0.04, 0.8, 0.24 * s], [-0.84, 1.36, 0.42 * s], 0.22, { flat: 0.7, leg: { ...L, w: 0.16 } }); // the spring it leaps with
  });
}

/** 자폭충: a bomb that walks. A great caged bulb of fire, bare from every side, on two stub legs that waddle under it. */
export function bomber(k) {
  const mid = [-0.14, 0.84, 0], sac = { pivot: mid, k: 0.2 };
  k.on({ pulse: sac }, () => {
    k.glow(ball(0.54, 1), { at: mid, c: 'core' });
    k.body(ring(0.54, 0.055, 12), { at: mid, rot: [PI / 2, 0, 0], m: 'armor' });
    for (let i = 0; i < 3; i++) k.body(ring(0.55, 0.035, 10, PI), { at: mid, rot: [0, (i / 3) * PI, 0], m: 'joint' });
    horn(k, [[-0.14, 1.36, 0], [-0.36, 1.4, 0], [-0.56, 1.3, 0]], 0.07, { tip: 0.5, seg: 4, m: 'joint' }); // the fuse
    k.glow(ball(0.09), { at: [-0.6, 1.27, 0], c: 'hot' });
  });
  k.body(hide([[-0.62, 0.46, 0.2, 0.16], [-0.2, 0.44, 0.48, 0.3, 0.24], [0.26, 0.44, 0.45, 0.3, 0.24], [0.62, 0.44, 0.3, 0.22, 0.2],
    [0.86, 0.38, 0.17, 0.12]]));
  k.body(plate([[-0.12, -0.05], [0.4, 0.02], [0.46, 0.12], [0.3, 0.06], [-0.1, 0.06]], 0.36), { at: [0.52, 0.25, 0], m: 'armor' }); // underbite
  k.eyes([[0.8, 0.48, 0.13]], 0.065);
  k.mirror((s) => {
    k.glow(box(0.05, 0.05, 0.22), { at: [0.56, 0.64, 0.13 * s], rot: [0, 0.7 * s, -0.25], c: 'core' }); // a chevron over its brow
    const L = k.leg([-0.05, 0.46, 0.34 * s], [0.2, 0.36, 0.58 * s], [0.04, 0.04, 0.56 * s], 0.17, s > 0 ? 0 : PI);
    k.body(plate([[-0.22, 0], [0.36, 0], [0.22, 0.12], [-0.12, 0.16]], 0.3), { at: [0.06, 0, 0.57 * s], m: 'armor', leg: L });
  });
}

/** 날벌레: a lance with wings. Two swept pairs of torn sails on bony edges, a long beak that it dives on, talons folded under. */
export function flyer(k) {
  k.body(hide([[-1.15, -0.1], [-0.72, -0.06, 0.1, 0.09], [-0.36, -0.02, 0.15, 0.13], [-0.1, 0.03, 0.09, 0.09], [0.2, 0.06, 0.2, 0.17, 0.16],
    [0.52, 0.03, 0.13, 0.12], [0.7, 0, 0.09, 0.08]], 6), { m: 'plate' });
  horn(k, [[0.62, 0, 0], [0.96, -0.02, 0], [1.42, -0.12, 0]], 0.09, { seg: 4 });
  k.glow(ball(0.1), { at: [0.6, -0.05, 0], scale: [1.4, 0.7, 1], c: 'hot' });
  k.eyes([[0.56, 0.08, 0.11]], 0.07);
  for (let i = 0; i < 3; i++) {
    k.glow(ring(0.135 - i * 0.02, 0.022, 7), { at: [-0.34 - i * 0.2, -0.03 - i * 0.015, 0], rot: [0, PI / 2, 0], c: 'seam' });
  }
  k.mirror((s) => {
    // forked tail
    k.body(blade([[-0.8, 0], [-1.5, 0.26], [-1.66, 0.22], [-1.2, 0.04], [-0.95, -0.04]], 0.03),
      { at: [0, -0.06, 0], rot: [(PI / 2) * s, 0, 0], m: 'membrane' });
    const flat = [(PI / 2 - 0.12) * s, 0, 0];
    for (const [sail, edge, phase, y] of [
      [[[0.34, 0.08], [0.3, 0.6], [0.02, 1.12], [-0.42, 1.42], [-0.3, 1.0], [-0.42, 0.82], [-0.22, 0.6], [-0.3, 0.34], [-0.08, 0.08]],
        [[0.32, 0.1], [0.3, 0.62], [-0.04, 1.14], [-0.46, 1.44]], 0, 0.16],
      [[[-0.1, 0.08], [-0.3, 0.62], [-0.86, 0.98], [-0.72, 0.62], [-0.8, 0.44], [-0.5, 0.08]], [[-0.1, 0.1], [-0.32, 0.64], [-0.88, 0.99]], 0.9, 0.1],
    ]) {
      const wing = { phase, root: 0.1, span: 1.2 }, up = (z) => y + z * 0.12;
      k.on({ wing }, () => {
        k.body(blade(sail, 0.03), { at: [0, y, 0], rot: flat, m: 'membrane' });
        horn(k, edge.map(([x, z]) => [x, up(z), z * s]), 0.04, { tip: 0.3, seg: 3, m: 'joint' });
        k.glow(box(0.02, 0.03, edge[1][1]), { at: [(edge[0][0] + edge[1][0]) / 2 - 0.1, up(edge[1][1] / 2) + 0.01, (0.08 + edge[1][1] / 2) * s],
          c: 'seam' });
      });
    }
    const talon = { pivot: [0.12, -0.08, 0.1 * s], k: 0.9 };
    horn(k, [[0.12, -0.08, 0.1 * s], [-0.18, -0.34, 0.2 * s], [0.04, -0.62, 0.18 * s]], 0.05, { tip: 0.3, seg: 3, m: 'joint', head: talon });
  });
}
