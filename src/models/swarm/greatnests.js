// The higher grades of the canyon's nests (config/nests.js) and what belongs to them: grown, not built. Radius ≈ 1, front = +X. Their scutes are pieces of their own
// (units/scutes.js), one for every gap between two of the pillars.
import { around, ball, cone, dome, ring } from '../kit.js';
import { bulge, facing, hide, horn } from '../shapes.js';

const PI = Math.PI;
const round = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
/** A body drawn along X, stood on end. */
const UP = [0, 0, PI / 2];

/** Sacs of light under the skin, [angle, radius, height, size]. */
const sacs = (k, list, c = 'core') => list.forEach(([a, r, y, s], i) => k.glow(ball(s, 1), { at: round(a, r, y), c, pulse: { pivot: round(a, r, y), k: 0.12, phase: i * 1.7 } }));

/** 큰 둥지: a swollen body in a cage of eight ribs that lean together over it. The scutes close the gaps; where one is gone its soft side glows. */
export function greatnest(k) {
  const N = 8, step = (PI * 2) / N;
  k.body(hide([[-0.05, 0, 0.86, 0.86], [0.3, 0, 0.82, 0.82], [0.75, 0, 0.62, 0.62], [1.1, 0, 0.4, 0.4], [1.24, 0, 0.12, 0.12]], 12), { rot: UP, m: 'membrane' });
  around(N, (a, i) => {
    const m = a + step / 2, tall = 1.5 + (i % 3) * 0.13;
    horn(k, [round(a, 1.12, -0.06), round(a, 1.08, 0.42), round(a, 0.82, 0.98), round(a, 0.42, tall)], 0.14, { tip: 0.14, seg: 6, m: i % 2 ? 'plate' : 'armor' });
    horn(k, [round(a, 1.02, 0.5), round(a, 1.3, 0.72), round(a, 1.42, 1.02)], 0.06, { tip: 0.08, seg: 5, m: 'armor' });
    bulge(k, round(a - 0.1, 1.05, 0), round(a - 0.05, 1.42, -0.06), 0.13, { m: 'hull' }); // roots
    // the flesh between two ribs: folds, and light behind them
    sacs(k, [[m, 0.78, 0.34, 0.17], [m + 0.1, 0.66, 0.66, 0.13]], 'glow');
    for (const y of [0.18, 0.5, 0.82]) k.body(ring(0.86 - y * 0.32, 0.035, 5, step * 0.8), { at: [0, y, 0], rot: [PI / 2, 0, m - step * 0.4], m: 'joint' });
  }, 0);
  k.glow(ball(0.3, 1), { at: [0, 1.2, 0], c: 'hot', pulse: { pivot: [0, 1.2, 0], k: 0.2 } }); // the vent on top
  k.body(ring(0.32, 0.07, 9), { at: [0, 1.16, 0], rot: [PI / 2, 0, 0], m: 'plate' });
}

/** 어미 둥지: three swollen storeys in a ring of twelve pillars, arms like a crown over the pit it breathes through, sacs of brood hanging down its sides. */
export function mothernest(k) {
  const N = 12, step = (PI * 2) / N;
  k.body(hide([[-0.05, 0, 0.92, 0.92], [0.22, 0, 0.9, 0.9], [0.5, 0, 0.7, 0.7], [0.62, 0, 0.74, 0.74], [0.95, 0, 0.55, 0.55], [1.05, 0, 0.58, 0.58], [1.34, 0, 0.4, 0.4], [1.42, 0, 0.26, 0.26]], 16),
    { rot: UP, m: 'membrane' });
  around(N, (a, i) => {
    const m = a + step / 2;
    horn(k, [round(a, 1.1, -0.05), round(a, 1.06, 0.36), round(a, 0.86, 0.72), round(a, 0.74, 1.0)], 0.1, { tip: 0.45, seg: 6, m: i % 2 ? 'plate' : 'armor' });
    if (i % 2) horn(k, [round(a, 1.0, 0.44), round(a, 1.24, 0.6), round(a, 1.32, 0.9)], 0.05, { tip: 0.08, seg: 5, m: 'armor' });
    bulge(k, round(a + 0.06, 1.02, 0), round(a + 0.1, 1.34 + (i % 3) * 0.08, -0.05), 0.1, { m: 'hull' });
    sacs(k, [[m, 0.84, 0.24, 0.12], [m + 0.05, 0.72, 0.5, 0.09]], 'glow');
    k.body(ring(0.86, 0.028, 5, step * 0.8), { at: [0, 0.34, 0], rot: [PI / 2, 0, m - step * 0.4], m: 'joint' });
    // the scales of the upper storeys never come off
    k.body(dome(0.24, 7, 2), { at: round(m, 0.6, 0.84), rot: [0, -m, -1.15], scale: [1.15, 0.5, 0.95], m: i % 2 ? 'armor' : 'plate' });
    k.body(dome(0.18, 7, 2), { at: round(a, 0.47, 1.16), rot: [0, -a, -1.05], scale: [1.2, 0.5, 0.95], m: 'plate' });
  }, 0);
  around(6, (a, i) => { // the crown
    horn(k, [round(a, 0.4, 1.24), round(a, 0.62, 1.52), round(a, 0.52, 1.86), round(a, 0.2, 2.06 + (i % 2) * 0.1)], 0.085, { tip: 0.1, seg: 6, m: 'armor' });
    k.body(cone(0.04, 0.24), { at: round(a, 0.68, 1.6), rot: [0, -a, -1.1], m: 'plate' });
    // hanging brood
    const at = round(a + 0.4, 0.74, 0.98);
    k.strut('body', round(a + 0.4, 0.5, 1.12), at, 0.03, { m: 'joint' });
    k.glow(ball(0.1, 1), { at: [at[0], at[1] - 0.08, at[2]], scale: [1, 1.35, 1], c: 'eye', pulse: { pivot: at, k: 0.2, phase: i * 1.1 } });
  }, 0.2);
  k.glow(ball(0.27, 1), { at: [0, 1.42, 0], c: 'hot', pulse: { pivot: [0, 1.42, 0], k: 0.22 } });
  k.glow(ring(0.56, 0.02, 16), { at: [0, 1.02, 0], rot: [PI / 2, 0, 0], c: 'seam' });
  k.glow(ring(0.74, 0.02, 16), { at: [0, 0.6, 0], rot: [PI / 2, 0, 0], c: 'seam' });
}

/** 분비샘: a gland on splayed roots. The sac swells and sinks as it pumps; three claws hold it, a duct leaves it at the top. */
export function gland(k) {
  const pump = { pivot: [0, 1.9, 0], k: 0.16 };
  around(5, (a, i) => {
    horn(k, [round(a, 0.2, 1.3), round(a, 0.62, 0.95), round(a, 1.15 + (i % 2) * 0.2, -0.05)], 0.17, { tip: 0.4, seg: 6, m: i % 2 ? 'hull' : 'plate' });
  }, 0.3);
  k.body(hide([[0.2, 0, 0.3, 0.3], [0.8, 0, 0.36, 0.36], [1.35, 0, 0.5, 0.5], [1.6, 0, 0.2, 0.2]], 9), { rot: UP, m: 'membrane' });
  k.glow(ball(0.62, 1), { at: pump.pivot, scale: [1, 1.25, 1], c: 'glow', pulse: pump });
  around(3, (a) => {
    horn(k, [round(a, 0.4, 1.2), round(a, 0.86, 1.75), round(a, 0.7, 2.5), round(a, 0.22, 2.95)], 0.12, { tip: 0.2, seg: 5, m: 'armor' });
    k.body(ball(0.13), { at: round(a + 1, 0.52, 1.5), m: 'hull' });
  }, 0.8);
  horn(k, [[0, 2.5, 0], [0.12, 2.95, 0.05], [0.5, 3.3, 0]], 0.13, { tip: 0.5, seg: 6, m: 'joint' });
  k.glow(ball(0.1), { at: [0.5, 3.3, 0], c: 'hot' });
}

/**
 * A scute, as wide (Z) and as tall (Y) as 1, facing +X: three overlapping shells of chitin, a keel with spines down the middle, teeth along the lower rim. Its seams light up the
 * more it is battered (the pose's glow).
 */
export function scute(k) {
  const shell = (y, w, h, d, x, m) => k.body(dome(1, 9, 3), { at: [x, y, 0], rot: [0, 0, -PI / 2 + 0.1], scale: [h / 2, d, w / 2], m });
  shell(0.3, 1.02, 0.66, 0.17, 0, 'armor');
  shell(0.58, 0.86, 0.6, 0.18, 0.015, 'plate');
  shell(0.82, 0.62, 0.46, 0.16, 0.02, 'armor');
  horn(k, [[0.14, 0.08, 0], [0.21, 0.4, 0], [0.18, 0.72, 0], [0.08, 1.06, 0]], 0.045, { tip: 0.4, seg: 5, m: 'plate' });
  for (const [y, s] of [[0.24, 0.17], [0.46, 0.2], [0.68, 0.16]]) k.body(cone(0.035, s), { at: [0.2 + s * 0.4, y, 0], quat: facing(1, 0.35, 0), m: 'armor' });
  k.mirror((s) => {
    for (const [z, h] of [[0.2, 0.15], [0.36, 0.11]]) k.body(cone(0.04, h), { at: [0.08, 0.02, z * s], rot: [PI, 0, 0], m: 'plate' });
    horn(k, [[0.1, 0.2, 0.3 * s], [0.14, 0.5, 0.36 * s], [0.06, 0.82, 0.26 * s]], 0.022, { tip: 0.3, seg: 4, m: 'joint' });
    k.strut('glow', [0.15, 0.12, 0.13 * s], [0.17, 0.44, 0.22 * s], 0.012, { c: 'seam' });
    k.strut('glow', [0.17, 0.44, 0.22 * s], [0.12, 0.8, 0.1 * s], 0.01, { c: 'seam' });
  });
}
