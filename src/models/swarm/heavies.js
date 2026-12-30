// The heavy walkers of the swarm, up to the colossus. Radius ≈ 1, front = +X; what a machine does is what its body is built for:
// a shell to hide under, a tank to spit from, horns to ram with, stilts to aim from, a back to breed on.
import { around, ball, box, cone, cyl, ring } from '../kit.js';
import { bands, blade, bulge, hide, horn, plate, slab } from '../shapes.js';

const PI = Math.PI;

/** A leg with a muscle of armour on its thigh. */
function thickLeg(k, hip, knee, foot, w, phase, o) {
  const L = k.leg(hip, knee, foot, w, phase, o);
  bulge(k, hip, [knee[0], knee[1] + w * 0.2, knee[2] * 1.03], w * 1.25, { leg: { ...L, w: 0.2 } });
  return L;
}

/** 갑충: a shield that walks. It hides behind a tilted wall with a lit slit, under a split shell, on six thick legs; behind it is soft. */
export function beetle(k) {
  k.body(hide([[-0.95, 0.56, 0.36, 0.26], [-0.5, 0.6, 0.6, 0.4, 0.34], [0.1, 0.62, 0.68, 0.42, 0.36], [0.6, 0.6, 0.52, 0.36, 0.3], [0.8, 0.58, 0.36, 0.26]]));
  // the shell: two wing cases with a seam of heat on their flanks and a spine in the groove between them
  k.mirror((s) => {
    k.body(ball(0.72, 1), { at: [-0.3, 0.78, 0.27 * s], scale: [1.22, 0.64, 0.66], rot: [0.18 * s, 0, 0.06], m: 'plate' });
    k.body(ball(0.5), { at: [0.12, 0.92, 0.3 * s], scale: [0.95, 0.66, 0.72], rot: [0.2 * s, 0, -0.1], m: 'armor' });
    k.glow(box(1.1, 0.04, 0.05), { at: [-0.32, 0.72, 0.735 * s], c: 'seam' });
  });
  horn(k, [[-1.08, 0.86, 0], [-0.7, 1.16, 0], [-0.2, 1.24, 0], [0.4, 1.12, 0]], 0.1, { tip: 0.8, seg: 5, m: 'joint' });
  // the rear it hides: soft rings with heat between them
  for (let i = 0; i < 3; i++) {
    const r = 0.44 - i * 0.09, x = -0.92 - i * 0.14, y = 0.56 - i * 0.04;
    k.body(ball(r), { at: [x, y, 0], scale: [0.42, 0.86, 1.1], m: 'membrane' });
    k.glow(ring(r * 0.99, 0.045, 9), { at: [x - 0.08, y, 0], rot: [0, PI / 2, 0], scale: [1.08, 0.84, 1], c: i ? 'core' : 'seam' });
  }
  // the shield leans back over it: lip, wall, slit and brow in one curve
  const wall = { at: [0.2, -0.26, 0], rot: [0, 0, 0.3] };
  k.body(slab([[0.8, 0.1], [1.07, 0.07], [1.05, 0.24], [0.84, 0.26]], 0.66), { ...wall, m: 'joint' });
  k.body(slab([[0.86, 0.2], [1.0, 0.22], [0.98, 0.66], [0.86, 0.66]], 0.86), { ...wall, m: 'plate' });
  k.glow(slab([[0.86, 0.64], [0.92, 0.64], [0.92, 0.77], [0.86, 0.77]], 0.74), { ...wall, c: 'eye' });
  k.body(slab([[0.84, 0.75], [1.02, 0.75], [0.96, 1.2], [0.86, 1.3]], 0.86), { ...wall, m: 'plate' });
  k.body(blade([[-0.06, 0], [0.3, 0.02], [0.24, 0.2], [0, 0.5], [-0.1, 0.4]], 0.26), { at: [1.08, 0.12, 0], m: 'joint' }); // ram
  k.mirror((s) => {
    horn(k, [[0.66, 1.1, 0.46 * s], [0.86, 1.3, 0.56 * s], [0.98, 1.56, 0.56 * s]], 0.12, { m: 'plate' });
    [[0.32, 0.7], [-0.1, -0.05], [-0.48, -0.85]].forEach(([x, foot], i) => {
      thickLeg(k, [x, 0.5, 0.5 * s], [x * 0.4 + foot * 0.6, 0.8, 0.94 * s], [foot, 0, 1.12 * s], 0.17, (i % 2 === 0) === (s > 0) ? 0 : PI, { shin: 'plate' });
    });
  });
}

/** 산포기: a tank of acid with a barrel. The banded tank fills its back, the neck beside it rears to fire; three long legs set it up like a tripod. */
export function spitter(k) {
  k.body(hide([[-0.8, 0.74, 0.18, 0.12], [-0.3, 0.72, 0.36, 0.2], [0.2, 0.7, 0.34, 0.22, 0.2], [0.5, 0.64, 0.2, 0.16], [0.68, 0.56, 0.08, 0.06]]), { m: 'plate' });
  const sac = { pivot: [-0.4, 1.24, 0], k: 0.12 };
  k.on({ pulse: sac }, () => {
    k.glow(ball(0.56, 1), { at: sac.pivot, scale: [1.1, 1, 0.95], c: 'core' });
    for (let i = 0; i < 4; i++) { // hoops, tight around the tank
      const x = -0.36 + i * 0.24, r = 0.56 * Math.sqrt(1 - (x / 0.616) ** 2) + 0.015;
      k.body(ring(r, 0.05, 9, PI * 1.25), { at: [sac.pivot[0] + x, sac.pivot[1], 0], rot: [0, PI / 2, -PI * 0.125], m: i % 2 ? 'plate' : 'armor' });
    }
    horn(k, [[-0.98, 1.48, 0], [-0.72, 1.75, 0], [-0.36, 1.84, 0], [0.02, 1.68, 0]], 0.06, { tip: 0.9, seg: 4, m: 'joint' }); // the rail that holds them
  });
  const neck = { pivot: [0.25, 0.8, 0], k: 0.45 }, tilt = 0.45; // off the vertical
  k.on({ head: neck }, () => {
    horn(k, [[0.24, 0.7, 0], [0.42, 1.16, 0], [0.72, 1.78, 0]], 0.17, { tip: 0.85, seg: 6, m: 'hull' });
    for (let i = 0; i < 3; i++) k.body(ring(0.175 - i * 0.008, 0.035, 8), { at: [0.4 + i * 0.1, 1.1 + i * 0.21, 0], rot: [PI / 2, -tilt, 0], m: 'plate' });
    k.body(cyl(0.22, 0.15, 0.24, 7, true), { at: [0.75, 1.84, 0], rot: [0, 0, -tilt], m: 'armor' });
    k.glow(ring(0.19, 0.05, 9), { at: [0.8, 1.95, 0], rot: [PI / 2, -tilt, 0], c: 'hot' });
    k.glow(cyl(0.17, 0.17, 0.03, 7), { at: [0.78, 1.9, 0], rot: [0, 0, -tilt], c: 'core' });
  });
  k.eyes([[0.56, 0.7, 0.11], [0.46, 0.8, 0.13]], 0.05);
  k.mirror((s) => horn(k, [[0.58, 0.54, 0.09 * s], [0.78, 0.46, 0.14 * s], [0.86, 0.36, 0.06 * s]], 0.05,
    { m: 'joint', seg: 3, jaw: { pivot: [0.55, 0.56, 0.08 * s], k: s * 0.6 } }));
  const legs = [[[0.2, 0.7, 0.26], [0.44, 1.18, 0.74], [0.7, 0.04, 0.98]], [[0.2, 0.7, -0.26], [0.44, 1.18, -0.74], [0.7, 0.04, -0.98]],
    [[-0.68, 0.72, 0], [-1.16, 0.92, 0], [-1.28, 0.04, 0]]];
  legs.forEach(([hip, knee, foot], i) => {
    const L = k.leg(hip, knee, foot, 0.13, (i * PI * 2) / 3);
    k.body(cone(0.13, 0.2, 5), { at: [foot[0], 0.1, foot[2]], m: 'joint', leg: L });
  });
}

/**
 * 돌격기: a ram with its head down. Everything leans forward: a hood of shell humped over the shoulders, narrow hips behind, two great
 * horns low in front, and at the rear a radiator that runs hot.
 */
export function charger(k) {
  k.body(hide([[-1, 0.6, 0.26, 0.22], [-0.62, 0.7, 0.42, 0.32, 0.3], [-0.12, 0.86, 0.58, 0.46, 0.42], [0.35, 0.94, 0.66, 0.5, 0.46],
    [0.75, 0.78, 0.5, 0.36, 0.34], [0.98, 0.66, 0.3, 0.22]]));
  bands(k, [[-0.98, 0.64, 0.4, 0.34], [-0.45, 0.8, 0.62, 0.5], [0.2, 0.98, 0.84, 0.62]], 3, { seg: 8, flare: 1.08 });
  k.body(hide([[-0.1, 1, 0.74, 0.54], [-0.02, 1, 0.94, 0.68], [0.4, 1, 0.94, 0.66], [0.82, 0.9, 0.78, 0.48], [1.1, 0.8, 0.52, 0.22]], 9, [-0.12, PI + 0.12]), { m: 'plate' }); // hood
  for (let i = 0; i < 4; i++) {
    const x = 0.5 - i * 0.34, y = [1.6, 1.62, 1.38, 1.16][i];
    horn(k, [[x, y - 0.06, 0], [x - 0.12, y + 0.14, 0], [x - 0.34, y + 0.24, 0]], 0.13 - i * 0.012, { seg: 4, m: 'plate' });
  }
  k.on({ head: { pivot: [0.6, 0.8, 0], k: 0.2 } }, () => {
    k.body(hide([[0.7, 0.66, 0.52, 0.24, 0.34], [1.06, 0.56, 0.44, 0.22, 0.26], [1.28, 0.44, 0.24, 0.12, 0.14]], 7), { m: 'joint' }); // its blunt brow
    k.mirror((s) => {
      k.glow(box(0.08, 0.1, 0.36), { at: [1.13, 0.74, 0.24 * s], rot: [0.12 * s, 0.6 * s, 0], c: 'eye' });
      horn(k, [[0.8, 0.6, 0.42 * s], [1.16, 0.38, 0.68 * s], [1.56, 0.5, 0.72 * s], [1.8, 0.92, 0.56 * s]], 0.24, { tip: 0.03, seg: 6 });
      k.body(ring(0.2, 0.06, 8), { at: [1.02, 0.45, 0.59 * s], rot: [0, PI / 2 - 0.6 * s, 0.5], m: 'joint' });
    });
  });
  k.mirror((s) => k.glow(box(0.62, 0.05, 0.05), { at: [-0.44, 0.78, 0.64 * s], rot: [0, 0.28 * s, 0.24], c: 'seam' }));
  // the radiator: a glowing bed between fins
  k.glow(ball(0.33, 1), { at: [-1.04, 0.66, 0], scale: [0.75, 1, 1.05], c: 'core' });
  for (let i = -1; i <= 1; i++) {
    k.body(blade([[0.2, -0.34], [0.2, 0.36], [-0.12, 0.4], [-0.29, 0.1], [-0.14, -0.32]], 0.07), { at: [-1.04, 0.66, i * 0.2], m: 'joint' });
  }
  k.mirror((s) => { // it gallops: both forelegs almost at once, then the others; the forelegs are pillars
    const phase = s > 0 ? 0 : 0.7;
    const fore = thickLeg(k, [0.42, 0.86, 0.56 * s], [0.62, 0.92, 0.98 * s], [0.74, 0.04, 1.02 * s], 0.25, phase, { shin: 'plate' });
    k.body(cyl(0.16, 0.24, 0.22, 7), { at: [0.74, 0.11, 1.02 * s], m: 'joint', leg: fore });
    thickLeg(k, [-0.08, 0.66, 0.48 * s], [-0.1, 0.84, 0.84 * s], [-0.12, 0, 0.98 * s], 0.18, phase + PI * 0.8);
    thickLeg(k, [-0.55, 0.6, 0.34 * s], [-0.72, 0.72, 0.66 * s], [-0.88, 0, 0.8 * s], 0.15, phase + PI);
  });
}

/**
 * 약탈기: a gun on stilts. Four legs thinner than its barrel carry a slung pod high over the roofs; its eye sits on top and the
 * lance runs through it.
 */
export function reaver(k) {
  k.body(hide([[-0.95, 4.24, 0.16, 0.14], [-0.6, 4.28, 0.36, 0.3, 0.36], [-0.1, 4.36, 0.4, 0.32, 0.46], [0.4, 4.46, 0.26, 0.24, 0.3],
    [0.78, 4.54, 0.16, 0.16]]));
  bands(k, [[-0.95, 4.28, 0.24, 0.22], [-0.4, 4.34, 0.46, 0.42], [0.5, 4.48, 0.32, 0.3]], 3);
  k.mirror((s) => { // drums that feed the gun
    k.body(cyl(0.17, 0.17, 0.5, 7), { at: [-0.55, 3.96, 0.24 * s], rot: [0, 0, PI / 2 + 0.1], m: 'joint' });
    k.glow(ring(0.17, 0.03, 8), { at: [-0.55, 3.96, 0.24 * s], rot: [0, PI / 2, 0], c: 'core' });
    k.glow(box(0.8, 0.045, 0.045), { at: [-0.1, 4.32, 0.43 * s], rot: [0, 0.12 * s, 0.14], c: 'seam' });
  });
  const lance = { pivot: [-0.1, 4.5, 0], k: 0.06 };
  k.on({ head: lance }, () => {
    k.strut('body', [0.5, 4.52, 0], [2.1, 4.6, 0], 0.13, { m: 'joint', seg: 6, taper: 0.6 });
    k.mirror((s) => k.body(blade([[0, -0.05], [1.2, 0.03], [1.36, 0.1], [1.1, 0.12], [0, 0.14]], 0.08),
      { at: [0.62, 4.5, 0.15 * s], rot: [0, 0.03 * s, 0.05], m: 'armor' }));
    for (let i = 0; i < 3; i++) {
      k.glow(ring(0.15 - i * 0.015, 0.035, 6), { at: [0.98 + i * 0.36, 4.55 + i * 0.018, 0], rot: [0, PI / 2, 0], c: 'core' });
    }
    k.glow(ball(0.1), { at: [2.1, 4.6, 0], c: 'hot' });
  });
  // the eye in its hood
  k.body(cyl(0.12, 0.2, 0.34, 6), { at: [0.14, 4.82, 0], m: 'joint' });
  k.body(hide([[-0.22, 5.02, 0.14, 0.14], [0.08, 5.08, 0.28, 0.24], [0.42, 5.04, 0.26, 0.24]], 8), { m: 'armor' });
  k.glow(ball(0.2), { at: [0.38, 5.04, 0], scale: [0.6, 1, 1.05], c: 'eye' });
  k.strut('body', [-0.12, 5.12, 0.08], [-0.62, 5.38, 0.12], 0.03, { m: 'joint' });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const L = k.leg([x * 0.24, 4.2, z * 0.3], [x * 0.62, 5.0, z * 0.72], [x * 0.92, 0.04, z * 0.96], 0.15, x * z > 0 ? 0 : PI,
      { mid: [x * 0.74, 2.5, z * 0.8], thigh: 'armor', shin: 'plate' });
    k.body(cone(0.13, 0.7, 5), { at: [x * 0.88, 0.32, z * 0.93], m: 'armor', leg: L });
    k.glow(ball(0.07), { at: [x * 0.74, 2.5, z * 0.88], c: 'seam', leg: { ...L, w: 0.6 } });
  }
}

/** 군체: the brood carrier. A broad plated back on eight legs, loaded with glowing domes that stand in sockets well apart from each other. */
export function brood(k) {
  k.body(hide([[-1.28, 0.62, 0.3, 0.2], [-0.85, 0.66, 0.66, 0.34, 0.4], [-0.2, 0.7, 0.88, 0.4, 0.52], [0.45, 0.7, 0.82, 0.38, 0.48], [0.95, 0.66, 0.46, 0.28, 0.34]], 8));
  bands(k, [[-1.36, 0.6, 0.42, 0.26], [-0.8, 0.7, 0.84, 0.42], [-0.1, 0.76, 1.02, 0.49], [0.55, 0.74, 0.94, 0.47], [1, 0.7, 0.64, 0.38]], 5, { seg: 8, flare: 1.06 });
  // the eggs: no higher than the hoops over the great one, since that is as high as a round can hit
  const nest = [-0.2, 1.3, 0, 0.36];
  [nest, [0.38, 1.22, 0.44, 0.23], [0.38, 1.22, -0.44, 0.23], [-0.8, 1.16, 0.48, 0.24], [-0.8, 1.16, -0.48, 0.24],
    [-1.18, 0.98, 0, 0.2]].forEach(([x, y, z, r], i) => {
    const pulse = { pivot: [x, y, z], k: 0.08, phase: i };
    k.glow(ball(r, 1), { at: [x, y, z], scale: [1, i ? 1.2 : 0.95, 1], c: 'core', pulse });
    k.body(cyl(r * 1.04, r * 1.2, r * 1.3, 8), { at: [x, y - r * 0.62, z], m: 'joint' });
    k.body(ring(r * 1.06, 0.045, 9), { at: [x, y + r * 0.05, z], rot: [PI / 2, 0, 0], m: 'armor' });
  });
  for (const turn of [PI / 4, -PI / 4]) k.body(ring(nest[3] * 1.04, 0.032, 9, PI), { at: nest.slice(0, 3), rot: [0, turn, 0], m: 'armor' });
  // a low wedge of a head with heavy mandibles
  k.body(hide([[0.8, 0.68, 0.44, 0.3, 0.26], [1.12, 0.64, 0.42, 0.24, 0.24], [1.42, 0.5, 0.26, 0.12, 0.14]], 7), { m: 'armor' });
  k.eyes([[1.32, 0.68, 0.14], [1.16, 0.8, 0.26]], 0.07, 'hot');
  k.mirror((s) => horn(k, [[1.22, 0.46, 0.3 * s], [1.5, 0.38, 0.4 * s], [1.72, 0.32, 0.14 * s]], 0.11,
    { m: 'plate', jaw: { pivot: [1.18, 0.5, 0.28 * s], k: s * 0.6 } }));
  k.mirror((s) => [[0.62, 1.05], [0.22, 0.35], [-0.2, -0.35], [-0.62, -1.05]].forEach(([x, foot], i) => {
    thickLeg(k, [x, 0.6, 0.66 * s], [x * 0.4 + foot * 0.6, 0.98, 1.08 * s], [foot, 0, 1.28 * s], 0.13, (i % 2 === 0) === (s > 0) ? 0 : PI);
  }));
}

/**
 * 거상: the walking furnace. A plated hull slung between four arched legs whose spikes rise over it, ribs under its belly, a jawed head in front, and on its back a burning orb in a crown of tusks.
 * It glows only where it can be hurt (`spots` in ENEMIES.colossus.weak): the orb, its eyes, and the fire in its mouth while that is open.
 */
export function colossus(k) {
  k.body(hide([[-1.6, 1.62, 0.3, 0.26], [-1.15, 1.7, 0.72, 0.56, 0.42], [-0.4, 1.78, 1.02, 0.78, 0.56], [0.35, 1.8, 1.02, 0.76, 0.56],
    [0.95, 1.72, 0.66, 0.5, 0.42], [1.25, 1.62, 0.4, 0.32]], 8));
  bands(k, [[-1.72, 1.68, 0.46, 0.4], [-0.95, 1.82, 0.98, 0.76], [-0.1, 1.9, 1.16, 0.88], [0.7, 1.82, 0.98, 0.72], [1.2, 1.7, 0.62, 0.46]], 5,
    { seg: 8, flare: 1.08 });
  for (let i = 0; i < 4; i++) {
    const x = 0.62 - i * 0.56, y = [2.42, 2.6, 2.56, 2.34][i];
    k.mirror((s) => horn(k, [[x, y - 0.08, 0.5 * s], [x - 0.12, y + 0.16, 0.6 * s], [x - 0.34, y + 0.34, 0.62 * s]], 0.12, { seg: 4 }));
  }
  // the burning orb: seen from every side, between the tusks that close over it
  const eye = [-0.3, 3.12, 0];
  k.body(cyl(0.34, 0.6, 0.42, 9), { at: [eye[0], 2.68, 0], m: 'joint' });
  k.body(ring(0.38, 0.09, 10), { at: [eye[0], 2.88, 0], rot: [PI / 2, 0, 0], m: 'armor' });
  k.glow(ball(0.27, 1), { at: eye, c: 'hot', pulse: { pivot: eye, k: 0.08 } });
  around(5, (a) => {
    const on = (r, y) => [eye[0] + Math.cos(a) * r, y, Math.sin(a) * r];
    horn(k, [on(0.4, 2.76), on(0.5, 3.06), on(0.41, 3.34), on(0.17, 3.54)], 0.12, { seg: 4 });
  }, PI / 5);
  // back launchers: two banks of tubes behind the orb
  k.mirror((s) => {
    for (let i = 0; i < 3; i++) {
      k.body(cyl(0.12, 0.14, 0.5, 6), { at: [-0.86 - i * 0.24, 2.5 - i * 0.12, 0.34 * s], rot: [0.12 * s, 0, 0.35], m: 'joint' });
      k.body(ring(0.1, 0.03, 6), { at: [-0.95 - i * 0.24, 2.755 - i * 0.12, 0.37 * s], rot: [PI / 2 + 0.12 * s, 0.35, 0], m: 'plate' });
    }
  });
  // its belly, behind ribs
  const belly = [0.1, 1.26, 0];
  k.body(ball(0.5, 1), { at: belly, scale: [1.5, 0.62, 1.2], m: 'membrane', pulse: { pivot: belly, k: 0.06 } });
  for (let i = 0; i < 5; i++) {
    const x = 0.72 - i * 0.31, w = 0.86 - Math.abs(i - 2) * 0.1, low = 0.88 + Math.abs(i - 2) * 0.06;
    horn(k, [[x, 1.62, -w], [x + 0.01, 1.14, -w * 0.72], [x + 0.02, low, 0], [x + 0.01, 1.14, w * 0.72], [x, 1.62, w]], 0.075, { tip: 1, m: 'joint' });
  }
  // neck and head: it rears on slam and beam
  const head = { pivot: [1.05, 1.66, 0], k: 0.35 };
  k.on({ head }, () => {
    k.body(hide([[0.9, 1.64, 0.42, 0.36], [1.3, 1.62, 0.36, 0.3], [1.55, 1.56, 0.3, 0.26]], 7), { m: 'joint' });
    k.body(hide([[1.2, 1.68, 0.5, 0.42, 0.1], [1.55, 1.68, 0.56, 0.36, 0.14], [2.0, 1.5, 0.42, 0.24, 0.12], [2.3, 1.34, 0.18, 0.1]], 8), { m: 'armor' });
    k.mirror((s) => horn(k, [[1.3, 1.92, 0.4 * s], [1.05, 2.14, 0.6 * s], [0.96, 2.4, 0.66 * s]], 0.13));
    k.mirror((s) => [[2.06, 1.62, 0.16, 0.075], [1.9, 1.72, 0.34, 0.07], [1.72, 1.86, 0.3, 0.055]].forEach(([x, y, z, r]) => {
      k.glow(ball(r), { at: [x, y, z * s], c: 'hot' });
    }));
  });
  k.glow(ball(0.23, 1), { at: [2.02, 1.32, 0], scale: [1, 0.8, 1.15], c: 'hot', throat: head }); // the fire that comes up into its open mouth
  const jaw = { head: { pivot: [1.25, 1.36, 0], k: -0.45 } };
  k.body(hide([[1.2, 1.36, 0.36, 0.1, 0.16], [1.6, 1.26, 0.42, 0.06, 0.16], [1.98, 1.14, 0.26, 0.05, 0.1]], 7), { m: 'plate', ...jaw }); // lower jaw
  k.mirror((s) => {
    horn(k, [[1.78, 1.24, 0.36 * s], [2.14, 1.06, 0.5 * s], [2.4, 0.86, 0.26 * s]], 0.13, { m: 'plate', ...jaw });
    for (const [dir, phase] of [[1, s > 0 ? 0 : PI], [-1, s > 0 ? PI : 0]]) {
      const at = (x, y, z) => [x * dir, y, z * s];
      const hip = at(0.72, 1.62, 0.66), knee = at(1.08, 2.5, 1.46), shin = at(1.26, 1.2, 1.88);
      const L = k.leg(hip, knee, at(1.3, 0.04, 2), 0.3, phase, { mid: shin, thigh: 'plate', shin: 'joint' });
      bulge(k, at(0.62, 1.6, 0.7), at(1.1, 2.54, 1.52), 0.4, { leg: { ...L, w: 0.18 }, flat: 0.85 });
      bulge(k, at(1.1, 2.42, 1.56), at(1.27, 1.14, 1.93), 0.34, { m: 'plate', leg: { ...L, w: 0.5 } });
      horn(k, [at(1.06, 2.42, 1.46), at(1.16, 2.98, 1.62), at(1.1, 3.62, 1.6)], 0.24, { tip: 0.03, leg: { ...L, w: 0.32 } }); // spike over its knee
      k.body(cone(0.24, 0.62, 6), { at: at(1.3, 0.3, 2), m: 'joint', leg: L });
      for (const [x, z] of [[0.34, 0], [-0.1, 0.34], [-0.1, -0.34]]) horn(k, [at(1.3, 0.3, 2), at(1.3 + x, 0.2, 2 + z), at(1.3 + x * 1.5, 0, 2 + z * 1.5)], 0.12, { seg: 4, leg: L });
    }
  });
}
