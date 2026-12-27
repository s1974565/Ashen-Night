// The machines that fight beside the player, in metres (+X forward, ground at y = 0): 경기갑 (trooper), 포격 기갑 (launcher),
// 다라's remote mech (proxy) and 파수꾼 (walker), which walk on two reverse-jointed legs, and 대장갑 전차 (tank) on tracks; everything above the hips turns with
// the aim ({ torso } joint) and the guns kick back (recoil: metres) and go up and down about their `cradle`. Lamps sit front and back, so that a
// machine reads as a friend from behind as well.
import { ball, box, collect, cone, cyl, dome, ring } from './kit.js';
import { ALLY, HAZARD, friendly } from './paint.js';

const PI = Math.PI;
const ALONG = [0, 0, PI / 2]; // turns a cylinder from +Y to the barrel axis (X)
const ACROSS = [PI / 2, 0, 0]; // … and to the shoulder axis (Z)
const AMBER = '#b06a1c';

/** Both legs: [x, y] of hip, knee, ankle and foot, their distances z from the middle, thickness w, foot [length, height, width]. */
function legs(k, { hip, knee, ankle, foot, z: [zh, zk, zf], w, pad: [len, h, wide], shin = 'steel', armorM = 'paint' }) {
  k.mirror((s) => {
    const at = ([x, y], z) => [x, y, z * s];
    const L = k.leg(at(hip, zh), at(knee, zk), at(foot, zf), w, s > 0 ? 0 : PI, { mid: at(ankle, zf), armor: true, thigh: 'paint', shin, armorM });
    // piston
    k.strut('body', at([hip[0] + 0.02, hip[1] - 0.06], zh * 1.25), at([knee[0] - 0.05, knee[1] - 0.1], zk * 1.12), w * 0.3,
      { taper: 1, seg: 6, m: 'steel', leg: { ...L, w0: 0.1, w1: 0.45 } });
    k.body(box(len, h, wide), { at: [foot[0] + len * 0.1, h / 2, zf * s], m: 'plate', leg: L });
    // toes
    k.mirror((t) => k.body(box(len * 0.3, h * 0.7, wide * 0.26), { at: [foot[0] + len * 0.68, h * 0.4, zf * s + t * wide * 0.33], m: 'steel', leg: L }));
    k.body(box(len * 0.35, h * 0.8, wide * 0.7), { at: [foot[0] - len * 0.48, h * 0.45, zf * s], m: 'steel', leg: L }); // heel spur
  });
}

/** A bundle of n barrels around an axis at [x, y, z], `len` long, with a clamp and a muzzle ring. */
function barrels(k, n, [x, y, z], len, spread, r) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    k.body(cyl(r, r * 1.1, len, 6), { at: [x + len / 2, y + Math.cos(a) * spread, z + Math.sin(a) * spread], rot: ALONG, m: 'gun' });
  }
  for (const [t, l] of [[0.55, 0.06], [0.93, 0.05]]) k.body(cyl(spread + r * 1.3, spread + r * 1.3, l, 8), { at: [x + len * t, y, z], rot: ALONG, m: 'steel' });
}

/** 경기갑: slim, one rotary gun raised beside the head, a shield plate on the other arm, a single cyan eye. */
function listTrooper(k) {
  legs(k, { hip: [0, 1.2], knee: [0.32, 0.84], ankle: [-0.17, 0.38], foot: [0.05, 0.05], z: [0.2, 0.27, 0.29], w: 0.085, pad: [0.4, 0.08, 0.2] });
  k.body(box(0.34, 0.2, 0.36), { at: [0, 1.2, 0], m: 'steel' }); // hips
  k.body(cyl(0.1, 0.1, 0.5, 8), { at: [0, 1.2, 0], rot: ACROSS, m: 'joint' });
  k.on({ torso: {} }, () => {
    k.body(cyl(0.13, 0.17, 0.2, 8), { at: [0, 1.38, 0], m: 'joint' }); // waist
    k.body(box(0.44, 0.4, 0.5), { at: [-0.02, 1.68, 0], m: 'paint' }); // chest
    k.body(box(0.16, 0.42, 0.44), { at: [0.24, 1.66, 0], rot: [0, 0, 0.28], m: 'armor' }); // breastplate, sloping down and back
    k.body(box(0.05, 0.12, 0.3), { at: [0.34, 1.74, 0], rot: [0, 0, 0.28], m: 'accent' });
    k.body(box(0.24, 0.1, 0.92), { at: [-0.03, 1.91, 0], m: 'steel' }); // shoulder yoke
    k.body(box(0.2, 0.42, 0.38), { at: [-0.32, 1.68, 0], m: 'plate' }); // pack
    k.mirror((s) => {
      k.glow(box(0.03, 0.3, 0.07), { at: [-0.43, 1.7, 0.11 * s] }); // pack lamps, seen from behind
      k.body(cyl(0.045, 0.055, 0.24, 7), { at: [-0.36, 1.98, 0.13 * s], rot: [0, 0, 0.3], m: 'joint' }); // exhausts
    });
    // sensor head: a boxy hood over one big eye
    k.body(cyl(0.06, 0.07, 0.12, 7), { at: [0.03, 2.0, 0], m: 'joint' });
    k.body(box(0.28, 0.18, 0.24), { at: [0.08, 2.13, 0], m: 'armor' });
    k.body(box(0.34, 0.04, 0.28), { at: [0.1, 2.24, 0], m: 'accent' });
    k.body(cyl(0.085, 0.085, 0.05, 10), { at: [0.23, 2.12, 0], rot: ALONG, m: 'joint' });
    k.glow(ball(0.066, 1), { at: [0.25, 2.12, 0], scale: [0.6, 1, 1], c: 'eye' });
    k.body(box(0.14, 0.14, 0.03), { at: [-0.05, 2.33, 0.06], m: 'steel' }); // fin
    // right: the gun arm, elbow low, gun at shoulder height
    k.body(ball(0.12, 1), { at: [-0.02, 1.84, 0.4], m: 'accent' });
    k.strut('body', [-0.04, 1.8, 0.46], [-0.1, 1.52, 0.5], 0.06, { taper: 0.9, seg: 6, m: 'steel' });
    k.strut('body', [-0.1, 1.52, 0.5], [0.16, 1.66, 0.5], 0.06, { taper: 0.9, seg: 6, m: 'steel' });
    k.on({ torso: { recoil: 0.07, cradle: [0.02, 1.76, 0.5] } }, () => {
      k.body(box(0.46, 0.2, 0.19), { at: [0.2, 1.76, 0.5], m: 'gun' });
      k.body(box(0.3, 0.06, 0.22), { at: [0.22, 1.88, 0.5], m: 'accent' });
      k.body(cyl(0.13, 0.13, 0.15, 10), { at: [0.12, 1.62, 0.6], rot: ACROSS, m: 'plate' }); // drum
      barrels(k, 4, [0.4, 1.76, 0.5], 0.72, 0.055, 0.026);
    });
    // left: a forearm shield
    k.body(ball(0.12, 1), { at: [-0.02, 1.84, -0.4], m: 'accent' });
    k.strut('body', [-0.04, 1.8, -0.46], [0.0, 1.46, -0.52], 0.06, { taper: 0.9, seg: 6, m: 'steel' });
    k.strut('body', [0.0, 1.46, -0.52], [0.34, 1.52, -0.44], 0.055, { taper: 0.9, seg: 6, m: 'steel' });
    k.body(box(0.06, 0.66, 0.36), { at: [0.36, 1.56, -0.46], rot: [0, -0.2, 0.08], m: 'paint' });
    k.body(box(0.05, 0.14, 0.3), { at: [0.4, 1.76, -0.47], rot: [0, -0.2, 0.08], m: 'accent' });
    k.glow(box(0.03, 0.05, 0.22), { at: [0.41, 1.42, -0.47], rot: [0, -0.2, 0.08] });
  });
}

/** 포격 기갑: squat and broad, the box of six rockets on its back as wide as itself, no neck. */
function listLauncher(k) {
  legs(k, { hip: [0, 1.08], knee: [0.36, 0.8], ankle: [-0.14, 0.38], foot: [0.06, 0.06], z: [0.34, 0.46, 0.48], w: 0.135, pad: [0.56, 0.1, 0.36] });
  k.body(box(0.5, 0.3, 0.62), { at: [0, 1.1, 0], m: 'steel' });
  k.body(cyl(0.16, 0.16, 0.86, 9), { at: [0, 1.08, 0], rot: ACROSS, m: 'joint' });
  k.on({ torso: {} }, () => {
    k.body(cyl(0.28, 0.32, 0.16, 10), { at: [0, 1.32, 0], m: 'joint' }); // slewing ring
    k.body(box(0.86, 0.54, 0.92), { at: [-0.02, 1.64, 0], m: 'paint' });
    k.body(box(0.32, 0.5, 0.84), { at: [0.42, 1.58, 0], rot: [0, 0, 0.35], m: 'armor' }); // sloped nose
    k.body(box(0.06, 0.1, 0.86), { at: [0.6, 1.46, 0], rot: [0, 0, 0.35], m: 'accent' });
    k.body(box(0.3, 0.2, 0.44), { at: [0.36, 1.97, 0], m: 'plate' }); // sensor turret, no neck
    k.body(box(0.34, 0.05, 0.5), { at: [0.37, 2.08, 0], m: 'accent' });
    k.glow(box(0.04, 0.08, 0.34), { at: [0.52, 1.97, 0], c: 'eye' }); // visor
    k.mirror((s) => {
      k.body(box(0.42, 0.34, 0.16), { at: [0.06, 1.6, 0.54 * s], m: 'plate' }); // side bins
      k.body(box(0.3, 0.06, 0.17), { at: [0.06, 1.8, 0.54 * s], m: 'accent' });
      k.strut('body', [0.1, 1.86, 0.4 * s], [-0.02, 2.24, 0.4 * s], 0.06, { taper: 1, seg: 6, m: 'steel' }); // cradle arms
      k.glow(box(0.03, 0.1, 0.2), { at: [-0.46, 1.7, 0.26 * s] }); // tail lamps
      k.body(cyl(0.07, 0.08, 0.3, 8), { at: [-0.5, 1.5, 0.3 * s], rot: [0, 0, 1.1], m: 'joint' }); // exhausts
    });
    k.on({ torso: { recoil: 0.14, cradle: [-0.02, 2.24, 0] } }, () => rocketBox(k, [-0.06, 2.5, 0], 1.04, 0.5, 1.02));
  });
}

/** A box of 2 × 3 rocket tubes centred at `at`: open tubes with the warheads showing, blast doors behind, lamps on the back. */
export function rocketBox(k, [x, y, z], len, h, wide) {
  k.body(box(len, h, wide), { at: [x, y, z], m: 'paint' });
  k.mirror((s) => k.body(box(len * 1.02, h * 0.16, 0.05), { at: [x, y, z + (wide / 2) * s], m: 'accent' }));
  k.body(box(0.06, h * 1.12, wide * 1.06), { at: [x + len / 2, y, z], m: 'steel' }); // front frame
  k.body(box(0.06, h * 1.12, wide * 1.06), { at: [x - len / 2, y, z], m: 'steel' });
  const r = Math.min(h / 4.6, wide / 7);
  for (let i = 0; i < 6; i++) {
    const at = (dx) => [x + dx, y + (i < 3 ? 1 : -1) * h * 0.24, z + ((i % 3) - 1) * wide * 0.31];
    const cell = at(len / 2 + 0.04), rear = at(-len / 2 - 0.05);
    k.body(cyl(r, r, 0.06, 10), { at: cell, rot: ALONG, m: 'joint' });
    k.body(cone(r * 0.7, r * 1.7, 8), { at: [cell[0] + r * 0.5, cell[1], cell[2]], rot: [0, 0, -PI / 2], m: 'steel' }); // warhead
    k.body(cyl(r * 0.9, r * 0.6, 0.08, 8), { at: rear, rot: ALONG, m: 'joint' }); // blast tube
  }
  k.glow(box(0.03, 0.07, wide * 0.5), { at: [x - len / 2 - 0.04, y + h * 0.5, z] });
  k.glow(box(len * 0.4, 0.05, 0.07), { at: [x, y + h / 2 + 0.02, z] });
}

/** 다라의 원격 기갑: tall and slender with broad pauldrons in amber, a long twin gun, and the two masts of the remote link. */
function listProxy(k) {
  legs(k, { hip: [0, 1.62], knee: [0.38, 1.14], ankle: [-0.22, 0.52], foot: [0.06, 0.06], z: [0.25, 0.34, 0.37], w: 0.115,
    pad: [0.54, 0.09, 0.25], armorM: 'armor' });
  k.body(box(0.38, 0.24, 0.44), { at: [0, 1.62, 0], m: 'steel' });
  k.body(cyl(0.13, 0.13, 0.62, 9), { at: [0, 1.62, 0], rot: ACROSS, m: 'joint' });
  k.mirror((s) => k.body(box(0.3, 0.34, 0.06), { at: [0.06, 1.54, 0.33 * s], rot: [0.16 * s, 0, 0], m: 'paint' })); // hip skirts
  k.on({ torso: {} }, () => {
    k.body(cyl(0.15, 0.2, 0.3, 9), { at: [0, 1.88, 0], m: 'joint' });
    k.body(box(0.46, 0.34, 0.5), { at: [0, 2.16, 0], m: 'paint' });
    k.body(box(0.6, 0.36, 0.78), { at: [0, 2.46, 0], m: 'armor' }); // the chest widens to the shoulders
    k.body(box(0.2, 0.46, 0.56), { at: [0.3, 2.34, 0], rot: [0, 0, 0.32], m: 'paint' });
    k.mirror((s) => k.body(box(0.04, 0.09, 0.3), { at: [0.44, 2.46, 0.14 * s], rot: [0.5 * s, 0, 0.32], m: 'paint', color: AMBER })); // chevron
    k.glow(box(0.04, 0.05, 0.18), { at: [0.4, 2.24, 0], c: 'hot' }); // link lamp
    // head: a low helmet with a wide visor and a crest
    k.body(cyl(0.08, 0.1, 0.12, 8), { at: [0.04, 2.7, 0], m: 'joint' });
    k.body(dome(0.2, 9, 4), { at: [0.06, 2.84, 0], scale: [1.15, 1.1, 0.85], m: 'armor' });
    k.body(box(0.3, 0.1, 0.28), { at: [0.09, 2.81, 0], m: 'plate' });
    k.glow(box(0.05, 0.065, 0.26), { at: [0.24, 2.86, 0], c: 'eye' });
    k.body(box(0.3, 0.16, 0.035), { at: [-0.04, 3.08, 0], rot: [0, 0, 0.35], m: 'paint', color: AMBER });
    k.mirror((s) => {
      k.body(dome(0.27, 9, 4), { at: [0, 2.6, 0.6 * s], scale: [1.15, 0.85, 0.95], rot: [0.35 * s, 0, 0], m: 'paint' }); // pauldrons
      k.body(ring(0.27, 0.028, 14), { at: [0, 2.61, 0.6 * s], rot: [PI / 2 + 0.35 * s, 0, 0], scale: [1.15, 0.95, 1], m: 'paint', color: AMBER });
      k.glow(box(0.1, 0.035, 0.1), { at: [0, 2.84, 0.67 * s], rot: [0.35 * s, 0, 0], c: 'hot' });
      k.body(ball(0.13, 1), { at: [0, 2.52, 0.58 * s], m: 'joint' });
      k.glow(box(0.03, 0.34, 0.07), { at: [-0.5, 2.42, 0.14 * s] }); // pack lamps
      // remote link: two swept masts with an amber tip
      k.strut('body', [-0.4, 2.62, 0.2 * s], [-0.72, 3.75, 0.34 * s], 0.026, { taper: 0.4, seg: 6, m: 'steel' });
      k.glow(ball(0.045, 0), { at: [-0.72, 3.77, 0.34 * s], c: 'hot' });
    });
    k.body(box(0.26, 0.5, 0.5), { at: [-0.36, 2.42, 0], m: 'plate' }); // pack
    k.body(cone(0.2, 0.09, 12), { at: [-0.44, 2.86, 0], rot: [0, 0, 0.9], m: 'steel' }); // dish
    // right: the long gun
    k.strut('body', [-0.02, 2.46, 0.62], [-0.12, 2.12, 0.66], 0.085, { taper: 0.85, seg: 7, m: 'steel' });
    k.strut('body', [-0.12, 2.12, 0.66], [0.3, 2.36, 0.64], 0.085, { taper: 0.85, seg: 7, m: 'paint' });
    k.on({ torso: { recoil: 0.1, cradle: [0.02, 2.5, 0.64] } }, () => {
      k.body(box(0.76, 0.24, 0.2), { at: [0.32, 2.5, 0.64], m: 'gun' });
      k.body(box(0.5, 0.07, 0.23), { at: [0.36, 2.65, 0.64], m: 'accent' });
      k.body(box(0.24, 0.26, 0.16), { at: [0.18, 2.3, 0.64], rot: [0, 0, 0.15], m: 'plate' }); // magazine
      for (const dy of [0.055, -0.055]) {
        k.body(cyl(0.032, 0.038, 1.0, 8), { at: [1.18, 2.5 + dy, 0.64], rot: ALONG, m: 'gun' });
        k.body(cyl(0.048, 0.048, 0.16, 8), { at: [1.62, 2.5 + dy, 0.64], rot: ALONG, m: 'steel' });
      }
      k.body(box(0.5, 0.2, 0.08), { at: [0.95, 2.5, 0.64], m: 'steel' });
    });
    // left: a long guard along the forearm
    k.strut('body', [-0.02, 2.46, -0.62], [-0.1, 2.02, -0.68], 0.085, { taper: 0.85, seg: 7, m: 'steel' });
    k.strut('body', [-0.1, 2.02, -0.68], [0.36, 1.92, -0.6], 0.08, { taper: 0.8, seg: 7, m: 'steel' });
    k.body(box(0.72, 0.3, 0.06), { at: [0.24, 1.96, -0.74], rot: [0.1, 0, -0.2], m: 'paint' });
    k.body(box(0.5, 0.07, 0.07), { at: [0.26, 2.03, -0.755], rot: [0.1, 0, -0.2], m: 'paint', color: AMBER });
    k.body(ball(0.09, 1), { at: [0.38, 1.9, -0.6], m: 'joint' });
  });
}

/** 파수꾼: heavy machinery on hydraulic legs, an armoured cab, twin autocannons on both sides. */
function listWalker(k) {
  legs(k, { hip: [0, 1.85], knee: [0.5, 1.15], ankle: [-0.3, 0.5], foot: [0.05, 0.06], z: [0.5, 0.62, 0.62], w: 0.17, pad: [0.78, 0.12, 0.42] });
  k.body(box(0.85, 0.45, 1.0), { at: [0, 1.95, 0], m: 'steel' }); // hip block
  k.body(cyl(0.22, 0.22, 1.1, 10), { at: [0, 1.9, 0], rot: ACROSS, m: 'gun' }); // hip axle
  k.on({ torso: {} }, () => {
    k.mirror((s) => {
      k.on({ torso: { recoil: 0.1, cradle: [0.1, 2.35, 0.82 * s] } }, () => {
        k.body(box(0.6, 0.38, 0.34), { at: [0.3, 2.35, 0.82 * s], m: 'paint' });
        k.body(box(0.5, 0.12, 0.38), { at: [0.25, 2.57, 0.82 * s], m: 'accent' });
        for (const dy of [0.08, -0.08]) {
          k.body(cyl(0.045, 0.05, 1.05, 8), { at: [1.1, 2.35 + dy, 0.82 * s], rot: ALONG, m: 'gun' });
          k.body(cyl(0.065, 0.065, 0.14, 8), { at: [1.62, 2.35 + dy, 0.82 * s], rot: ALONG, m: 'steel' });
        }
      });
      k.body(box(0.3, 0.22, 0.2), { at: [-0.1, 2.25, 0.82 * s], m: 'gun' }); // ammo box
      k.body(box(0.9, 0.5, 0.06), { at: [0.05, 2.45, 0.6 * s], m: 'paint' }); // side armour skirt
      k.body(box(0.6, 0.1, 0.07), { at: [0.05, 2.62, 0.6 * s], m: 'accent' });
      k.glow(box(0.16, 0.08, 0.03), { at: [-0.3, 2.76, 0.61 * s] }); // side marker
      k.body(box(0.6, 0.24, 0.04), { at: [0.35, 2.82, 0.58 * s], m: 'glass' });
      k.body(box(1.2, 0.05, 0.05), { at: [0, 3.14, 0.45 * s], m: 'steel' }); // roof rails
      k.body(cyl(0.07, 0.08, 0.7, 8), { at: [-0.95, 3.15, 0.3 * s], m: 'steel' }); // exhaust stack
      k.body(cyl(0.08, 0.08, 0.06, 8), { at: [-0.95, 3.5, 0.3 * s], m: 'joint' });
      k.glow(box(0.04, 0.1, 0.12), { at: [0.98, 2.3, 0.4 * s], c: 'lamp' }); // headlights
      k.glow(box(0.03, 0.12, 0.2), { at: [-1.17, 2.72, 0.32 * s] }); // tail lamps
    });
    // cab: armoured box with a chamfered nose, a sensor slit for a window, roof rails, engine block and exhaust stacks
    k.body(box(1.45, 0.85, 1.15), { at: [0.05, 2.6, 0], m: 'paint' });
    k.body(box(0.5, 0.55, 1.1), { at: [0.85, 2.46, 0], rot: [0, 0, -0.5], m: 'armor' }); // nose
    k.body(box(0.06, 0.3, 0.86), { at: [0.86, 2.83, 0], rot: [0, 0, 0.35], m: 'glass' });
    k.glow(box(0.04, 0.09, 0.72), { at: [0.9, 2.84, 0], rot: [0, 0, 0.35], c: 'eye' });
    k.body(box(1.3, 0.08, 1.05), { at: [0.0, 3.06, 0], m: 'steel' }); // roof
    k.body(box(0.6, 0.75, 0.95), { at: [-0.85, 2.5, 0], m: 'plate' }); // engine block
    for (let i = 0; i < 5; i++) k.body(box(0.05, 0.045, 0.8), { at: [-1.16, 2.3 + i * 0.1, 0], m: 'joint' }); // grille
    // hazard stripe
    for (let i = 0; i < 6; i++) k.body(box(0.03, 0.12, 0.17), { at: [1.0, 2.12, -0.47 + i * 0.19], rot: [0, 0, -0.5], m: 'paint', color: HAZARD[i % 2] });
    k.strut('body', [-0.5, 3.1, -0.4], [-0.55, 3.85, -0.42], 0.012, { m: 'joint' }); // whip antenna
    k.glow(box(0.05, 0.05, 0.05), { at: [-0.55, 3.86, -0.42] });
  });
}

/** 대장갑 전차: a broad hull between two tracks, and a turret with a long cannon under a dome of machine guns. */
function listTank(k) {
  const L = 2.7; // half its length
  k.mirror((s) => {
    const z = 1.62 * s;
    k.body(box(2 * L - 0.9, 0.24, 0.62), { at: [0, 0.16, z], m: 'joint' }); // the run on the ground
    k.body(box(2 * L - 0.5, 0.2, 0.62), { at: [0, 1.02, z], m: 'joint' }); // and the one above
    for (const x of [-L + 0.42, L - 0.42]) k.body(cyl(0.52, 0.52, 0.6, 14), { at: [x, 0.6, z], rot: ACROSS, m: 'joint' });
    for (let i = 0; i < 5; i++) {
      k.body(cyl(0.36, 0.36, 0.66, 12), { at: [-1.6 + i * 0.8, 0.42, z], rot: ACROSS, m: 'steel' });
      k.body(cyl(0.13, 0.13, 0.7, 8), { at: [-1.6 + i * 0.8, 0.42, z], rot: ACROSS, m: 'plate' });
    }
    for (let i = 0; i < 12; i++) k.body(box(0.1, 0.07, 0.68), { at: [-1.95 + i * 0.355, 1.14, z], m: 'steel' }); // grousers
    k.body(box(2 * L - 0.7, 0.62, 0.1), { at: [0, 1.02, z + 0.36 * s], m: 'armor' }); // skirt
    k.body(box(1.0, 0.14, 0.12), { at: [1.3, 1.02, z + 0.37 * s], m: 'accent' });
    k.glow(box(0.5, 0.06, 0.05), { at: [-1.4, 1.2, z + 0.42 * s] });
    k.glow(box(0.05, 0.12, 0.3), { at: [2.36, 1.28, 0.8 * s], c: 'lamp' });
    k.glow(box(0.05, 0.1, 0.4), { at: [-2.42, 1.4, 0.8 * s] });
    k.body(cyl(0.12, 0.14, 0.6, 8), { at: [-2.2, 1.95, 0.8 * s], m: 'steel' }); // exhausts
  });
  k.body(box(4.6, 0.9, 2.6), { at: [-0.05, 1.05, 0], m: 'paint' }); // hull
  k.body(box(1.1, 0.75, 2.56), { at: [2.0, 1.0, 0], rot: [0, 0, -0.62], m: 'armor' }); // glacis
  k.body(box(1.4, 0.22, 2.3), { at: [-1.55, 1.6, 0], m: 'plate' }); // engine deck
  for (let i = 0; i < 5; i++) k.body(box(0.08, 0.05, 1.8), { at: [-2.05 + i * 0.24, 1.73, 0], m: 'joint' });
  k.body(cyl(1.02, 1.1, 0.26, 16), { at: [0.1, 1.62, 0], m: 'steel' }); // slewing ring
  k.on({ torso: {} }, () => {
    k.body(box(2.0, 0.82, 1.9), { at: [-0.05, 2.12, 0], m: 'paint' });
    k.mirror((s) => k.body(box(1.7, 0.7, 0.3), { at: [0, 2.12, 1.0 * s], rot: [0.25 * s, 0, 0], m: 'armor' }));
    k.body(box(0.7, 0.6, 1.5), { at: [1.05, 2.1, 0], rot: [0, 0, -0.4], m: 'armor' });
    k.body(box(0.8, 0.5, 1.5), { at: [-1.35, 2.15, 0], m: 'plate' }); // bustle
    k.glow(box(0.05, 0.1, 0.5), { at: [1.18, 2.42, 0.45], rot: [0, 0, 0.3], c: 'eye' });
    k.glow(box(0.3, 0.05, 0.05), { at: [-1.4, 2.42, 0.78] });
    k.glow(box(0.3, 0.05, 0.05), { at: [-1.4, 2.42, -0.78] });
    k.body(cyl(0.44, 0.52, 0.3, 14), { at: [-0.25, 2.66, 0], m: 'steel' }); // the roof station: a dome with guns all around
    k.body(dome(0.42), { at: [-0.25, 2.8, 0], m: 'armor' });
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) * (PI / 2), c = Math.cos(t), z = Math.sin(t);
      k.strut('body', [-0.25 + c * 0.3, 2.94, z * 0.3], [-0.25 + c * 0.95, 2.98, z * 0.95], 0.045, { m: 'gun' });
    }
    k.strut('body', [-1.5, 2.4, 0.6], [-1.55, 4.0, 0.62], 0.018, { m: 'joint' });
    k.on({ torso: { recoil: 0.7, cradle: [0.95, 2.14, 0] } }, () => {
      k.body(cyl(0.3, 0.36, 0.7, 14), { at: [1.45, 2.14, 0], rot: ALONG, m: 'steel' }); // mantlet
      k.body(cyl(0.14, 0.18, 3.0, 14), { at: [3.1, 2.14, 0], rot: ALONG, m: 'gun' });
      k.body(cyl(0.21, 0.21, 0.6, 14), { at: [3.0, 2.14, 0], rot: ALONG, m: 'plate' }); // fume extractor
      k.body(box(0.55, 0.3, 0.46), { at: [4.7, 2.14, 0], m: 'steel' }); // muzzle brake
      k.glow(box(1.0, 0.05, 0.05), { at: [2.0, 2.34, 0] });
    });
  });
}

/** What each type is built by, and its height in metres without antennas (ALLIES[type].height decides the drawn size). */
const ROBOTS = {
  trooper: [listTrooper, 2.4], launcher: [listLauncher, 2.8], proxy: [listProxy, 3.2], walker: [listWalker, 3.6], tank: [listTank, 3.25],
};

/** Step generator: {body, glow, height} of an allied machine. */
export function* buildAllyModel(type, tess = 0) {
  const [list, height] = ROBOTS[type];
  return yield* collect(friendly(ALLY), tess, list).build({ height });
}
