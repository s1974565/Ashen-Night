// What stands at the two places of the second night (config/outskirts.js): the cooling towers, the turbine halls and transformers of the power complex, the canopies and the overhead line of
// Newfield Station (its hall: newfield.js), and the control building of the complex.
import { blaze } from './rampart.js';
import { HALF_PI, chance, door, flatRoof, lattice, pick } from './parts.js';

const SIDES = [-1, 1], COLD = 0xdcecff, WARM = 0xffd9a0;

/** The shell of a cooling tower at t (0 its foot, 1 its rim): share of the radius at its foot. */
const waist = (t) => 0.62 + 0.38 * Math.abs(1 - t / 0.72) ** 1.7;

/** A hyperboloid of concrete on slanting legs, red lamps around its rim, steam pouring out. */
function coolingtower(b, { W: R, H }) {
  const legs = 18, foot = H * 0.07;
  b.cyl('concreteDark', 0, -14, 0, R * 1.04, 18);
  for (let i = 0; i < legs; i++) {
    const a = (i / legs) * Math.PI * 2, c = ((i + 0.5) / legs) * Math.PI * 2;
    for (const [from, to] of [[a, c], [c + Math.PI / legs, c]]) b.beam('concrete', Math.cos(from) * R, 0, Math.sin(from) * R, Math.cos(to) * R * 0.95, foot, Math.sin(to) * R * 0.95, 5);
  }
  const at = (t) => foot + t * (H - foot);
  for (const [from, to, tint, out] of [[0, 1, 0xc6c1b8, 0], [6 / 9, 7 / 9, 0xb8443a, 1.2], [8 / 9, 1, 0xb8443a, 1.2]]) { // the shell, and two red bands around it
    const steps = Math.ceil((to - from) * 16);
    b.add('concrete', b.template(`shell${from}`, (THREE) => new THREE.LatheGeometry(Array.from({ length: steps + 1 }, (_, i) => {
      const t = from + ((to - from) * i) / steps;
      return new THREE.Vector2(waist(t), t);
    }), 40), 'wrap'), 0, foot, 0, R + out, H - foot, R + out, { tint });
  }
  b.add('charred', b.U.cyl, 0, at(1) - 10, 0, R * waist(1) * 1.94, 1, R * waist(1) * 1.94, { cast: false }); // its dark mouth
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, r = R * waist(1) + 3;
    b.blink(Math.cos(a) * r, H + 3, Math.sin(a) * r, 5);
  }
  b.steam(0, H - 4, 0, R * 0.8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    b.lamp(Math.cos(a) * (R + 14), 6, Math.sin(a) * (R + 14), 5, { color: COLD, intensity: 1.2, distance: 1.8, light: i % 2 === 0 });
    b.coneTo(Math.cos(a) * (R + 14), 6, Math.sin(a) * (R + 14), Math.cos(a) * R * 0.8, H * 0.6, Math.sin(a) * R * 0.8, 70);
  }
}

/** A long hall for the turbines: buttressed walls, one tall window after the other with the light of the machines behind it, vents along the roof. */
export function turbineHall(b, W, D, H) {
  const bays = Math.max(4, Math.round(W / 34)), step = (2 * W) / bays;
  b.box('concreteDark', 0, -10, 0, W * 2 + 6, 20, D * 2 + 6);
  b.box('panel', 0, 8, 0, W * 2, H - 22, D * 2, { tint: 0xa9b0b2 });
  b.add('roofMetal', b.U.gable, 0, H - 4, 0, W * 2 + 8, 26, D * 2 + 8, { tint: 0x59626a });
  for (let i = 0; i <= bays; i++) for (const s of SIDES) b.box('concrete', -W + i * step, -6, s * (D + 4), 9, H - 12, 11, { tint: 0x9d9a92 });
  for (let i = 0; i < bays; i++) for (const s of SIDES) {
    b.box('warmGlow', -W + (i + 0.5) * step, 34, s * (D + 0.8), step * 0.46, H * 0.44, 1, { glow: chance(b, 0.8) ? 1.5 : 0.25, cast: false });
    for (const y of [0.25, 0.5, 0.75]) b.box('metalDark', -W + (i + 0.5) * step, 34 + H * 0.44 * y, s * (D + 1.6), step * 0.48, 2, 1, { cast: false });
  }
  for (const s of SIDES) b.light(s * W * 0.5, 60, D + 40, WARM, 1.2, 1.6);
  for (let i = 0; i < bays; i += 2) b.cyl('metalDark', -W + (i + 0.5) * step, H + 4, 0, 11, 18);
  for (const s of SIDES) {
    b.box('metal', s * (W + 0.8), 0, 0, 2, 62, 66, { tint: 0x5c6870, cast: false });
    b.box('hazard', s * (W + 2), 60, 0, 1.4, 5, 70, { cast: false });
    b.lamp(s * (W + 4), 72, 0, 4, { color: COLD, intensity: 1.2 });
  }
  for (let i = 0; i < 3; i++) b.add('metal', b.U.cyl8, 0, 14 + i * 13, -D - 14, 8, W * 1.9, 8, { rz: HALF_PI, tint: pick(b, [0xb9b2a0, 0x8a959a, 0xb06a3c]) });
}

/** A transformer: a ribbed tank with fans, three bushings, and the hum of its lamp. */
function transformer(b, { W, D, H }) {
  b.box('concreteDark', 0, -8, 0, W * 2 + 8, 12, D * 2 + 8);
  b.box('metal', 0, 4, 0, W * 1.7, H * 0.6, D * 1.5, { tint: 0x6f7f86 });
  for (let i = 0; i < 6; i++) for (const s of SIDES) b.box('metalDark', -W * 0.75 + i * W * 0.3, 6, s * D * 0.9, 3, H * 0.5, 7, { tint: 0x5b6970 });
  b.add('metal', b.U.cyl8, 0, H * 0.82, -D * 0.5, 9, W * 1.4, 9, { rz: HALF_PI, tint: 0x7b8a90 });
  for (const x of [-0.55, 0, 0.55]) {
    b.add('ceramic', b.U.cone, x * W, H * 0.86, D * 0.3, 8, H * 0.52, 8, { tint: 0x8a5a48 });
    b.spark(x * W, H * 1.1, D * 0.3);
  }
  b.add('allyGlow', b.U.box, W * 0.87, H * 0.45, 0, 1, 4, 4, { cast: false });
}

/** A canopy over a platform: `len` long, a butterfly roof on one row of posts, tubes of light under it, the edge of the platform painted. */
function canopy(b, { len }) {
  const posts = Math.round(len / 60), h = 72;
  for (let i = 0; i <= posts; i++) {
    const x = -len / 2 + 10 + (i * (len - 20)) / posts;
    b.beam('metalLight', x, 0, 0, x, h - 8, 0, 4);
    for (const s of SIDES) b.beam('metalLight', x, h - 20, 0, x, h, s * 30, 2.4);
  }
  for (const s of SIDES) {
    b.box('roofMetal', 0, h, s * 19, len, 2.4, 40, { rx: -s * 0.16, tint: 0x4d6a72 });
    b.box('coolGlow', 0, h - 3, s * 17, len * 0.92, 1.2, 1.6, { glow: 1.1, cast: false });
    b.box('paint', 0, 0.4, s * 40, len + 60, 0.8, 3, { tint: 0xe8c23a, cast: false });
  }
  for (const x of [-0.33, 0.33]) {
    b.light(x * len + 16, h - 16, 26, COLD, 1, 1.3);
    b.halo(x * len, h - 5, 0, 40, COLD, 0.3);
  }
  b.box('paint', 0, h - 26, 0, 44, 12, 2, { tint: 0x1f6f78, cast: false });
  b.box('paint', 0, h - 21, 0, 34, 2, 2.6, { tint: 0xf4f4ee, cast: false });
}

/** A mast of the overhead line with its arm over the track (toward +X), the wire to the next one `len` down the line. */
function catenary(b, { len }) {
  const h = 96;
  b.box('concreteDark', 0, -6, 0, 9, 10, 9);
  b.beam('metalLight', 0, 0, 0, 0, h, 0, 4);
  b.beam('metalLight', 0, h - 6, 0, 30, h - 6, 0, 2.2);
  b.beam('metalLight', 0, h - 26, 0, 28, h - 8, 0, 1.6);
  b.add('ceramic', b.U.cyl8, 26, h - 14, 0, 3, 9, 3, { tint: 0x8a5a48 });
  for (const s of SIDES) {
    b.beam('metalDark', 26, h - 6, 0, 26, h - 15, (s * len) / 2, 0.7, { geo: b.U.pole, cast: false });
    b.beam('metalDark', 26, h - 19, 0, 26, h - 19, (s * len) / 2, 0.7, { geo: b.U.pole, cast: false });
  }
}

/** The control building of the power complex toward +X: a windowed deck over a block of concrete, cable trunks, a mast, and generators whose fans turn (`rotors`: {at, fn}). */
export function controlBuilding(b, R, rotors, fan) {
  const W = R * 0.62, D = R * 0.5, H = 40;
  b.box('panel', 0, -8, 0, W * 2, H + 8, D * 2, { tint: 0xa4aaa8 });
  b.box('concreteDark', 0, H, 0, W * 2 + 8, 4, D * 2 + 8);
  b.box('panel', 0, H + 4, 0, W * 1.5, 26, D * 1.5, { tint: 0x8d9698 });
  b.box('warmGlow', 0, H + 10, 0, W * 1.52, 12, D * 1.52, { glow: 1.5, cast: false });
  for (const x of [-0.5, 0, 0.5]) b.box('metalDark', x * W * 1.2, H + 9, 0, 2.4, 14, D * 1.55, { cast: false });
  flatRoof(b, W * 0.75, D * 0.75, H + 30, { units: 2, parapet: 3 });
  lattice(b, 'metalLight', 7, 2, H + 30, H + 118, 5, 1.2);
  b.blink(0, H + 121, 0, 5);
  door(b, W, 0, HALF_PI, 1, 0, { w: 22, h: 26, surf: 'metal', tint: 0x6a7480 });
  b.box('hazard', W + 1, 28, 0, 1.4, 4, 34, { cast: false });
  for (const s of SIDES) {
    const z = s * (D + 24);
    b.cyl('metalDark', 0, 0, z, 21, 36);
    b.add('allyGlow', b.U.cyl, 0, 30, z, 44, 2.5, 44, { cast: false });
    b.add('allyGlow', b.U.cyl, 0, 12, z, 44, 1.5, 44, { cast: false });
    rotors.push({ at: b.toWorld(0, 36.5, z), fn: fan });
    b.beam('metal', -W, 20, s * D * 0.5, -W - 30, 0, s * D * 0.5, 9, { tint: 0x8a959a });
    b.lamp(W + 5, H - 6, s * D * 0.8, 4, { color: COLD, intensity: 1.2 });
  }
  b.light(W + 40, 40, 0, WARM, 1.1, 1.4);
  b.height = H + 80;
}

export const OUTSKIRTS = { coolingtower, transformer };
export const OUTSKIRTS_DECOR = { canopy, catenary, blaze };
