import type { Kit } from '../kit.ts';
// What the swarm sets into the ground: guns, hives, and what it grows and casts around them. Radius ≈ 1, front = +X.
import { around, ball, box, cone, cyl, dome, ring } from '../kit.ts';
import { blade, hide, horn, plate } from '../shapes.ts';

const PI = Math.PI;
const round = (angle: number, radius: number, y: number) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];

/** 포대: a gun that dug itself in. Spades braced all around, a fat ribbed barrel gaping at the sky, its shells in a nest on the back. */
export function mortar(kit: Kit) {
  kit.body(cyl(0.6, 0.98, 0.34, 9), { at: [0, 0.17, 0], m: 'hull' });
  kit.body(ring(0.7, 0.11, 11), { at: [0, 0.36, 0], rot: [PI / 2, 0, 0], m: 'armor' });
  const tube = { pivot: [-0.25, 0.55, 0], k: -0.14 };
  kit.on({ head: tube }, () => {
    kit.body(hide([[-0.55, 0.42, 0.3, 0.26], [-0.3, 0.52, 0.42, 0.36], [0.05, 0.62, 0.36, 0.3]], 8), { m: 'plate' }); // breech
    kit.strut('body', [-0.3, 0.46, 0], [0.52, 1.14, 0], 0.36, { taper: 0.95, seg: 8, m: 'joint' });
    for (let index = 0; index < 2; index++) {
      kit.body(ring(0.37, 0.065, 9), { at: [0.0 + index * 0.27, 0.71 + index * 0.22, 0], rot: [PI / 2, -0.88, 0], m: index % 2 ? 'plate' : 'armor' });
    }
    kit.body(ring(0.37, 0.085, 9), { at: [0.55, 1.165, 0], rot: [PI / 2, -0.88, 0], m: 'armor' });
    kit.glow(cyl(0.3, 0.3, 0.04, 9), { at: [0.52, 1.14, 0], rot: [0, 0, -0.88], c: 'core' });
    kit.glow(ring(0.3, 0.035, 9), { at: [0.56, 1.175, 0], rot: [PI / 2, -0.88, 0], c: 'hot' });
  });
  kit.mirror((side) => { // cheeks that carry the barrel
    kit.body(plate([[-0.6, 0], [0.55, 0], [0.7, 0.34], [0.3, 0.72], [-0.2, 0.6], [-0.55, 0.3]], 0.12),
      { at: [0, 0.34, 0.52 * side], rot: [0.12 * side, 0, 0], m: 'armor' });
    kit.glow(box(0.55, 0.04, 0.04), { at: [0.05, 0.6, 0.6 * side], rot: [0, 0, 0.3], c: 'seam' });
  });
  kit.eyes([[0.68, 0.5, 0.3], [0.7, 0.4, 0.42]], 0.055);
  for (const [x, y, z, radius] of [[-0.62, 0.95, 0, 0.22], [-0.7, 0.72, 0.3, 0.19], [-0.7, 0.72, -0.3, 0.19], [-0.4, 1.1, 0.24, 0.17],
    [-0.4, 1.1, -0.24, 0.17]]) {
    kit.glow(ball(radius), { at: [x, y, z], c: 'core', pulse: { pivot: [x, y, z], k: 0.15, phase: z * 9 } });
    kit.body(cone(radius * 0.62, radius * 1.1, 6), { at: [x - 0.03, y + radius * 0.95, z], m: 'armor' });
  }
  around(5, (angle) => {
    kit.leg(round(angle, 0.55, 0.34), round(angle, 1.0, 0.74), round(angle, 1.34, 0.04), 0.16, 0, { thigh: 'armor', shin: 'plate' });
    kit.body(ball(0.3), { at: round(angle, 1.27, 0.12), rot: [0, -angle, 0.55], scale: [0.22, 0.8, 0.66], m: 'joint' }); // spade
  }, PI / 5);
}

/**
 * 둥지: a hive that broke through the ground. Ribs bend in over a furnace they grew around, hide stretched between them,
 * burrows glowing at its foot.
 */
export function nest(kit: Kit) {
  const RIBS = 7, step = (PI * 2) / RIBS, core = { pivot: [0, 0.72, 0], k: 0.16 };
  kit.body(cyl(0.62, 1.12, 0.42, 14), { at: [0, 0.2, 0], m: 'hull' });
  kit.body(cyl(0.44, 0.66, 0.24, 10), { at: [0, 0.5, 0], m: 'joint' });
  kit.glow(ball(0.4, 1), { at: core.pivot, c: 'glow', pulse: core });
  kit.glow(ring(0.6, 0.05, 14), { at: [0, 0.42, 0], rot: [PI / 2, 0, 0], c: 'eye' });
  around(RIBS, (angle, index) => {
    const tall = 1.22 - (index % 3) * 0.14, middle = angle + step / 2;
    horn(kit, [round(angle, 1.12, -0.04), round(angle, 1.02, 0.44), round(angle, 0.76, tall * 0.76), round(angle, 0.4, tall)], 0.17,
      { tip: 0.18, seg: 6, m: index % 2 ? 'plate' : 'armor' });
    kit.body(cone(0.07, 0.34), { at: round(angle, 1.1, 0.62), rot: [0, -angle, -0.9], m: 'armor' });
    // hide between two ribs, torn at the top, and under it the way out for what hatches
    kit.body(blade([[-0.42, 0], [0.42, 0], [0.34, 0.34], [0.1, 0.24], [-0.12, 0.42], [-0.32, 0.3]], 0.08),
      { at: round(middle, 0.9, 0.34), rot: [0, -middle + PI / 2, 0], m: 'membrane' });
    kit.glow(dome(0.17, 6, 1), { at: round(middle, 0.96, 0.08), rot: [0, -middle, -PI / 2 + 0.35], scale: [1, 0.3, 1], c: 'core' });
    kit.body(ring(0.21, 0.065, 4, PI), { at: round(middle, 1.0, 0.04), rot: [0, -middle + PI / 2, 0], m: 'plate' });
    kit.body(ball(0.12 + (index % 3) * 0.04), { at: round(middle + 0.16, 1.2, 0.02), rot: [index, index * 2, 0], scale: [1, 0.7, 1], m: 'hull' }); // spoil
  });
  around(3, (angle, index) => {
    kit.body(cyl(0.08, 0.13, 0.5, 6), { at: round(angle, 0.52, 0.76), rot: [Math.sin(angle) * 0.3, 0, -Math.cos(angle) * 0.3], m: 'joint' });
    kit.glow(ring(0.08, 0.03, 6), { at: round(angle, 0.6 + 0.005 * index, 1.0), rot: [PI / 2, 0, 0], c: 'hot' });
  }, 0.4);
}

/** 가시탑: a turret that was grown, not built. Splayed roots, a crooked stalk of overlapping scales and thorns, a caged glowing bulb on top. */
export function thorn(kit: Kit) {
  const lean = 0.3; // how far ahead of its foot the bulb hangs
  const spine = (progress: number) => [lean * progress - 0.22 * Math.sin(progress * PI), 0.1 + 1.8 * progress]; // [ahead, up] along the stalk
  const beside = (progress: number, radius: number, angle: number, up = 0) => { const [x, y] = spine(progress); return [x + Math.cos(angle) * radius, y + up, Math.sin(angle) * radius]; };
  around(5, (angle, index) => {
    const reach = 1.05 + (index % 2) * 0.2, on = (radius: number, y: number) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
    kit.strut('body', on(0.12, 0.62), on(reach * 0.62, 0.3), 0.15, { m: 'joint', taper: 0.8 });
    kit.strut('body', on(reach * 0.6, 0.32), on(reach, -0.1), 0.13, { m: 'plate', taper: 0.25 });
    kit.body(cone(0.06, 0.36), { at: on(reach * 0.62, 0.45), rot: [0, -angle, -0.5], m: 'armor' });
  }, 0.3);
  for (let index = 0; index < 3; index++) kit.strut('body', beside(index / 3, 0, 0), beside((index + 1) / 3, 0, 0), 0.34 - index * 0.05, { taper: 0.85, seg: 6 });
  for (let tier = 0; tier < 4; tier++) {
    const progress = 0.12 + tier * 0.24, radius = 0.36 - tier * 0.05, turn = tier * 0.63;
    around(5, (angle, index) => kit.body(box(0.08, 0.6 - tier * 0.06, 0.46 - tier * 0.06),
      { at: beside(progress, radius, angle), rot: [0, -angle, -0.3], m: (index + tier) % 2 ? 'plate' : 'armor' }), turn);
    around(3, (angle) => kit.body(cone(0.07, 0.56 - tier * 0.07), { at: beside(progress, radius + 0.22, angle, 0.2), rot: [0, -angle, -1.05], m: 'armor' }), turn + 0.3);
    if (tier) kit.glow(ring(radius * 0.95, 0.03, 8), { at: beside(progress - 0.13, 0, 0), rot: [PI / 2, 0, 0], c: 'seam' });
  }
  const bulb = { pivot: [lean, 2.36, 0], k: 0.34 }, claws = { pivot: bulb.pivot, k: 0.16 }; // the claws open as it swells
  kit.glow(ball(0.4, 1), { at: bulb.pivot, scale: [1, 1.15, 1], pulse: bulb });
  around(5, (angle) => {
    const on = (radius: number, y: number) => [lean + Math.cos(angle) * radius, y, Math.sin(angle) * radius];
    kit.strut('body', on(0.2, 1.82), on(0.54, 2.3), 0.1, { m: 'plate', pulse: claws });
    kit.strut('body', on(0.53, 2.26), on(0.3, 2.98), 0.085, { m: 'armor', taper: 0.15, pulse: claws });
  }, 0.5);
}

/** 화로: a squat furnace of dark iron. Glowing mouths between the ribs all around its belly (its weak band), hottest at the bed; a chimney on top. */
export function furnace(kit: Kit) {
  const MOUTHS = 6, step = (PI * 2) / MOUTHS, on = (radius: number, y: number, angle: number) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  kit.body(cyl(1.04, 1.3, 0.62, 12), { at: [0, 0.24, 0], m: 'plate' });
  kit.body(ring(1.06, 0.1, 16), { at: [0, 0.56, 0], rot: [PI / 2, 0, 0], m: 'armor' });
  around(7, (angle, index) => {
    kit.body(ball(0.3 + (index % 3) * 0.05), { at: on(1.24, 0.02, angle), scale: [1, 0.7, 1], rot: [index, angle, 0], m: 'hull' }); // slag at its foot
    kit.glow(box(0.4, 0.03, 0.05), { at: on(1.22, 0.34, angle + 0.45), rot: [0, -angle - 0.45, -0.5], c: 'seam' });
  });
  // the fire behind the ribs
  for (const [color, y0, y1] of [['hot', 0.72, 1.3], ['glow', 1.3, 2.05], ['core', 2.05, 2.86]] as const) {
    kit.glow(cyl(0.84, 0.84, y1 - y0, 12, true), { at: [0, (y0 + y1) / 2, 0], c: color });
  }
  around(MOUTHS, (angle) => {
    kit.strut('body', on(1, 0.5, angle), on(1.12, 1.6, angle), 0.2, { m: 'armor', taper: 1, seg: 5 });
    kit.strut('body', on(1.12, 1.55, angle), on(0.92, 2.9, angle), 0.2, { m: 'plate', taper: 0.9, seg: 5 });
    kit.body(box(0.16, 0.3, 0.3), { at: on(1.2, 1.6, angle), rot: [0, -angle, 0], m: 'steel' });
    const middle = angle + step / 2;
    kit.body(box(0.42, 0.14, 0.72), { at: on(1.1, 0.82, middle), rot: [0, -middle, -0.22], m: 'armor' }); // sill
    kit.body(box(0.26, 0.26, 0.7), { at: on(0.98, 2.74, middle), rot: [0, -middle, 0.2], m: 'armor' }); // lintel
    for (const side of [-0.13, 0.13]) kit.strut('body', on(1.02, 0.8, middle + side), on(0.96, 2.7, middle + side), 0.032, { m: 'joint', taper: 1 }); // bars
  });
  kit.body(cyl(0.5, 1.06, 0.5, 12), { at: [0, 3.08, 0], m: 'plate' });
  kit.body(ring(1, 0.09, 16), { at: [0, 2.86, 0], rot: [PI / 2, 0, 0], m: 'armor' });
  kit.glow(ring(0.5, 0.035, 12), { at: [0, 3.32, 0], rot: [PI / 2, 0, 0], c: 'seam' });
  kit.body(cyl(0.32, 0.46, 0.84, 9), { at: [0, 3.68, 0], m: 'rust' });
  kit.body(ring(0.34, 0.07, 10), { at: [0, 4.1, 0], rot: [PI / 2, 0, 0], m: 'armor' });
  kit.glow(cyl(0.29, 0.29, 0.05, 9), { at: [0, 4.09, 0], c: 'hot' });
  around(3, (angle) => kit.strut('body', on(0.86, 2.95, angle), on(0.33, 3.86, angle), 0.05, { m: 'girder', taper: 1 }), 0.4); // stays
}

/** 큰 화로: the same in a coat of thick plates that leaves its mouths open: buttresses over the ribs, a skirt at its foot, shoulders above, and over the chimney a burning heart in claws, which the light for the shield sets out from. */
export function greatfurnace(kit: Kit) {
  furnace(kit);
  const MOUTHS = 6, step = (PI * 2) / MOUTHS, on = (radius: number, y: number, angle: number) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  around(MOUTHS, (angle, index) => {
    const middle = angle + step / 2;
    kit.body(box(0.44, 1.5, 0.52), { at: on(1.34, 0.72, angle), rot: [0, -angle, 0.1], m: 'armor' }); // buttress, two storeys of it
    kit.body(box(0.34, 1.6, 0.44), { at: on(1.2, 2.2, angle), rot: [0, -angle, 0.14], m: 'plate' });
    kit.body(box(0.12, 1.2, 0.34), { at: on(1.57, 0.74, angle), rot: [0, -angle, 0.1], m: 'steel' });
    kit.strut('body', on(1.42, 1.5, angle), on(1.72, 1.86, angle), 0.1, { m: 'steel', taper: 0.2, seg: 4 }); // spur
    kit.body(box(0.2, 0.72, 1.02), { at: on(1.4, 0.3, middle), rot: [0, -middle, 0.3], m: 'plate' }); // skirt
    kit.body(box(0.1, 0.16, 1.1), { at: on(1.36, 0.66, middle), rot: [0, -middle, 0.3], m: 'steel' });
    kit.body(box(0.2, 0.74, 1.02), { at: on(1.02, 3.1, middle), rot: [0, -middle, 0.62], m: index % 2 ? 'armor' : 'plate' }); // shoulder
    for (const side of [-0.34, 0.34]) kit.body(ball(0.06), { at: on(1.17, 3.05, middle + side), m: 'steel' });
  });
  around(3, (angle) => {
    kit.strut('body', on(0.42, 3.9, angle), on(0.56, 4.34, angle), 0.09, { m: 'armor', taper: 0.8, seg: 5 });
    kit.strut('body', on(0.56, 4.3, angle), on(0.2, 4.72, angle), 0.08, { m: 'steel', taper: 0.3, seg: 5 });
  }, 0.9);
  kit.glow(ball(0.27, 1), { at: [0, 4.4, 0], c: 'hot' });
}

/** 불씨 지뢰: a clump of plates and thorns flat on the ground, an ember in its middle. Kept cheap: a base has dozens. */
export function mine(kit: Kit) {
  kit.body(dome(0.6, 6, 2), { scale: [1, 0.52, 1] });
  around(6, (angle, index) => {
    const radius = 0.6 + (index % 2) * 0.08;
    kit.body(box(0.62, 0.07, 0.56), { at: [Math.cos(angle) * radius, 0.2, Math.sin(angle) * radius], rot: [0, -angle, -0.42], m: index % 2 ? 'plate' : 'armor' });
    kit.body(cone(0.08, 0.5), { at: [Math.cos(angle + 0.5) * 0.74, 0.28, Math.sin(angle + 0.5) * 0.74], rot: [0, -angle - 0.5, -0.95], m: 'armor' });
  });
  around(3, (angle) => {
    kit.body(cone(0.07, 0.44), { at: [Math.cos(angle) * 0.4, 0.45, Math.sin(angle) * 0.4], rot: [0, -angle, -0.3], m: 'armor' });
    kit.glow(box(0.5, 0.05, 0.05), { at: [Math.cos(angle + 0.5) * 0.5, 0.32, Math.sin(angle + 0.5) * 0.5], rot: [0, -angle - 0.5, -0.4], c: 'seam' });
  }, 0.4);
  kit.glow(dome(0.27, 5, 2), { at: [0, 0.28, 0], pulse: { pivot: [0, 0.28, 0], k: 0.25 } });
}
