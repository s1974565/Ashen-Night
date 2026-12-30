// What the swarm sets into the ground: guns, hives, and what it grows and casts around them. Radius ≈ 1, front = +X.
import { around, ball, box, cone, cyl, dome, ring } from '../kit.js';
import { blade, hide, horn, plate } from '../shapes.js';

const PI = Math.PI;
const round = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

/** 포대: a gun that dug itself in. Spades braced all around, a fat ribbed barrel gaping at the sky, its shells in a nest on the back. */
export function mortar(k) {
  k.body(cyl(0.6, 0.98, 0.34, 9), { at: [0, 0.17, 0], m: 'hull' });
  k.body(ring(0.7, 0.11, 11), { at: [0, 0.36, 0], rot: [PI / 2, 0, 0], m: 'armor' });
  const tube = { pivot: [-0.25, 0.55, 0], k: -0.14 };
  k.on({ head: tube }, () => {
    k.body(hide([[-0.55, 0.42, 0.3, 0.26], [-0.3, 0.52, 0.42, 0.36], [0.05, 0.62, 0.36, 0.3]], 8), { m: 'plate' }); // breech
    k.strut('body', [-0.3, 0.46, 0], [0.52, 1.14, 0], 0.36, { taper: 0.95, seg: 8, m: 'joint' });
    for (let i = 0; i < 2; i++) {
      k.body(ring(0.37, 0.065, 9), { at: [0.0 + i * 0.27, 0.71 + i * 0.22, 0], rot: [PI / 2, -0.88, 0], m: i % 2 ? 'plate' : 'armor' });
    }
    k.body(ring(0.37, 0.085, 9), { at: [0.55, 1.165, 0], rot: [PI / 2, -0.88, 0], m: 'armor' });
    k.glow(cyl(0.3, 0.3, 0.04, 9), { at: [0.52, 1.14, 0], rot: [0, 0, -0.88], c: 'core' });
    k.glow(ring(0.3, 0.035, 9), { at: [0.56, 1.175, 0], rot: [PI / 2, -0.88, 0], c: 'hot' });
  });
  k.mirror((s) => { // cheeks that carry the barrel
    k.body(plate([[-0.6, 0], [0.55, 0], [0.7, 0.34], [0.3, 0.72], [-0.2, 0.6], [-0.55, 0.3]], 0.12),
      { at: [0, 0.34, 0.52 * s], rot: [0.12 * s, 0, 0], m: 'armor' });
    k.glow(box(0.55, 0.04, 0.04), { at: [0.05, 0.6, 0.6 * s], rot: [0, 0, 0.3], c: 'seam' });
  });
  k.eyes([[0.68, 0.5, 0.3], [0.7, 0.4, 0.42]], 0.055);
  for (const [x, y, z, r] of [[-0.62, 0.95, 0, 0.22], [-0.7, 0.72, 0.3, 0.19], [-0.7, 0.72, -0.3, 0.19], [-0.4, 1.1, 0.24, 0.17],
    [-0.4, 1.1, -0.24, 0.17]]) {
    k.glow(ball(r), { at: [x, y, z], c: 'core', pulse: { pivot: [x, y, z], k: 0.15, phase: z * 9 } });
    k.body(cone(r * 0.62, r * 1.1, 6), { at: [x - 0.03, y + r * 0.95, z], m: 'armor' });
  }
  around(5, (a) => {
    k.leg(round(a, 0.55, 0.34), round(a, 1.0, 0.74), round(a, 1.34, 0.04), 0.16, 0, { thigh: 'armor', shin: 'plate' });
    k.body(ball(0.3), { at: round(a, 1.27, 0.12), rot: [0, -a, 0.55], scale: [0.22, 0.8, 0.66], m: 'joint' }); // spade
  }, PI / 5);
}

/**
 * 둥지: a hive that broke through the ground. Ribs bend in over a furnace they grew around, hide stretched between them,
 * burrows glowing at its foot.
 */
export function nest(k) {
  const RIBS = 7, step = (PI * 2) / RIBS, core = { pivot: [0, 0.72, 0], k: 0.16 };
  k.body(cyl(0.62, 1.12, 0.42, 14), { at: [0, 0.2, 0], m: 'hull' });
  k.body(cyl(0.44, 0.66, 0.24, 10), { at: [0, 0.5, 0], m: 'joint' });
  k.glow(ball(0.4, 1), { at: core.pivot, c: 'glow', pulse: core });
  k.glow(ring(0.6, 0.05, 14), { at: [0, 0.42, 0], rot: [PI / 2, 0, 0], c: 'eye' });
  around(RIBS, (a, i) => {
    const tall = 1.22 - (i % 3) * 0.14, m = a + step / 2;
    horn(k, [round(a, 1.12, -0.04), round(a, 1.02, 0.44), round(a, 0.76, tall * 0.76), round(a, 0.4, tall)], 0.17,
      { tip: 0.18, seg: 6, m: i % 2 ? 'plate' : 'armor' });
    k.body(cone(0.07, 0.34), { at: round(a, 1.1, 0.62), rot: [0, -a, -0.9], m: 'armor' });
    // hide between two ribs, torn at the top, and under it the way out for what hatches
    k.body(blade([[-0.42, 0], [0.42, 0], [0.34, 0.34], [0.1, 0.24], [-0.12, 0.42], [-0.32, 0.3]], 0.08),
      { at: round(m, 0.9, 0.34), rot: [0, -m + PI / 2, 0], m: 'membrane' });
    k.glow(dome(0.17, 6, 1), { at: round(m, 0.96, 0.08), rot: [0, -m, -PI / 2 + 0.35], scale: [1, 0.3, 1], c: 'core' });
    k.body(ring(0.21, 0.065, 4, PI), { at: round(m, 1.0, 0.04), rot: [0, -m + PI / 2, 0], m: 'plate' });
    k.body(ball(0.12 + (i % 3) * 0.04), { at: round(m + 0.16, 1.2, 0.02), rot: [i, i * 2, 0], scale: [1, 0.7, 1], m: 'hull' }); // spoil
  });
  around(3, (a, i) => {
    k.body(cyl(0.08, 0.13, 0.5, 6), { at: round(a, 0.52, 0.76), rot: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3], m: 'joint' });
    k.glow(ring(0.08, 0.03, 6), { at: round(a, 0.6 + 0.005 * i, 1.0), rot: [PI / 2, 0, 0], c: 'hot' });
  }, 0.4);
}

/** 가시탑: a turret that was grown, not built. Splayed roots, a crooked stalk of overlapping scales and thorns, a caged glowing bulb on top. */
export function thorn(k) {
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
}

/** 화로: a squat furnace of dark iron. Glowing mouths between the ribs all around its belly (its weak band), hottest at the bed; a chimney on top. */
export function furnace(k) {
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
}

/** 큰 화로: the same in a coat of thick plates that leaves its mouths open: buttresses over the ribs, a skirt at its foot, shoulders above, and over the chimney a burning heart in claws, which the light for the shield sets out from. */
export function greatfurnace(k) {
  furnace(k);
  const MOUTHS = 6, step = (PI * 2) / MOUTHS, on = (r, y, a) => [Math.cos(a) * r, y, Math.sin(a) * r];
  around(MOUTHS, (a, i) => {
    const m = a + step / 2;
    k.body(box(0.44, 1.5, 0.52), { at: on(1.34, 0.72, a), rot: [0, -a, 0.1], m: 'armor' }); // buttress, two storeys of it
    k.body(box(0.34, 1.6, 0.44), { at: on(1.2, 2.2, a), rot: [0, -a, 0.14], m: 'plate' });
    k.body(box(0.12, 1.2, 0.34), { at: on(1.57, 0.74, a), rot: [0, -a, 0.1], m: 'steel' });
    k.strut('body', on(1.42, 1.5, a), on(1.72, 1.86, a), 0.1, { m: 'steel', taper: 0.2, seg: 4 }); // spur
    k.body(box(0.2, 0.72, 1.02), { at: on(1.4, 0.3, m), rot: [0, -m, 0.3], m: 'plate' }); // skirt
    k.body(box(0.1, 0.16, 1.1), { at: on(1.36, 0.66, m), rot: [0, -m, 0.3], m: 'steel' });
    k.body(box(0.2, 0.74, 1.02), { at: on(1.02, 3.1, m), rot: [0, -m, 0.62], m: i % 2 ? 'armor' : 'plate' }); // shoulder
    for (const s of [-0.34, 0.34]) k.body(ball(0.06), { at: on(1.17, 3.05, m + s), m: 'steel' });
  });
  around(3, (a) => {
    k.strut('body', on(0.42, 3.9, a), on(0.56, 4.34, a), 0.09, { m: 'armor', taper: 0.8, seg: 5 });
    k.strut('body', on(0.56, 4.3, a), on(0.2, 4.72, a), 0.08, { m: 'steel', taper: 0.3, seg: 5 });
  }, 0.9);
  k.glow(ball(0.27, 1), { at: [0, 4.4, 0], c: 'hot' });
}

/** 불씨 지뢰: a clump of plates and thorns flat on the ground, an ember in its middle. Kept cheap: a base has dozens. */
export function mine(k) {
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
}
