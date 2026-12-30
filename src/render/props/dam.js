// The great dam at the head of the valley (sim/worldgen/valley.js): a thin arch of concrete that leans over its foot, ribs of light up its face, the crown with its road, lamps and
// guns, gates for the floodwater, and at its foot the turbine hall under its pipes. Its floodlights and its water move (damlight.js). +X looks down the valley, +Z east; the arch bows away from the viewer.
import { PROPS } from '../../config/index.js';
import { numeral } from './numerals.js';
import { lattice, paneRows, pick } from './parts.js';

const A = PROPS.dam, SIDES = [-1, 1], SMALL = { cast: false };
const PALE = 0xd6dde2, WHITE = 0xf0f4f6, STEEL = 0x6c7780;

/** Runs fn in a frame on the arch `z` east of its middle: +X out of its face, +Z along it, the origin at its foot. */
function onArch(b, z, fn) {
  b.sub(A.R - Math.sqrt(A.R * A.R - z * z), 0, z, Math.asin(z / A.R), fn);
}

/** The same as a point: `out` of the face and `y` up, `z` east of the middle. */
export function arch(z, out, y) {
  const s = z / A.R, c = Math.sqrt(1 - s * s);
  return [A.R * (1 - c) + out * c, y, z - out * s];
}

/** How far the face stands out at height share t: the foot thick, the middle slender, the crown a little over the valley again. */
export const bulge = (t) => A.foot * (1 - t) ** 2 + A.lean * t * t;

/** One length of the arch. */
function length(b, H, w, i) {
  const n = 9, high = H - A.crown;
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [k / n, (k + 1) / n], tint = pick(b, [PALE, PALE, 0x9ea5aa, 0xaeb4b8]);
    b.beam('panel', bulge(t0) - 40, k ? high * t0 : -160, 0, bulge(t1) - 40, high * t1, 0, 80, { depth: w + 2, tint });
    b.beam('metalDark', bulge(t1) + 1, high * t1 - 5, 0, bulge(t1) + 1, high * t1 + 3, 0, 5, { depth: w + 2, ...SMALL, tint: 0x596068 });
  }
  if (i % 2) return;
  for (let k = 0; k < n; k++) { // a rib
    const [t0, t1] = [k / n, (k + 1) / n], out = 24;
    b.beam('concrete', bulge(t0) + out / 2 - 4, k ? high * t0 : -160, 0, bulge(t1) + out / 2 - 4, high * t1, 0, out + 14, { depth: 26, tint: WHITE });
    if (i % 4 === 0) b.beam('coolGlow', bulge(t0) + out + 4, high * t0 + (k ? 0 : 90), 0, bulge(t1) + out + 4, high * t1 - (k === n - 1 ? 40 : 0), 0, 2, { depth: 5, ...SMALL, glow: A.glow });
  }
}

/** The walks across the face, for whoever looks after it: a ledge, a rail and a row of lamps no larger than a man. Across a spillway's fall there is none. */
function decks(b, H, w) {
  const { every, lamp } = A.decks, high = H - A.crown, n = Math.round(w / lamp);
  for (let y = every; y < high - every * 0.4; y += every) {
    const x = bulge(y / high) + 30;
    b.box('metalDark', x, y, 0, 26, 4, w, { ...SMALL, tint: 0x4a525a });
    b.box('metalLight', x + 12, y + 13, 0, 1.4, 1.4, w, SMALL);
    for (let k = 0; k < n; k++) b.box('warmGlow', x - 6, y + 15, ((k + 0.5) / n - 0.5) * w, 3, 5, 5, { ...SMALL, glow: 2.4 });
  }
}

/** How high one is, in metres, every hundred of them (10 units to the metre). */
function marks(b, H, z) {
  const { high } = A.marks, top = H - A.crown;
  for (let m = 1; m * 1000 < top - high; m++) {
    const y = m * 1000;
    onArch(b, z, () => {
      [m, 0, 0].forEach((digit, k) => numeral(b, digit, bulge(y / top) + 38, y + 90, (1 - k) * high * 0.8, high, 1));
    });
  }
}

/** The road along the top: a slab over the face, its rail, lamps, and here and there a gatehouse or a gun. */
function crown(b, H, w, i) {
  const top = H - A.crown, out = A.lean;
  b.box('concrete', out - 34, top, 0, 118, A.crown, w + 2, { tint: WHITE });
  b.box('metalDark', out + 28, top + A.crown * 0.35, 0, 3, A.crown * 0.3, w + 2, SMALL);
  b.box('warmGlow', out + 30, top + A.crown * 0.44, 0, 1.4, 5, w * 0.86, { ...SMALL, glow: 1.1 });
  b.box('metalLight', out + 20, H, 0, 4, 13, w + 2, { ...SMALL, tint: 0x9aa3aa });
  b.lamp(out - 40, H + 44, 0, 6, { haloScale: 9, light: false });
  b.beam('metalDark', out - 48, H, 0, out - 48, H + 48, 0, 3, SMALL);
}

/** Twin barrels on a turret, turned down the valley. Nobody has fired them for twelve years. */
function gun(b, x, y, k) {
  b.sub(x, y, 0, (b.rand() - 0.5) * 0.5, () => b.scaled(k, () => {
    b.cyl('metalDark', 0, 0, 0, 34, 16);
    b.box('metal', -6, 14, 0, 66, 34, 60, { tint: 0x7f8b95 });
    b.box('metalDark', 26, 24, 0, 24, 20, 48);
    for (const s of SIDES) b.beam('metalDark', 34, 34, s * 14, 150, 62, s * 14, 9, { geo: b.U.cyl8 });
    b.box('allyGlow', -39.6, 24, 0, 0.8, 9, 30, SMALL);
  }));
}

/** A tower on the crown over the works of the floodgates. */
function gatehouse(b, H, w) {
  const out = A.lean;
  b.box('panel', out - 30, H, 0, 130, 120, w * 0.82, { tint: WHITE });
  b.box('metalDark', out - 30, H + 120, 0, 142, 14, w * 0.9);
  b.box('window', out + 35.6, H + 62, 0, 1.4, 26, w * 0.64, SMALL);
  b.box('coolGlow', out + 36, H + 106, 0, 1.4, 5, w * 0.8, { ...SMALL, glow: A.glow });
  lattice(b, 'metalLight', 16, 6, H + 134, H + 290, 4, 2.4);
  b.blink(0, H + 296, 0, 8);
}

const lengthOf = (D) => (2 * D) / A.lengths, middleOf = (D, i) => -D + lengthOf(D) * (i + 0.5), fromMiddle = (i) => Math.abs(i - (A.lengths - 1) / 2);
const isBay = (i) => fromMiddle(i) > A.spill.from && fromMiddle(i) < A.spill.to, isOpen = (i) => isBay(i) && !A.spill.shut.includes(i);
const mouthOf = (H) => H - A.crown - A.spill.height - 26;

/** The bays that let water through, of a dam D to both sides: z their middle, w their width. */
export const openBays = (D) => Array.from({ length: A.lengths }, (_, i) => i).filter(isOpen).map((i) => ({ z: middleOf(D, i), w: lengthOf(D) }));
/** Where the water is on its way down, t from 0 to 1: [out of the face, height]. */
export function fallAt(t, H) {
  const y = mouthOf(H);
  return [bulge(y / (H - A.crown)) + 30 + A.fall.out * Math.sqrt(t), y + 14 - (y + 34) * t];
}

/** A bay of the spillway: a deep mouth under the crown and its steel gate. */
function spillway(b, H, w, open) {
  const y = mouthOf(H), x = bulge(y / (H - A.crown));
  b.box('charred', x + 2, y, 0, 6, A.spill.height, w * 0.78, { ...SMALL, tint: 0x14161a });
  b.box('metal', x + 10, y + (open ? A.spill.height * 0.4 : 0), 0, 12, A.spill.height * (open ? 0.6 : 1), w * 0.74, { tint: STEEL });
  b.box('hazard', x + 17, y + (open ? A.spill.height * 0.4 : 4), 0, 1.4, 8, w * 0.72, SMALL);
  for (const s of SIDES) b.box('concrete', x + 34, y - 40, s * w * 0.46, 76, A.spill.height + 66, 18, { tint: WHITE });
  if (!open) return;
  const [out] = fallAt(1, H); // spray at its foot
  b.halo(out, 60, 0, 560, 0xcfe6ff, 0.26);
  b.halo(out + 90, 150, 0, 760, 0xb4d4f4, 0.12);
}

/** The turbine hall: windows lit from end to end, four pipes as thick as a house coming down to it out of the wall, switchgear on its roof. */
function hall(b) {
  const { length: L, deep, high, x } = A.hall, D = L / 2;
  b.box('concreteDark', x, -40, 0, deep + 30, 52, L + 40, { tint: 0x7d8488 });
  b.box('panel', x, 0, 0, deep, high, L, { tint: WHITE });
  b.box('metalDark', x, high, 0, deep + 16, 10, L + 16);
  b.sub(x, 0, 0, 0, () => paneRows(b, deep / 2, D, 1, high, { only: [2], sill: high * 0.36, h: high * 0.34, w: 34, spacing: 46 }));
  b.box('coolGlow', x + deep / 2 + 9, high + 3, 0, 1, 4, L, { ...SMALL, glow: A.glow });
  for (const z of [-0.36, -0.12, 0.12, 0.36].map((v) => v * L)) {
    const top = 620, from = bulge(top / A.height);
    b.beam('metalLight', from + 60, top, z * 1.05, x - deep * 0.3, high * 0.6, z, 74, { geo: b.U.cyl, tint: 0xb4bcc2 });
    b.box('concrete', from + 60, top - 60, z * 1.05, 150, 130, 124, { tint: WHITE });
    for (const t of [0.25, 0.5, 0.75]) b.box('metalDark', from + (x - deep * 0.3 - from) * t, top + (high * 0.6 - top) * t - 46, z, 84, 18, 92, SMALL);
    b.box('metal', x + 10, high + 10, z, 70, 26, 90, { tint: STEEL });
  }
  for (const s of SIDES) {
    lattice(b, 'metalLight', 22, 9, 0, 250, 5, 2.6);
    b.sub(x + 30, 0, s * (D + 90), 0, () => { lattice(b, 'metalLight', 24, 9, 0, 280, 5, 2.8); b.blink(0, 286, 0, 6); });
    b.light(x + deep, 60, s * L * 0.3, 0xe2ecf6, 1.2, 2);
  }
}

/** W, D, H: of the footprint; the arch runs D to both sides. */
export function dam(b, { D, H }) {
  const w = lengthOf(D);
  hall(b);
  for (const [z, y, size, a] of A.haze) b.halo(A.R - Math.sqrt(A.R * A.R - z * z) + 220, y, z, size, 0x9fc4e8, a); // spray and dust in the floodlights
  marks(b, H, A.marks.at);
  for (let i = 0; i < A.lengths; i++) {
    const z = middleOf(D, i), mid = fromMiddle(i);
    onArch(b, z, () => {
      length(b, H, w * 1.04, i);
      if (!isOpen(i)) decks(b, H, w * 1.04);
      crown(b, H, w * 1.04, i);
      if (isBay(i)) spillway(b, H, w, isOpen(i));
      if (Math.abs(mid - A.spill.from) < 0.6 || Math.abs(mid - A.spill.to) < 0.6) gatehouse(b, H, w);
      else if (i % 3 === 1 && mid > A.spill.to) gun(b, A.lean - 26, H + 2, 1.5);
    });
  }
}
