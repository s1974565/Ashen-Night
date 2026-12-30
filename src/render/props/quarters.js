// What stands in the settlement of the wall crews (QUARTERS, sim/worldgen/quarters.js): crew quarters of stacked cabins, a canteen, a small school, a laundry, tents, a bay in which a
// machine hangs for repair, pallets of shells; bus stops with the board of the shifts, horns on masts, swings, washing on lines, vegetable beds. Front +X.
import { HALF_PI, chance, door, flatRoof, lattice, pane, paneRows, pick, range } from './parts.js';

const SIDES = [-1, 1], WARM = 0xffc27a, COLD = 0xd8ecff, STEEL = 0x4b545c;
const CABIN = [0xf0efe6, 0xf0efe6, 0xdfe2dc, 0x9fc0c6, 0xe0a458], CLOTHES = [0xb8c4c8, 0x8a4a3a, 0x3a5a78, 0xd8cdb0, 0x5a6a4a, 0xc89a48];

/** Four storeys of cabins as they came off the lorry, galleries with rails before their doors, stairs at one end, a number on the gable. */
function quarters(b, { W, D, H, damage, rnd }) {
  const storeys = 4, F = H / (storeys + 0.3), n = Math.max(3, Math.round((D * 2) / 34)), w = (D * 2) / n, back = -W * 0.3, deep = W * 1.4;
  b.box('concreteDark', 0, -10, 0, W * 2, 13, D * 2 + 4);
  for (let f = 0; f < storeys; f++) {
    const y = 3 + f * F;
    for (let i = 0; i < n; i++) {
      const z = -D + (i + 0.5) * w;
      b.box('metal', back, y, z, deep, F - 2.4, w - 1.6, { tint: pick(b, CABIN) });
      door(b, back + deep / 2 + 0.2, z - w * 0.24, HALF_PI, 1, 0, { y, w: 8.5, h: 19, lamp: false, tint: 0x4a5a60 });
      pane(b, back + deep / 2 + 0.2, y + 8, z + w * 0.16, 12, 10, HALF_PI, 1, 0, { frameTint: 0x59636a, ...(!damage && chance(b, 0.4) && { surf: 'warmGlow', glow: range(b, 0.7, 1.4) }) });
      pane(b, back - deep / 2 - 0.2, y + 8, z, 17, 11, -HALF_PI, -1, 0, { frameTint: 0x59636a, ...(!damage && chance(b, 0.45) && { surf: 'warmGlow', glow: range(b, 0.7, 1.5) }) });
      if (f && !damage && chance(b, 0.3)) b.box('canvas', W - 1.5, y + 2, z, 1.4, 9, 11, { tint: pick(b, CLOTHES), cast: false }); // hung over the rail
    }
    b.box('metalDark', back, y + F - 2.4, 0, deep + 2, 2.4, D * 2 + 2, { tint: STEEL });
    if (!f) continue;
    b.box('metalDark', W * 0.7, y - 1.4, 0, W * 0.62, 1.6, D * 2, { tint: STEEL });
    for (const h of [5, 10]) b.beam('metalLight', W, y + h, -D, W, y + h, D, 0.9, { cast: false });
    for (let z = -D; z <= D + 1; z += w) b.beam('metalLight', W, 0, z, W, y + 10, z, 1.4);
  }
  for (let f = 0; f < storeys - 1; f++) b.beam('metalDark', W * 0.7, 3 + f * F, (f % 2 ? -1 : 1) * (D - 34) - 20, W * 0.7, 3 + (f + 1) * F, (f % 2 ? -1 : 1) * (D - 34) + 20, 2, { depth: 13 });
  const top = 3 + storeys * F;
  b.box('roofMetal', back, top, 0, deep + 8, 2.6, D * 2 + 8, { tint: 0x5b666c });
  for (const z of [-0.6, 0.1, 0.65]) b.cyl('metalLight', back, top + 2, z * D, 7, 12, { tint: 0xb8c0c2 });
  for (const s of SIDES) {
    b.box('paint', back, top - F * 1.9, s * (D + 0.4), 24, 24, 0.8, { tint: 0x1f6f78, cast: false });
    b.box('paint', back - 4 + (rnd.next() * 6), top - F * 1.9 + 5, s * (D + 0.9), 4, 14, 0.6, { tint: 0xf4f4ee, cast: false });
  }
  if (damage) return;
  for (const z of [-0.66, 0, 0.66]) b.lamp(W * 0.55, F, z * D, 3.6, { color: WARM, intensity: 0.8, distance: 0.9, light: z === 0 });
  for (let f = 1; f < storeys; f++) for (const z of [-0.5, 0.5]) b.box('warmGlow', W * 0.45, 3 + (f + 1) * F - 4, z * D, 2, 1.2, 9, { glow: 1.6, cast: false });
}

/** The canteen: a long low hall, glass all along the front, tables under an awning, steam from the kitchen. */
function mess(b, { W, D, H, damage }) {
  const h = H * 0.62;
  b.box('concreteDark', 0, -8, 0, W * 2 + 4, 11, D * 2 + 4);
  b.box('panel', -4, 3, 0, W * 2 - 8, h, D * 2, { tint: 0xc8c2b2 });
  b.add('roofMetal', b.U.gable, -4, h + 3 + (H - h) * 0.42, 0, D * 2 + 10, (H - h) * 0.84, W * 2 + 4, { ry: HALF_PI, tint: 0x8a4a34 });
  for (let z = -D + 18; z < D - 8; z += 26) b.box(damage ? 'glass' : 'warmGlow', W - 7.6, 9, z, 1, 18, 21, { glow: 1.3, cast: false });
  paneRows(b, W - 4, D, 1, 30, { only: [-2, 1, -1], sill: 12, h: 13, w: 14, spacing: 30 });
  b.box('canvas', W + 14, h - 8, 0, 34, 1.4, D * 1.7, { rz: -0.12, tint: 0xa8763a });
  for (const s of [-1, 0, 1]) b.beam('metalLight', W + 30, 0, s * D * 0.82, W + 30, h - 10, s * D * 0.82, 1.6);
  for (const s of [-0.66, -0.33, 0, 0.33, 0.66]) {
    b.box('wood', W + 16, 7, s * D, 22, 1.4, 11, { tint: 0x9a7a54 });
    for (const e of SIDES) b.box('wood', W + 16, 3.6, s * D + e * 9, 22, 1.2, 4, { tint: 0x8a6a48 });
  }
  b.box('paint', W - 5, h + 2, 0, 2, 13, D * 0.7, { tint: 0x7a3a26, cast: false });
  if (damage) return;
  b.box('warmGlow', W - 3.4, h + 6, 0, 1, 4, D * 0.52, { glow: 2, cast: false });
  for (const s of [-0.5, 0.5]) b.lamp(W + 16, h - 12, s * D, 5, { color: WARM, intensity: 1.2, distance: 1.3 });
  b.smoke(-W * 0.5, H + 4, D * 0.5, 9, 0.3);
}

/** Two rooms and a corridor for the children: bright panels, a bell under a little roof. */
function school(b, { W, D, H }) {
  const h = H * 0.72;
  b.box('concreteDark', 0, -8, 0, W * 2 + 4, 11, D * 2 + 4);
  b.box('plaster', 0, 3, 0, W * 2, h, D * 2, { tint: 0xe2d6b4 });
  for (let i = 0, z = -D + 20; z < D - 10; z += 40, i++) b.box('paint', W + 0.6, 3, z, 1, h, 13, { tint: [0xc85a3a, 0x3a7a8a, 0xd8a83a, 0x5a8a4a][i % 4], cast: false });
  paneRows(b, W, D, 1, 30, { sill: 13, h: 15, w: 17, spacing: 40, door: true });
  door(b, W, 0, HALF_PI, 1, 0, { y: 3, w: 16, h: 24 });
  b.add('roofMetal', b.U.gable, 0, h + 3 + (H - h) / 2, 0, D * 2 + 10, H - h, W * 2 + 10, { ry: HALF_PI, tint: 0x3f6a70 });
  for (const s of SIDES) b.beam('wood', 0, H, s * 8, 0, H + 18, s * 8, 2);
  b.add('roofMetal', b.U.pyramid, 0, H + 23, 0, 24, 11, 24, { tint: 0x3f6a70 });
  b.cyl('metalLight', 0, H + 8, 0, 4, 7, { tint: 0xc8a850 });
}

function laundry(b, { W, D, H, damage }) {
  b.box('concreteDark', 0, -8, 0, W * 2 + 2, 11, D * 2 + 2);
  b.box('brick', 0, 3, 0, W * 2, H - 6, D * 2, { tint: 0xbf9f86 });
  flatRoof(b, W, D, H - 3, { units: 2, parapet: 3 });
  for (const s of [-0.55, 0, 0.55]) b.box(damage ? 'glass' : 'coolGlow', W + 0.6, 7, s * D, 1, 19, D * 0.42, { glow: 0.8, cast: false });
  for (const s of [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7]) b.add('metalLight', b.U.torus, W + 1.6, 13, s * D, 9, 9, 4, { ry: HALF_PI, cast: false });
  b.box('paint', W + 1, H - 12, 0, 1.2, 7, D * 1.2, { tint: 0x2f6f8a, cast: false });
  if (!damage) b.smoke(-W * 0.4, H + 4, 0, 8, 0.25);
}

/** A tent for whoever came last, a lamp in it. */
function tent(b, { W, D, H }) {
  const tint = pick(b, [0x8a8f72, 0x9a9478, 0x7c8468]);
  b.add('canvas', b.U.gable, 0, H * 0.62, 0, D * 2, H * 0.76, W * 2, { ry: HALF_PI, tint });
  b.box('canvas', 0, 0, 0, W * 2 - 2, H * 0.3, D * 2 - 3, { tint });
  b.box('warmGlow', W - 0.4, 0, 0, 1, H * 0.6, 9, { glow: 0.8, cast: false });
  for (const s of SIDES) for (const e of SIDES) b.beam('timber', e * W * 0.8, H * 0.4, s * D, e * (W * 0.8), 0, s * (D + 13), 0.6, { cast: false });
  b.light(W + 10, 14, 0, WARM, 0.6, 0.7);
}

/** A bay between two frames: a machine without its armour hangs in chains, plates and an arm lie beside it, somebody has left the lamps on. */
function repair(b, { W, D, H, damage }) {
  b.box('concrete', 0, -8, 0, W * 2 + 8, 11, D * 2 + 8, { tint: 0x8f8c84 });
  for (const s of SIDES) for (const e of SIDES) lattice2(b, e * W * 0.86, s * D * 0.86, H);
  for (const e of SIDES) b.box('metalDark', e * W * 0.86, H - 9, 0, 7, 9, D * 1.86, { tint: 0xb08a34 });
  for (const s of [-0.86, 0, 0.86]) b.box('metalDark', 0, H - 3, s * D, W * 1.9, 5, 6, { tint: 0xb08a34 });
  b.box('hazard', W * 0.86 + 4, H - 8, 0, 0.8, 6, D * 1.6, { cast: false });
  const hull = 0x59634c, y = 40;
  for (const s of SIDES) {
    b.beam('metalLight', 0, H - 8, s * 12, 0, y + 34, s * 12, 1.1, { cast: false });
    b.box('metalDark', 0, y - 15, s * 11, 15, 16, 10);
    b.beam('metal', 0, y - 10, s * 12, 8, 20, s * 13, 8, { tint: hull });
    b.beam('metalDark', 8, 20, s * 13, -3, 6, s * 13, 6.4);
    b.box('metal', 4, 3, s * 13, 24, 5, 13, { tint: hull });
  }
  b.box('metal', 0, y, 0, 27, 28, 36, { tint: hull });
  b.box('metalDark', 12, y + 12, 0, 9, 13, 22, { tint: 0x30363a });
  b.box('coolGlow', 16.8, y + 17, 0, 0.8, 3, 15, { glow: damage ? 0.1 : 1.4, cast: false });
  b.box('metal', -2, y + 28, 0, 22, 6, 28, { tint: 0x6a7458 });
  b.beam('metal', 0, y + 22, -25, 6, y - 2, -29, 9, { tint: hull });
  b.box('metalDark', 14, y - 8, -29, 34, 9, 9);
  b.box('metal', W * 0.4, 3, D * 0.62, 34, 11, 14, { ry: 0.5, tint: hull }); // the other arm
  b.box('metal', -W * 0.45, 3, D * 0.6, 20, 24, 3, { rz: 0.25, tint: 0x6a7458 });
  b.box('metalLight', -W * 0.5, 3, -D * 0.62, 20, 16, 26, { tint: 0x9a3a2a });
  b.box('metalDark', W * 0.3, 3, -D * 0.66, 12, 13, 18);
  if (damage) return;
  for (const s of SIDES) b.lamp(W * 0.7, H - 12, s * D * 0.5, 6, { color: COLD, intensity: 1.5, distance: 1.4, haloScale: 5 });
  b.coneTo(W * 0.7, H - 12, D * 0.5, 0, 4, 6, 34);
  b.coneTo(W * 0.7, H - 12, -D * 0.5, 0, 4, -6, 34);
  b.spark(7, y + 8, 20);
  b.halo(9, y + 8, 21, 22, 0xbfe0ff, 0.8);
}

const lattice2 = (b, x, z, h) => b.sub(x, 0, z, 0, () => lattice(b, 'metalDark', 6, 5, 0, h, 5, 1.6, { tint: 0xb08a34 }));

const BUILDINGS = { quarters, mess, school, laundry, tent, repair };
/** The model of a building's style that belongs here, if it does. */
export const quartersBuilding = (style) => BUILDINGS[style];

/** Shells for the great guns, standing on a pallet. */
export function shells(b, { W, D, H }) {
  b.box('timber', 0, 0, 0, W * 2, 3, D * 2, { tint: 0x9a7a54 });
  const nx = 3, nz = 2;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = (i - 1) * W * 0.6, z = (j - 0.5) * D * 0.9;
    b.cyl('metal', x, 3, z, 4.4, H * 0.66, { tint: 0x4f5a4a });
    b.cyl('metalLight', x, 3 + H * 0.12, z, 4.7, 1.6, { tint: 0xc8a040, cast: false });
    b.add('metal', b.U.pyramid, x, 3 + H * 0.8, z, 7.6, H * 0.3, 7.6, { tint: pick(b, [0xb8862c, 0x8a3a28]) });
  }
}

// ---------- decor ----------

const kind = (name, make, extras, lod = 'small') => ({ name, lod, cast: true, variant: (k) => `v${Math.floor(k.rnd.next() * 3)}`, model: make, ...(extras && { extras }) });

/** A shelter with a bench, and beside it the lit board that says who comes and who goes. The road lies toward +X. */
const busstop = kind('busstop', (b) => {
  for (const z of [-34, 34]) b.beam('metalLight', -9, 0, z, -9, 35, z, 2);
  for (const y of [10, 16]) b.beam('metalLight', -9, y, -34, -9, y, 34, 0.8, { cast: false });
  b.box('roofMetal', 0, 35, 0, 26, 1.6, 76, { rz: 0.06, tint: 0x4d6a72 });
  b.box('wood', -5, 6, 0, 7, 1.4, 54, { tint: 0x8a6a4a });
  for (const z of [-22, 22]) b.box('metalDark', -5, 0, z, 5, 6, 2);
  b.box('coolGlow', 0, 33.8, 0, 2, 1, 66, { glow: 1.4, cast: false });
  b.beam('metalDark', 0, 0, 56, 0, 50, 56, 2.4);
  b.box('metalDark', 0, 34, 56, 3, 19, 24);
  for (const s of SIDES) for (let i = 0; i < 4; i++) {
    b.box('allyGlow', s * 1.9, 36.5 + i * 3.8, 56 - s * 5, 0.4, 1.7, 8, { glow: 0.8, cast: false });
    b.box('warmGlow', s * 1.9, 36.5 + i * 3.8, 56 + s * (6 - (i % 3)), 0.4, 1.7, 8 - (i % 3) * 2, { glow: 1.2, cast: false });
  }
}, (b) => {
  b.light(20, 30, 0, COLD, 1.5, 1.6);
  b.halo(0, 33, 0, 50, COLD, 0.3);
}, 'lamp');

/** What is left of one: the roof on the ground at one end, the board on its face, no light. */
const stopwreck = kind('stopwreck', (b) => {
  b.beam('metalLight', -9, 0, 34, -11, 33, 32, 2);
  b.beam('metalLight', -9, 0, -34, -2, 14, -44, 2);
  b.box('roofMetal', 0, 16, 0, 26, 1.6, 78, { rx: -0.44, rz: 0.1, tint: 0x3a4448 });
  b.box('wood', -3, 1, -8, 7, 1.4, 40, { ry: 0.3, rz: 0.2, tint: 0x4a3a2c });
  b.beam('metalDark', 0, 0, 56, 9, 21, 60, 2.4);
  b.box('metalDark', 24, 1, 62, 19, 3, 24, { ry: 0.5, rz: 0.08 });
  for (let i = 0; i < 5; i++) b.add('rubble', pick(b, b.chips), range(b, -16, 22), 1, range(b, -44, 44), range(b, 5, 11), range(b, 3, 6), range(b, 5, 9), { ry: range(b, 0, 6) });
}, null, 'lamp');

/** A case that somebody let go of, one of them open, with what was in it. */
const luggage = kind('luggage', (b) => {
  const tint = pick(b, [0x5a3a2a, 0x2f4a5a, 0x6a5a3a, 0x7a2f2a]);
  if (chance(b, 0.4)) {
    for (const s of SIDES) b.box('paint', s * 4.6, 0, 0, 8.6, 1.6, 12, { tint, rz: s * 0.08 });
    for (let i = 0; i < 4; i++) b.box('canvas', range(b, -9, 9), 1, range(b, -10, 10), range(b, 5, 9), 0.7, range(b, 4, 8), { ry: range(b, 0, 3), tint: pick(b, CLOTHES), cast: false });
    return;
  }
  b.box('paint', 0, 0, 0, 11, 4.4, 7.6, { tint, ry: range(b, -0.4, 0.4) });
  b.box('metalDark', 0, 1.6, 0, 11.4, 0.7, 8, { cast: false });
  if (chance(b, 0.5)) b.box('canvas', 9, 0, 6, 8, 6, 7, { ry: 0.7, tint: pick(b, CLOTHES) });
});

/** Four horns on a mast. */
const speaker = kind('speaker', (b) => {
  b.cyl('metalDark', 0, 0, 0, 2, 98);
  b.box('metalDark', 0, 0, 0, 10, 12, 10, { tint: STEEL });
  for (let i = 0; i < 4; i++) b.sub(0, 86 + (i % 2) * 5, 0, i * HALF_PI, () => b.add('metalLight', b.U.pyramid, 8, 0, 0, 13, 15, 13, { rz: HALF_PI, tint: 0xc8ccc4 }));
}, (b, k) => b.blink(0, 100 * k.s, 0, 2.4), 'lamp');

const laundryLine = kind('laundry', (b) => {
  for (const z of [-44, 44]) {
    b.beam('timber', 0, 0, z, 0, 25, z, 2);
    b.beam('timber', -10, 24, z, 10, 24, z, 1.6);
  }
  for (const x of [-9, 9]) {
    b.beam('metalLight', x, 24, -44, x, 24, 44, 0.4, { cast: false });
    for (let z = -36; z < 38; z += range(b, 10, 17)) {
      const h = range(b, 9, 16);
      b.box('canvas', x, 24 - h, z, 0.6, h, range(b, 7, 12), { tint: pick(b, CLOTHES), rx: range(b, -0.05, 0.05) });
    }
  }
});

/** Swings, a slide and a little roundabout. */
const swings = kind('swings', (b) => {
  const red = 0xc8482e, blue = 0x2f6f9a, yellow = 0xd8a830;
  for (const z of [-58, -6]) for (const x of [-13, 13]) b.beam('paint', x, 0, z, 0, 34, z, 2.2, { tint: red });
  b.beam('paint', 0, 34, -58, 0, 34, -6, 2.4, { tint: red });
  for (const [z, lean] of [[-46, 2], [-32, -4], [-18, 7]]) {
    for (const s of [-3.4, 3.4]) b.beam('metalLight', 0, 34, z + s, lean, 8, z + s, 0.6, { cast: false });
    b.box('wood', lean, 7, z, 5, 1.2, 9, { tint: 0x5a4632 });
  }
  b.box('paint', -20, 0, 34, 18, 30, 18, { tint: blue });
  b.beam('paint', -12, 29, 34, 34, 3, 34, 3, { depth: 14, tint: yellow });
  b.add('roofMetal', b.U.pyramid, -20, 42, 34, 26, 14, 26, { tint: red });
  b.cyl('paint', 34, 3, 78, 17, 2.4, { tint: yellow });
  for (let i = 0; i < 4; i++) b.beam('metalLight', 34 + Math.cos(i * HALF_PI) * 13, 5, 78 + Math.sin(i * HALF_PI) * 13, 34, 17, 78, 1);
}, null, 'lamp');

/** A bed of cabbages between boards. */
const bed = kind('bed', (b) => {
  b.box('timber', 0, 0, 0, 46, 5, 17, { tint: 0x7a5f42 });
  b.box('soil', 0, 4.6, 0, 43, 1.2, 14);
  for (let x = -18; x <= 18; x += 9) for (const z of [-3.6, 3.6]) if (chance(b, 0.86)) b.add('foliage', pick(b, b.U.blobs), x, 7.4, z, 7, 5, 6.4, { tint: pick(b, [0x8aa868, 0x6f9458, 0xa8b070]), cast: false });
});

export const QUARTERS_DECOR = { busstop, speaker, laundry: laundryLine, swings, bed, stopwreck, luggage };
