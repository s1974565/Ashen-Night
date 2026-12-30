// The flood doors of the valley (sim/worldgen/doors.js; measures: DEFENCE.barrage): a barrage as rivers have them. Towers of concrete to both sides of the opening, wing walls from
// them into the rock, abutments that hold the hills behind back from the water; between the towers a steel leaf as long as the opening, let down onto its sill or drawn up under
// the truss that carries its hoists; and behind it the bridge one fires from. Then what stands at the post behind: shelters, lockers, lamps.
// Frames: +X looks toward the enemy, +Z along the door, y 0 is the ground behind it; `to` is the way along Z in which the opening lies.
import { DEFENCE, PROPS } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { numeral } from './numerals.js';
import { chance, ladder, paneRows, pick, range } from './parts.js';
import { ramp } from './ramps.js';

const D = PROPS.gate.door, { over: TOP, deck: [, DEEP] } = DEFENCE.barrage, SIDES = [-1, 1], SMALL = { cast: false };
const WHITE = 0xc9ced1, PALE = 0x9fa7ac, STEEL = 0x78848e, DARK = 0x4a525a, { bed: BED, tower: TOWER, truss: TRUSS, leaf: LEAF } = D;

/** How high the top of a wall stands over the ground behind its door. */
const topOf = ({ H, o }) => (o.crest === undefined ? H : o.crest - o.base);

/** What stands beside an opening. o.side: on which side of it. */
export function floodgate(b, k) {
  if (k.o.style === 'wing') wing(b, k);
  else if (k.o.style === 'spur') spur(b, k);
  else if (k.o.style === 'head' || k.o.style === 'back') abutment(b, k); // a pier is a leg of the tower that the wing wall carries
}

/** The wing wall into the rock and, at its inner end, the tower: two legs, before the leaf and behind the bridge, with the engine room across them. */
function wing(b, k) {
  const { W, D: L, o } = k, to = -(o.side ?? 1), { wide, deep, high, back } = TOWER, z = to * (L - wide / 2), room = high - 44, top = topOf(k);
  b.box('panel', 0, BED - 20, 0, W * 2, top - 7 - BED + 20, L * 2, { tint: WHITE });
  b.box('concrete', 0, top - 7, 0, W * 2 + 8, 7, L * 2, { tint: PALE });
  b.box('hazard', W + 0.8, top - 16, 0, 1.4, 7, L * 2, SMALL);
  b.box('coolGlow', -W - 1, top - 12, 0, 1.4, 2, L * 1.8, { ...SMALL, glow: 1.2 });
  for (const s of [-0.55, 0.05, 0.62]) b.box('concrete', W + 1, BED - 20, s * L, 6, top + 13 - BED, 26, { tint: PALE }); // ribs as high as the wall itself: nothing to step up on
  for (const y of [0.26, 0.5, 0.74]) b.box('concreteDark', W + 0.5, lerp(BED, top, y), 0, 3, 5, L * 2, { ...SMALL, tint: PALE });
  for (const x of [0, -back]) {
    b.box('panel', x, BED - 20, z, deep, high - BED + 20, wide, { tint: WHITE });
    b.box('metalDark', x, top + 40, z, deep + 5, 8, wide + 5, { tint: DARK });
    b.box('hazard', x, top - 3, z, deep + 1.6, 9, wide + 1.6, SMALL);
  }
  b.box('metalDark', 6, BED, z + to * (wide / 2 + 1), 26, high - BED, 5, { tint: 0x2c3238 }); // the slot in which the leaf runs
  b.box('panel', -back / 2, room, z, back + deep + 16, high - room, wide + 14, { tint: PALE });
  b.box('metal', -back / 2, high, z, back + deep + 26, 7, wide + 24, { tint: STEEL });
  b.sub(-back / 2, room, z - to * (wide / 2 + 7), (-to * Math.PI) / 2, () => paneRows(b, 0.4, back / 2, 1, high - room, { only: [2], sill: 16, h: 12, w: 22, spacing: 30 }));
  b.box('coolGlow', deep / 2 + 9, room + 5, z, 1.4, 3, wide + 10, { ...SMALL, glow: 1.4 });
  ladder(b, -back - deep / 2 - 3, z, 0, room);
  b.beam('metalDark', -back / 2, high, z, -back / 2, high + 62, z, 3);
  b.blink(-back / 2, high + 64, z, 5);
  for (const s of SIDES) { // lamps on arms: one on the water before the door, one on the bridge
    const x = s > 0 ? deep / 2 + 26 : -back / 2;
    b.beam('metalDark', s > 0 ? deep / 2 : x, room - 6, z, x, room - 12, z + to * 30, 4, SMALL);
    b.lamp(x, room - 14, z + to * 34, 6, { color: 0xe8f2ff, haloScale: 8, intensity: s > 0 ? 1.7 : 1.2, distance: s > 0 ? 2.2 : 1.4 });
  }
}

/** From the wing wall back into the rock before it. */
function spur(b, k) {
  const { W, D: L } = k, top = topOf(k);
  b.box('panel', 0, BED - 20, 0, W * 2, top - 7 - BED + 20, L * 2, { tint: WHITE });
  b.box('concrete', 0, top - 7, 0, W * 2, 7, L * 2 + 8, { tint: PALE });
}

/** One part of the wall that holds a hill back from the river; at its head is the way up the hill. */
function abutment(b, k) {
  const { W, D: L, o } = k, top = topOf(k);
  b.box('panel', 0, BED - 20, 0, W * 2 + 0.5, top - 4 - BED + 20, L * 2, { tint: PALE });
  b.box('metalDark', 0, top - 4, 0, W * 2 + 0.5, 4, L * 2 + 6, { tint: DARK });
  for (const s of SIDES) b.box('coolGlow', 0, 4, s * (L + 0.8), W * 1.96, 2, 1.2, { ...SMALL, glow: 0.8 });
  if (o.style === 'head') b.sub(W + DEEP + 6, 0, -(o.side ?? 1) * L, 0, () => ramp(b, o.side ?? 1));
}

/** The leaf, `half` to both sides, where it is when it is down. n: its number. Along its foot the sluices, barred. */
export function leaf(b, half, n) {
  const { thick, x: at, top } = LEAF, high = top - BED, L = half * 2 + 8, ribs = Math.round(half / 26), mid = BED + high * 0.56;
  b.box('metal', at, BED, 0, thick, high, L, { tint: 0x8794a0, closed: true });
  for (const share of [0.17, 0.42, 0.68, 0.9]) b.box('metalDark', at + 9, BED + high * share, 0, thick + 12, 9, L, { tint: DARK });
  for (let i = -ribs; i <= ribs; i++) if (Math.abs(i / ribs) > 0.36) b.box('metal', at + thick / 2 + 5, BED + 8, (i / ribs) * (half - 6), 11, high - 12, 8, { tint: STEEL });
  b.box('panel', at + thick / 2 + 7, BED + high * 0.24, 0, 4, high * 0.66, L * 0.32, { tint: D.stripe, ...SMALL }); // the field that the number stands on
  numeral(b, n, at + thick / 2 + 9.4, mid, 0, D.number, 1);
  numeral(b, n, at - thick / 2, BED + high * 0.66, 0, D.number * 0.6, -1);
  b.box('hazard', at + 9, top - 7, 0, thick + 1.6, 7, L, SMALL);
  b.box('grate', at + 7, top, 0, thick + 18, 2, L, SMALL);
  b.box('hazard', at + thick / 2 + 15, top - 3, 0, 3, 6, L, SMALL);
  const open = Math.round(half / 40);
  for (let i = 0; i < open; i++) { // where the river runs through
    const z = ((i + 0.5) / open * 2 - 1) * half * 0.94, wide = (half * 0.94) / open * 1.5;
    b.box('charred', at + thick / 2 + 0.6, BED + 3, z, 1.4, D.sluice, wide, { ...SMALL, tint: 0x0b0e12 });
    for (let k = -3; k <= 3; k++) b.box('steel', at + thick / 2 + 3, BED + 2, z + (k / 3.4) * (wide / 2), 3, D.sluice + 3, 3, { ...SMALL, tint: 0xa8b2ba });
    b.box('metalDark', at + thick / 2 + 4, BED + D.sluice + 4, z, 9, 6, wide + 10, { tint: DARK });
  }
}

/** The bridge behind the leaf, `half` to both sides: a deck of plates on girders, toward the enemy a parapet one fires over. */
export function bridge(b, half) {
  const L = half * 2 + 12, n = Math.round(half / 27), mid = -DEEP / 2;
  b.box('metalDark', mid, TOP - 7, 0, DEEP, 6.4, L, { tint: DARK });
  b.box('grate', mid - 3, TOP - 0.6, 0, DEEP - 16, 0.8, L, SMALL);
  for (const x of [-10, mid, -DEEP + 10]) b.box('metalDark', x, TOP - 24, 0, 10, 18, L, { tint: DARK });
  b.box('metal', -2, TOP, 0, 5, 9, L, { tint: STEEL });
  b.box('grate', -2, TOP + 9, 0, 7, 1.6, L, SMALL);
  b.box('hazard', -7.6, TOP + 0.3, 0, 5, 0.5, L, SMALL);
  b.box('metalLight', -DEEP + 2, TOP + 13, 0, 1.6, 1.6, L, SMALL);
  for (let i = -n; i <= n; i++) b.box('metalDark', -DEEP + 2, TOP, (i / n) * (half - 2), 1.6, 13, 1.6, SMALL);
  for (let i = -n; i < n; i++) b.box('warmGlow', -DEEP + 3.4, TOP + 3, ((i + 0.5) / n) * half, 1, 2.4, 7, { ...SMALL, glow: 1.8 });
}

/** The truss across the top, `half` to both sides, with the drums and cables of the hoist and the board with the clock (doorclock.js). */
export function truss(b, half) {
  const { from: y, high, deep } = TRUSS, L = half * 2 + 20, n = Math.round(half / 30), { at, wide, tall } = D.clock;
  for (const s of SIDES) {
    const x = LEAF.x + s * deep / 2;
    b.box('metal', x, y, 0, 9, 9, L, { tint: STEEL });
    b.box('metal', x, y + high - 9, 0, 9, 9, L, { tint: STEEL });
    for (let i = -n; i < n; i++) b.beam('metalDark', x, y + 6, ((i % 2 ? i : i + 1) / n) * half, x, y + high - 6, ((i % 2 ? i + 1 : i) / n) * half, 5, SMALL);
    b.box('hazard', x + s * 5, y, 0, 1.2, 8, L, SMALL);
  }
  b.box('metalDark', LEAF.x, y + high, 0, deep + 16, 4, L, { tint: DARK });
  for (const s of SIDES) {
    b.add('metalDark', b.U.cyl, LEAF.x, y + high + 17, s * half * 0.55, 26, 58, 26, { rx: Math.PI / 2 });
    b.box('metal', LEAF.x, y + high + 4, s * half * 0.8, 38, 26, 36, { tint: 0xb06a2c });
    b.blink(LEAF.x + deep / 2 + 6, y + high * 0.5, s * half * 0.86, 5);
  }
  b.box('metalDark', LEAF.x, at - tall / 2 - 4, 0, 11, tall + 8, wide + 10, { tint: 0x15181c });
  for (const s of SIDES) b.box('metalDark', LEAF.x, y + high, s * wide * 0.4, 9, at - tall / 2 - y - high, 9, SMALL);
}

/** What is left of it to the end, at one side of the opening: a stump of the bridge. */
export function stump(b, to) {
  b.box('metal', -DEEP / 2, TOP - 7, to * 9, DEEP, 7, 20, { tint: 0x7c868e });
  for (const x of [-10, -DEEP / 2, -DEEP + 10]) b.beam('metalDark', x, TOP - 15, to * 4, x, TOP - 38, to * 34, 11, { depth: 9, tint: DARK });
}

/** The hoist on one end of the truss. */
export function hoist(b, to) {
  const y = TRUSS.from + TRUSS.high;
  b.box('metal', LEAF.x, y, to * 26, 44, 34, 40, { tint: PALE });
  b.box('coolGlow', LEAF.x + 22.6, y + 22, to * 26, 1.2, 5, 26, { ...SMALL, glow: 1.6 });
}

// ---------- the post ----------

/** Shelter of an automated post: a low block with armoured shoulders, the relay that feeds the door in its back, an aerial. */
export function shelter(b, { W, D: L, H }) {
  b.box('concrete', 0, -10, 0, W * 2 + 8, 16, L * 2 + 8, { tint: 0x868c90 });
  b.box('panel', 0, 0, 0, W * 2 - 8, H, L * 2 - 8, { tint: WHITE });
  b.box('metal', 0, H, 0, W * 2, 6, L * 2, { tint: STEEL });
  for (const s of SIDES) {
    b.beam('metal', s * (W + 1), 0, 0, s * (W - 7), H, 0, 7, { depth: L * 1.7, tint: 0x8d99a2 });
    b.box('coolGlow', s * (W - 3), H * 0.8, 0, 1.4, 2.4, L * 1.2, { ...SMALL, glow: 1.2 });
    b.cyl('metalDark', s * W * 0.42, H + 4, 0, 13, 15);
    b.add('allyGlow', b.U.cyl, s * W * 0.42, H + 14, 0, 27.5, 2.4, 27.5, SMALL);
  }
  b.box('metalDark', 0, 2, L - 3, 24, H * 0.72, 3, { ...SMALL, tint: DARK });
  b.box('allyGlow', 0, H * 0.78, L - 2, 16, 2, 2, SMALL);
  b.beam('metalDark', W * 0.7, H, -L * 0.7, W * 0.7, H + 60, -L * 0.7, 2);
  b.add('metalLight', b.U.dome, -W * 0.72, H + 12, -L * 0.6, 24, 9, 24, { rz: 0.9 });
  b.blink(W * 0.7, H + 61, -L * 0.7, 2.4);
}

/** Supply lockers: steel boxes with a lit seam, set down in a row. */
export function locker(b, { W, D: L, H }) {
  const tint = pick(b, [0xb9c0c4, 0x8d99a2, 0xc08a3a]);
  b.box('metal', 0, 0, 0, W * 1.9, H, L * 1.9, { tint });
  b.box('metalDark', 0, H * 0.62, 0, W * 1.94, 1.6, L * 1.94, SMALL);
  b.box('coolGlow', W * 0.96, H * 0.4, 0, 0.8, 1.6, L, { ...SMALL, glow: 1.4 });
  if (chance(b, 0.6)) b.box('metal', range(b, -3, 3), H, range(b, -3, 3), W * 1.3, H * 0.6, L * 1.4, { ry: range(b, -0.2, 0.2), tint: 0x9aa6b0 });
}

/** A lamp of the post: a slender mast bent over at the top, cold light; +X the way it leans. */
export const doorlight = {
  name: 'doorlight', lod: 'tree', cast: true, variant: () => 'v0',
  model: (b) => {
    b.box('metalDark', 0, -4, 0, 12, 8, 12);
    b.beam('metal', 0, 0, 0, 0, 74, 0, 4, { tint: 0x9aa6b0 });
    b.beam('metal', 0, 73, 0, 22, 84, 0, 3.4, { tint: 0x9aa6b0 });
    b.box('metalDark', 24, 82, 0, 20, 3, 9);
  },
  extras(b) {
    b.box('coolGlow', 24, 81, 0, 17, 1.2, 7, { cast: false, glow: 2.6 });
    b.halo(24, 80, 0, 46, 0xd8e8ff, 0.5);
    b.light(30, 60, 0, 0xd8e8ff, 1.1, 1.3);
    b.coneTo(24, 80, 0, 36, 0, 0, 46);
  },
};
