import type { Kit } from '../kit.ts';
// The higher grades of nest and what belongs to them: grown, not built. Radius ≈ 1, front = +X. Their scutes are pieces of their own
// (units/scutes.ts), one for every gap between two of the pillars.
import { around, ball, cone, dome, lathe, ring } from '../kit.ts';
import { bulge, facing, hide, horn } from '../shapes.ts';

const PI = Math.PI;
const round = (angle: number, radius: number, y: number) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
/** A body drawn along X, stood on end. */
const UP = [0, 0, PI / 2];

function sac(kit: Kit, at: number[], radius: number) {
  kit.glow(ball(radius, 1), { at, c: 'glow', pulse: { pivot: at, k: 0.12 } });
}

/** 큰 둥지: a swollen body in a cage of eight ribs that lean together over it. The scutes close the gaps; where one is gone its soft side glows. */
export function greatnest(kit: Kit) {
  const count = 8, step = (PI * 2) / count;
  kit.body(hide([[-0.05, 0, 0.86, 0.86], [0.3, 0, 0.82, 0.82], [0.75, 0, 0.62, 0.62], [1.1, 0, 0.4, 0.4], [1.24, 0, 0.12, 0.12]], 12), { rot: UP, m: 'membrane' });
  around(count, (angle, index) => {
    const middle = angle + step / 2, tall = 1.5 + (index % 3) * 0.13;
    horn(kit, [round(angle, 1.12, -0.06), round(angle, 1.08, 0.42), round(angle, 0.82, 0.98), round(angle, 0.42, tall)], 0.14, { tip: 0.14, seg: 6, m: index % 2 ? 'plate' : 'armor' });
    horn(kit, [round(angle, 1.02, 0.5), round(angle, 1.3, 0.72), round(angle, 1.42, 1.02)], 0.06, { tip: 0.08, seg: 5, m: 'armor' });
    bulge(kit, round(angle - 0.1, 1.05, 0), round(angle - 0.05, 1.42, -0.06), 0.13, { m: 'hull' }); // roots
    // the flesh between two ribs: folds, and light behind them
    sac(kit, round(middle, 0.78, 0.34), 0.17);
    for (const y of [0.18, 0.5, 0.82]) kit.body(ring(0.86 - y * 0.32, 0.035, 5, step * 0.8), { at: [0, y, 0], rot: [PI / 2, 0, middle - step * 0.4], m: 'joint' });
  }, 0);
  kit.glow(ball(0.3, 1), { at: [0, 1.2, 0], c: 'hot', pulse: { pivot: [0, 1.2, 0], k: 0.2 } }); // the vent on top
  kit.body(ring(0.32, 0.07, 9), { at: [0, 1.16, 0], rot: [PI / 2, 0, 0], m: 'plate' });
}

/** 어미 둥지: three swollen storeys in a ring of twelve pillars, arms like a crown over the pit it breathes through, sacs of brood hanging down its sides. */
export function mothernest(kit: Kit) {
  const count = 12, step = (PI * 2) / count;
  kit.body(hide([
    [-0.05, 0, 0.92, 0.92], [0.22, 0, 0.9, 0.9], [0.5, 0, 0.7, 0.7], [0.62, 0, 0.74, 0.74],
    [0.95, 0, 0.55, 0.55], [1.05, 0, 0.58, 0.58], [1.34, 0, 0.4, 0.4], [1.42, 0, 0.26, 0.26]
  ], 16),
    { rot: UP, m: 'membrane' });
  around(count, (angle, index) => {
    const middle = angle + step / 2;
    horn(kit, [round(angle, 1.1, -0.05), round(angle, 1.06, 0.36), round(angle, 0.86, 0.72), round(angle, 0.74, 1.0)], 0.1, { tip: 0.45, seg: 6, m: index % 2 ? 'plate' : 'armor' });
    if (index % 2) horn(kit, [round(angle, 1.0, 0.44), round(angle, 1.24, 0.6), round(angle, 1.32, 0.9)], 0.05, { tip: 0.08, seg: 5, m: 'armor' });
    bulge(kit, round(angle + 0.06, 1.02, 0), round(angle + 0.1, 1.34 + (index % 3) * 0.08, -0.05), 0.1, { m: 'hull' });
    sac(kit, round(middle, 0.84, 0.24), 0.12);
    kit.body(ring(0.86, 0.028, 5, step * 0.8), { at: [0, 0.34, 0], rot: [PI / 2, 0, middle - step * 0.4], m: 'joint' });
    // the scales of the upper storeys never come off
    kit.body(dome(0.24, 7, 2), { at: round(middle, 0.6, 0.84), rot: [0, -middle, -1.15], scale: [1.15, 0.5, 0.95], m: index % 2 ? 'armor' : 'plate' });
    kit.body(dome(0.18, 7, 2), { at: round(angle, 0.47, 1.16), rot: [0, -angle, -1.05], scale: [1.2, 0.5, 0.95], m: 'plate' });
  }, 0);
  around(6, (angle, index) => { // the crown
    horn(kit, [round(angle, 0.4, 1.24), round(angle, 0.62, 1.52), round(angle, 0.52, 1.86), round(angle, 0.2, 2.06 + (index % 2) * 0.1)], 0.085, { tip: 0.1, seg: 6, m: 'armor' });
    kit.body(cone(0.04, 0.24), { at: round(angle, 0.68, 1.6), rot: [0, -angle, -1.1], m: 'plate' });
    // hanging brood
    const at = round(angle + 0.4, 0.74, 0.98);
    kit.strut('body', round(angle + 0.4, 0.5, 1.12), at, 0.03, { m: 'joint' });
    kit.glow(ball(0.1, 1), { at: [at[0], at[1] - 0.08, at[2]], scale: [1, 1.35, 1], c: 'eye', pulse: { pivot: at, k: 0.2, phase: index * 1.1 } });
  }, 0.2);
  kit.glow(ball(0.27, 1), { at: [0, 1.42, 0], c: 'hot', pulse: { pivot: [0, 1.42, 0], k: 0.22 } });
  kit.glow(ring(0.56, 0.02, 16), { at: [0, 1.02, 0], rot: [PI / 2, 0, 0], c: 'seam' });
  kit.glow(ring(0.74, 0.02, 16), { at: [0, 0.6, 0], rot: [PI / 2, 0, 0], c: 'seam' });
}

/** A brood fortress. Every other rib grows out into a tusk above the scutes. Between the tusks the shell opens into breathing chimneys. */
export function fortnest(kit: Kit) {
  const count = 16, step = 2 * PI / count;
  kit.body(lathe([
    [0.94, -0.06], [0.92, 0.32], [0.78, 0.71], [0.82, 0.85], [0.69, 1.23], [0.61, 1.46],
  ], count), { m: 'membrane' });
  around(count, (angle, index) => {
    const middle = angle + step / 2;
    horn(kit, [
      round(angle, 1.22, -0.06), round(angle, 1.01, 0.26), round(angle, 0.88, 0.82), round(angle, 0.72, 1.36),
    ], 0.12, { tip: 0.54, seg: 5, m: index % 2 ? 'plate' : 'armor' });
    const sac = round(middle, 0.8, 0.62);
    kit.glow(ball(0.11), { at: sac, scale: [1, 2.2, 1], c: 'glow', pulse: { pivot: sac, k: 0.14, phase: index * 1.7 } });
  });

  // A double lip of chitin around the throat, with a hot seam under the overhang.
  kit.body(lathe([
    [0.67, 1.02], [0.79, 1.14], [0.73, 1.29], [0.65, 1.31], [0.76, 1.4], [0.72, 1.49],
    [0.39, 1.58], [0.32, 1.84], [0.24, 1.9], [0.21, 1.7],
  ], count), { m: 'plate' });
  kit.glow(ring(0.71, 0.025, count), { at: [0, 1.32, 0], rot: [PI / 2, 0, 0], c: 'seam' });
  const throat = [0, 1.74, 0];
  kit.glow(ball(0.24, 1), { at: throat, c: 'hot', pulse: { pivot: throat, k: 0.16 } });
  around(count / 2, (angle, index) => {
    horn(kit, [
      round(angle, 0.69, 1.21), round(angle, 0.84, 1.56), round(angle, 0.9, 1.86), round(angle, 1.13, index % 2 ? 2.04 : 2.32),
    ], 0.15, { tip: 0.06, seg: 6, m: 'armor' });
    const vent = round(angle + step, 0.56, 1.45);
    kit.body(lathe([[0.17, 0], [0.11, 0.23], [0.14, 0.33], [0.09, 0.36], [0.08, 0.26]], 8), { at: vent, m: 'hull' });
    const mouth = round(angle + step, 0.56, 1.74);
    kit.glow(ball(0.1), { at: mouth, c: 'eye', pulse: { pivot: mouth, k: 0.22, phase: index * 1.6 } });
  });
}

/** 분비샘: a gland on splayed roots. The sac swells and sinks as it pumps; three claws hold it, a duct leaves it at the top. */
export function gland(kit: Kit) {
  const pump = { pivot: [0, 1.9, 0], k: 0.16 };
  around(5, (angle, index) => {
    horn(kit, [round(angle, 0.2, 1.3), round(angle, 0.62, 0.95), round(angle, 1.15 + (index % 2) * 0.2, -0.05)], 0.17, { tip: 0.4, seg: 6, m: index % 2 ? 'hull' : 'plate' });
  }, 0.3);
  kit.body(hide([[0.2, 0, 0.3, 0.3], [0.8, 0, 0.36, 0.36], [1.35, 0, 0.5, 0.5], [1.6, 0, 0.2, 0.2]], 9), { rot: UP, m: 'membrane' });
  kit.glow(ball(0.62, 1), { at: pump.pivot, scale: [1, 1.25, 1], c: 'glow', pulse: pump });
  around(3, (angle) => {
    horn(kit, [round(angle, 0.4, 1.2), round(angle, 0.86, 1.75), round(angle, 0.7, 2.5), round(angle, 0.22, 2.95)], 0.12, { tip: 0.2, seg: 5, m: 'armor' });
    kit.body(ball(0.13), { at: round(angle + 1, 0.52, 1.5), m: 'hull' });
  }, 0.8);
  horn(kit, [[0, 2.5, 0], [0.12, 2.95, 0.05], [0.5, 3.3, 0]], 0.13, { tip: 0.5, seg: 6, m: 'joint' });
  kit.glow(ball(0.1), { at: [0.5, 3.3, 0], c: 'hot' });
}

/**
 * A scute, as wide (Z) and as tall (Y) as 1, facing +X: three overlapping shells of chitin, a keel with spines down the middle, teeth along the lower rim. Its seams light up the
 * more it is battered (the pose's glow).
 */
export function scute(kit: Kit) {
  const shell = (y: number, width: number, height: number, depth: number, x: number, material: string) => kit.body(
    dome(1, 9, 3),
    { at: [x, y, 0], rot: [0, 0, -PI / 2 + 0.1], scale: [height / 2, depth, width / 2], m: material }
  );
  shell(0.3, 1.02, 0.66, 0.17, 0, 'armor');
  shell(0.58, 0.86, 0.6, 0.18, 0.015, 'plate');
  shell(0.82, 0.62, 0.46, 0.16, 0.02, 'armor');
  horn(kit, [[0.14, 0.08, 0], [0.21, 0.4, 0], [0.18, 0.72, 0], [0.08, 1.06, 0]], 0.045, { tip: 0.4, seg: 5, m: 'plate' });
  for (const [y, side] of [[0.24, 0.17], [0.46, 0.2], [0.68, 0.16]]) kit.body(cone(0.035, side), { at: [0.2 + side * 0.4, y, 0], quat: facing(1, 0.35, 0), m: 'armor' });
  kit.mirror((side) => {
    for (const [z, height] of [[0.2, 0.15], [0.36, 0.11]]) kit.body(cone(0.04, height), { at: [0.08, 0.02, z * side], rot: [PI, 0, 0], m: 'plate' });
    horn(kit, [[0.1, 0.2, 0.3 * side], [0.14, 0.5, 0.36 * side], [0.06, 0.82, 0.26 * side]], 0.022, { tip: 0.3, seg: 4, m: 'joint' });
    kit.strut('glow', [0.15, 0.12, 0.13 * side], [0.17, 0.44, 0.22 * side], 0.012, { c: 'seam' });
    kit.strut('glow', [0.17, 0.44, 0.22 * side], [0.12, 0.8, 0.1 * side], 0.01, { c: 'seam' });
  });
}
