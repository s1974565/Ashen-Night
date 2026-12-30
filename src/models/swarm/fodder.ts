import type { Kit } from '../kit.ts';
// The small ones of the swarm, which come in crowds: each has a body plan of its own, so that it reads by its outline alone.
// Radius ≈ 1, front = +X. The parts that take more damage (ENEMIES[type].weak) stay where a round can find them.
import { ball, box, cone, ring } from '../kit.ts';
import { bands, blade, bulge, hide, horn, plate } from '../shapes.ts';

const PI = Math.PI;

/** The plain one: a flat plated tick with a small head and jaws, wide on six skittering legs. */
function tick(kit: Kit) {
  kit.body(hide([[-1, 0.62], [-0.8, 0.66, 0.36, 0.2, 0.22], [-0.35, 0.7, 0.5, 0.3, 0.3], [0.1, 0.68, 0.34, 0.24, 0.26], [0.36, 0.64, 0.2, 0.16, 0.16]]));
  bands(kit, [[-1.02, 0.68, 0.32, 0.28], [-0.45, 0.74, 0.62, 0.48], [0.2, 0.7, 0.4, 0.34]], 3, { seg: 6 });
  kit.mirror((side) => kit.body(cone(0.07, 0.36), { at: [-0.36, 1.17, 0.16 * side], rot: [0.35 * side, 0, 0.5], m: 'armor' }));
  kit.glow(box(0.05, 0.05, 0.6), { at: [0.03, 1.09, 0], c: 'seam' });
  kit.glow(ball(0.1), { at: [-0.98, 0.66, 0], c: 'hot' });
  kit.body(hide([[0.22, 0.7, 0.22, 0.2], [0.52, 0.7, 0.21, 0.16, 0.18], [0.74, 0.61, 0.12, 0.08, 0.12]], 6), { m: 'plate' });
  kit.eyes([[0.64, 0.76, 0.11]], 0.075);
  kit.mirror((side) => {
    horn(kit, [[0.64, 0.58, 0.12 * side], [0.88, 0.5, 0.2 * side], [1.02, 0.46, 0.06 * side]], 0.06,
      { seg: 3, m: 'joint', jaw: { pivot: [0.6, 0.54, 0.11 * side], k: side * 0.8 } });
  });
  kit.legPairs([[0.2, 0.68], [0.02, 0.05], [-0.15, -0.65]], { hipY: 0.58, hipZ: 0.28, kneeY: 0.9, kneeZ: 0.64, footZ: 0.92, w: 0.09 });
}

/** A hog of a thing: four legs under a hunched back with a comb of fins, its head low, tusks first. */
function comb(kit: Kit) {
  kit.body(hide([[-0.92, 0.42], [-0.6, 0.62, 0.24, 0.34, 0.24], [-0.05, 0.74, 0.36, 0.4, 0.3], [0.4, 0.78, 0.27, 0.26, 0.24],
    [0.86, 0.72, 0.13, 0.1, 0.14]]), { m: 'plate' });
  [[-0.66, 0.84, 0.36], [-0.32, 1.04, 0.44], [0.06, 1.06, 0.4]].forEach(([x, y, height], index) => {
    kit.body(blade([[0.2, -0.08], [-0.12, height], [-0.3, height * 0.72], [-0.2, -0.12]], 0.12), { at: [x, y - 0.06, 0], m: index % 2 ? 'plate' : 'armor' });
    kit.mirror((side) => kit.glow(box(0.2, 0.05, 0.04), { at: [x + 0.04, y - 0.16, 0.24 * side], rot: [0.6 * side, 0, 0.3], c: 'seam' }));
  });
  kit.body(hide([[0.36, 0.86, 0.2, 0.2, 0.05], [0.62, 0.84, 0.21, 0.13, 0.03], [1.12, 0.7, 0.05, 0.03]], 5), { m: 'armor' });
  kit.mirror((side) => {
    kit.glow(ball(0.085), { at: [0.76, 0.76, 0.14 * side], scale: [1.5, 0.8, 0.8], c: 'eye' });
    horn(kit, [[0.86, 0.66, 0.12 * side], [1.1, 0.56, 0.2 * side], [1.24, 0.72, 0.16 * side]], 0.075,
      { m: 'joint', seg: 4, jaw: { pivot: [0.86, 0.7, 0.1 * side], k: side * 0.5 } });
    const fore = kit.leg([0.26, 0.7, 0.24 * side], [0.12, 0.4, 0.38 * side], [0.36, 0, 0.36 * side], 0.13, side > 0 ? 0 : PI);
    bulge(kit, [0.3, 0.86, 0.24 * side], [0.12, 0.38, 0.38 * side], 0.17, { leg: { ...fore, w: 0.15 } });
    const hind = kit.leg([-0.52, 0.62, 0.2 * side], [-0.34, 0.42, 0.36 * side], [-0.68, 0, 0.36 * side], 0.12, side > 0 ? PI : 0);
    bulge(kit, [-0.6, 0.74, 0.2 * side], [-0.32, 0.4, 0.36 * side], 0.16, { leg: { ...hind, w: 0.15 } });
  });
}

/** Long and jointed: it runs on many short legs with its lamp up front and a hooked tail over its back. */
function creeper(kit: Kit) {
  kit.body(hide([[-0.8, 0.44, 0.16, 0.14], [-0.3, 0.46, 0.34, 0.22, 0.18], [0.2, 0.52, 0.36, 0.24, 0.2], [0.55, 0.74, 0.22, 0.18, 0.2],
    [0.94, 0.84, 0.1, 0.08]]));
  bands(kit, [[-0.78, 0.46, 0.24, 0.22], [-0.2, 0.48, 0.46, 0.32], [0.55, 0.62, 0.34, 0.28]], 3, { seg: 5, m: ['armor', 'plate'] });
  horn(kit, [[-0.72, 0.5, 0], [-1.12, 0.76, 0], [-1.06, 1.14, 0], [-0.74, 1.33, 0]], 0.13, { tip: 0.1, seg: 4, m: 'plate', sway: { k: 0.6 } });
  kit.glow(ball(0.08), { at: [-1.16, 0.98, 0], c: 'hot', sway: { k: 0.27 } });
  kit.glow(ball(0.13), { at: [0.86, 0.9, 0], scale: [0.9, 0.8, 1.3], c: 'eye' });
  kit.mirror((side) => {
    horn(kit, [[0.9, 0.78, 0.1 * side], [1.22, 0.7, 0.14 * side]], 0.05, { m: 'joint', jaw: { pivot: [0.88, 0.8, 0.1 * side], k: side * 0.8 } });
    [0.3, -0.12, -0.52].forEach((x, index) => kit.leg([x, 0.46, 0.26 * side], [x + 0.05, 0.54, 0.62 * side],
      [x - 0.02, 0, 0.82 * side], 0.075, index * 2.1 + (side > 0 ? 0 : PI)));
  });
}

export const MITES = [tick, comb, creeper];

/** 도약충: a two-legged springer. It stands on folded hind legs taller than itself, arms like sickles held in, a long tail behind for balance. */
export function leaper(kit: Kit) {
  kit.body(hide([[-0.62, 0.86], [-0.38, 0.9, 0.17, 0.17, 0.15], [0.02, 1.0, 0.2, 0.18, 0.24], [0.36, 1.14, 0.2, 0.17, 0.2], [0.6, 1.3, 0.1, 0.1]]));
  bands(kit, [[-0.45, 0.92, 0.18, 0.18], [0.0, 1.02, 0.24, 0.22], [0.5, 1.22, 0.2, 0.18]], 4, { seg: 5 });
  kit.mirror((side) => kit.glow(box(0.6, 0.04, 0.04), { at: [0.05, 1.0, 0.225 * side], rot: [0, 0, 0.32], c: 'seam' }));
  horn(kit, [[-0.5, 0.88, 0], [-0.9, 0.76, 0], [-1.24, 0.86, 0], [-1.46, 1.1, 0]], 0.12, { tip: 0.12, m: 'plate', sway: { k: 0.8 } });
  const head = { pivot: [0.56, 1.26, 0], k: 0.3 };
  kit.on({ head }, () => {
    kit.body(hide([[0.46, 1.32, 0.11, 0.1], [0.68, 1.34, 0.16, 0.12], [0.92, 1.24, 0.1, 0.08], [1.22, 1.06]], 6), { m: 'plate' });
    kit.mirror((side) => {
      kit.body(blade([[0.06, -0.05], [-0.62, 0.13], [-0.66, 0.05], [-0.05, -0.12]], 0.1),
        { at: [0.62, 1.38, 0.1 * side], rot: [0.35 * side, 0.24 * side, -0.12], m: 'armor' });
      kit.glow(ball(0.075), { at: [0.8, 1.33, 0.125 * side], scale: [1.5, 0.8, 0.7], c: 'eye' });
    });
  });
  kit.mirror((side) => {
    const arm = { pivot: [0.4, 1.08, 0.2 * side], k: 1.15 }; // the sickles swing up as it winds up and leaps
    kit.on({ head: arm }, () => {
      kit.strut('body', [0.4, 1.08, 0.2 * side], [0.72, 0.74, 0.34 * side], 0.065, { m: 'plate' });
      kit.body(blade([[-0.05, 0], [0.12, 0.3], [0.5, 0.42], [0.22, 0.16], [0.06, -0.05]], 0.1), { at: [0.72, 0.74, 0.34 * side], m: 'armor' });
      kit.glow(box(0.34, 0.03, 0.03), { at: [0.94, 0.97, 0.34 * side], rot: [0, 0, 0.62], c: 'seam' });
    });
    const hip = [-0.12, 0.88, 0.24 * side], knee = [-0.86, 1.36, 0.44 * side];
    const legData = kit.leg(hip, knee, [0.02, 0, 0.52 * side], 0.13, 0, { mid: [-0.62, 0.26, 0.5 * side], kneeGlow: 'hot', shin: 'plate' });
    bulge(kit, [0.04, 0.8, 0.24 * side], [-0.84, 1.36, 0.42 * side], 0.22, { flat: 0.7, leg: { ...legData, w: 0.16 } }); // the spring it leaps with
  });
}

/** 자폭충: a bomb that walks. A great caged bulb of fire, bare from every side, on two stub legs that waddle under it. */
export function bomber(kit: Kit) {
  const mid = [-0.14, 0.84, 0], sac = { pivot: mid, k: 0.2 };
  kit.on({ pulse: sac }, () => {
    kit.glow(ball(0.54, 1), { at: mid, c: 'core' });
    kit.body(ring(0.54, 0.055, 12), { at: mid, rot: [PI / 2, 0, 0], m: 'armor' });
    for (let index = 0; index < 3; index++) kit.body(ring(0.55, 0.035, 10, PI), { at: mid, rot: [0, (index / 3) * PI, 0], m: 'joint' });
    horn(kit, [[-0.14, 1.36, 0], [-0.36, 1.4, 0], [-0.56, 1.3, 0]], 0.07, { tip: 0.5, seg: 4, m: 'joint' }); // the fuse
    kit.glow(ball(0.09), { at: [-0.6, 1.27, 0], c: 'hot' });
  });
  kit.body(hide([[-0.62, 0.46, 0.2, 0.16], [-0.2, 0.44, 0.48, 0.3, 0.24], [0.26, 0.44, 0.45, 0.3, 0.24], [0.62, 0.44, 0.3, 0.22, 0.2],
    [0.86, 0.38, 0.17, 0.12]]));
  kit.body(plate([[-0.12, -0.05], [0.4, 0.02], [0.46, 0.12], [0.3, 0.06], [-0.1, 0.06]], 0.36), { at: [0.52, 0.25, 0], m: 'armor' }); // underbite
  kit.eyes([[0.8, 0.48, 0.13]], 0.065);
  kit.mirror((side) => {
    kit.glow(box(0.05, 0.05, 0.22), { at: [0.56, 0.64, 0.13 * side], rot: [0, 0.7 * side, -0.25], c: 'core' }); // a chevron over its brow
    const legData = kit.leg([-0.05, 0.46, 0.34 * side], [0.2, 0.36, 0.58 * side], [0.04, 0.04, 0.56 * side], 0.17, side > 0 ? 0 : PI);
    kit.body(plate([[-0.22, 0], [0.36, 0], [0.22, 0.12], [-0.12, 0.16]], 0.3), { at: [0.06, 0, 0.57 * side], m: 'armor', leg: legData });
  });
}

/** 날벌레: a lance with wings. Two swept pairs of torn sails on bony edges, a long beak that it dives on, talons folded under. */
export function flyer(kit: Kit) {
  kit.body(hide([[-1.15, -0.1], [-0.72, -0.06, 0.1, 0.09], [-0.36, -0.02, 0.15, 0.13], [-0.1, 0.03, 0.09, 0.09], [0.2, 0.06, 0.2, 0.17, 0.16],
    [0.52, 0.03, 0.13, 0.12], [0.7, 0, 0.09, 0.08]], 6), { m: 'plate' });
  horn(kit, [[0.62, 0, 0], [0.96, -0.02, 0], [1.42, -0.12, 0]], 0.09, { seg: 4 });
  kit.glow(ball(0.1), { at: [0.6, -0.05, 0], scale: [1.4, 0.7, 1], c: 'hot' });
  kit.eyes([[0.56, 0.08, 0.11]], 0.07);
  for (let index = 0; index < 3; index++) {
    kit.glow(ring(0.135 - index * 0.02, 0.022, 7), { at: [-0.34 - index * 0.2, -0.03 - index * 0.015, 0], rot: [0, PI / 2, 0], c: 'seam' });
  }
  kit.mirror((side) => {
    // forked tail
    kit.body(blade([[-0.8, 0], [-1.5, 0.26], [-1.66, 0.22], [-1.2, 0.04], [-0.95, -0.04]], 0.03),
      { at: [0, -0.06, 0], rot: [(PI / 2) * side, 0, 0], m: 'membrane' });
    const flat = [(PI / 2 - 0.12) * side, 0, 0];
    for (const [sail, edge, phase, y] of [
      [[[0.34, 0.08], [0.3, 0.6], [0.02, 1.12], [-0.42, 1.42], [-0.3, 1.0], [-0.42, 0.82], [-0.22, 0.6], [-0.3, 0.34], [-0.08, 0.08]],
        [[0.32, 0.1], [0.3, 0.62], [-0.04, 1.14], [-0.46, 1.44]], 0, 0.16],
      [[[-0.1, 0.08], [-0.3, 0.62], [-0.86, 0.98], [-0.72, 0.62], [-0.8, 0.44], [-0.5, 0.08]], [[-0.1, 0.1], [-0.32, 0.64], [-0.88, 0.99]], 0.9, 0.1],
    ] satisfies [number[][], number[][], number, number][]) {
      const wing = { phase, root: 0.1, span: 1.2 }, up = (z: number) => y + z * 0.12;
      kit.on({ wing }, () => {
        kit.body(blade(sail, 0.03), { at: [0, y, 0], rot: flat, m: 'membrane' });
        horn(kit, edge.map(([x, z]) => [x, up(z), z * side]), 0.04, { tip: 0.3, seg: 3, m: 'joint' });
        kit.glow(box(0.02, 0.03, edge[1][1]), { at: [(edge[0][0] + edge[1][0]) / 2 - 0.1, up(edge[1][1] / 2) + 0.01, (0.08 + edge[1][1] / 2) * side],
          c: 'seam' });
      });
    }
    const talon = { pivot: [0.12, -0.08, 0.1 * side], k: 0.9 };
    horn(kit, [[0.12, -0.08, 0.1 * side], [-0.18, -0.34, 0.2 * side], [0.04, -0.62, 0.18 * side]], 0.05, { tip: 0.3, seg: 3, m: 'joint', head: talon });
  });
}
