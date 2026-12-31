import * as swatch from '../../theme/materials.ts';
import type { Builder } from './builder.ts';
import type { ObstacleShape, DecorShape } from './place.ts';
// What stands in the settlement of the wall crews (QUARTERS, sim/worldgen/quarters.ts): crew quarters of stacked cabins, a canteen, a small school, a laundry, tents, a bay in which a
// machine hangs for repair, pallets of shells; bus stops with the board of the shifts, horns on masts, swings, washing on lines, vegetable beds. Front +X.
import { HALF_PI, chance, door, flatRoof, lattice, pane, paneRows, pick, range } from './parts.ts';

const SIDES = [-1, 1], WARM = swatch.amber854, COLD = swatch.denim934, STEEL = swatch.slate441;
const CABIN = [swatch.stone950, swatch.stone950, swatch.moss909, swatch.sea785, swatch.amber761], CLOTHES = [swatch.steel812, swatch.flame486, swatch.denim456, swatch.sand850, swatch.sage502, swatch.amber715];

/** Four storeys of cabins as they came off the lorry, galleries with rails before their doors, stairs at one end, a number on the gable. */
function quarters(builder: Builder, { W: halfWidth, D: halfDepth, H: height, damage, rnd }: ObstacleShape) {
  const storeys = 4, floorHeight = height / (storeys + 0.3), count = Math.max(3, Math.round((halfDepth * 2) / 34)), width = (halfDepth * 2) / count, back = -halfWidth * 0.3, deep = halfWidth * 1.4;
  builder.box('concreteDark', 0, -10, 0, halfWidth * 2, 13, halfDepth * 2 + 4);
  for (let floor = 0; floor < storeys; floor++) {
    const posY = 3 + floor * floorHeight;
    for (let index = 0; index < count; index++) {
      const posZ = -halfDepth + (index + 0.5) * width;
      builder.box('metal', back, posY, posZ, deep, floorHeight - 2.4, width - 1.6, { tint: pick(builder, CABIN) });
      door(builder, back + deep / 2 + 0.2, posZ - width * 0.24, HALF_PI, 1, 0, { y: posY, w: 8.5, h: 19, lamp: false, tint: swatch.steel456 });
      pane(
        builder, back + deep / 2 + 0.2, posY + 8, posZ + width * 0.16, 12, 10, HALF_PI, 1, 0,
        { frameTint: swatch.steel494, ...(!damage && chance(builder, 0.4) && { surf: 'warmGlow', glow: range(builder, 0.7, 1.4) }) }
      );
      pane(
        builder, back - deep / 2 - 0.2, posY + 8, posZ, 17, 11, -HALF_PI, -1, 0,
        { frameTint: swatch.steel494, ...(!damage && chance(builder, 0.45) && { surf: 'warmGlow', glow: range(builder, 0.7, 1.5) }) }
      );
      if (floor && !damage && chance(builder, 0.3)) builder.box('canvas', halfWidth - 1.5, posY + 2, posZ, 1.4, 9, 11, { tint: pick(builder, CLOTHES), cast: false }); // hung over the rail
    }
    builder.box('metalDark', back, posY + floorHeight - 2.4, 0, deep + 2, 2.4, halfDepth * 2 + 2, { tint: STEEL });
    if (!floor) continue;
    builder.box('metalDark', halfWidth * 0.7, posY - 1.4, 0, halfWidth * 0.62, 1.6, halfDepth * 2, { tint: STEEL });
    for (const localHeight of [5, 10]) builder.beam('metalLight', halfWidth, posY + localHeight, -halfDepth, halfWidth, posY + localHeight, halfDepth, 0.9, { cast: false });
    for (let posZ = -halfDepth; posZ <= halfDepth + 1; posZ += width) builder.beam('metalLight', halfWidth, 0, posZ, halfWidth, posY + 10, posZ, 1.4);
  }
  for (let floor = 0; floor < storeys - 1; floor++) builder.beam(
    'metalDark', halfWidth * 0.7, 3 + floor * floorHeight, (floor % 2 ? -1 : 1) * (halfDepth - 34) - 20,
    halfWidth * 0.7, 3 + (floor + 1) * floorHeight, (floor % 2 ? -1 : 1) * (halfDepth - 34) + 20, 2,
    { depth: 13 }
  );
  const top = 3 + storeys * floorHeight;
  builder.box('roofMetal', back, top, 0, deep + 8, 2.6, halfDepth * 2 + 8, { tint: swatch.steel503 });
  for (const posZ of [-0.6, 0.1, 0.65]) builder.cyl('metalLight', back, top + 2, posZ * halfDepth, 7, 12, { tint: swatch.steel802 });
  for (const side of SIDES) {
    builder.box('paint', back, top - floorHeight * 1.9, side * (halfDepth + 0.4), 24, 24, 0.8, { tint: swatch.sea499, cast: false });
    builder.box('paint', back - 4 + (rnd.next() * 6), top - floorHeight * 1.9 + 5, side * (halfDepth + 0.9), 4, 14, 0.6, { tint: swatch.gray966, cast: false });
  }
  if (damage) return;
  for (const posZ of [-0.66, 0, 0.66]) builder.lamp(halfWidth * 0.55, floorHeight, posZ * halfDepth, 3.6, { color: WARM, intensity: 0.8, distance: 0.9, light: posZ === 0 });
  for (let floor = 1; floor < storeys; floor++) for (const posZ of [-0.5, 0.5]) builder.box(
    'warmGlow', halfWidth * 0.45, 3 + (floor + 1) * floorHeight - 4, posZ * halfDepth, 2, 1.2, 9,
    { glow: 1.6, cast: false }
  );
}

/** The canteen: a long low hall, glass all along the front, tables under an awning, steam from the kitchen. */
function mess(builder: Builder, { W: halfWidth, D: halfDepth, H: height, damage }: ObstacleShape) {
  const localHeight = height * 0.62;
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 4, 11, halfDepth * 2 + 4);
  builder.box('panel', -4, 3, 0, halfWidth * 2 - 8, localHeight, halfDepth * 2, { tint: swatch.stone815 });
  builder.add(
    'roofMetal', builder.U.gable, -4, localHeight + 3 + (height - localHeight) * 0.42, 0, halfDepth * 2 + 10,
    (height - localHeight) * 0.84, halfWidth * 2 + 4, { ry: HALF_PI, tint: swatch.flame483 }
  );
  for (let posZ = -halfDepth + 18; posZ < halfDepth - 8; posZ += 26) builder.box(damage ? 'glass' : 'warmGlow', halfWidth - 7.6, 9, posZ, 1, 18, 21, { glow: 1.3, cast: false });
  paneRows(builder, halfWidth - 4, halfDepth, 1, 30, { only: [-2, 1, -1], sill: 12, h: 13, w: 14, spacing: 30 });
  builder.box('canvas', halfWidth + 14, localHeight - 8, 0, 34, 1.4, halfDepth * 1.7, { rz: -0.12, tint: swatch.amber605 });
  for (const side of [-1, 0, 1]) builder.beam('metalLight', halfWidth + 30, 0, side * halfDepth * 0.82, halfWidth + 30, localHeight - 10, side * halfDepth * 0.82, 1.6);
  for (const side of [-0.66, -0.33, 0, 0.33, 0.66]) {
    builder.box('wood', halfWidth + 16, 7, side * halfDepth, 22, 1.4, 11, { tint: swatch.umber601 });
    for (const entry of SIDES) builder.box('wood', halfWidth + 16, 3.6, side * halfDepth + entry * 9, 22, 1.2, 4, { tint: swatch.umber548 });
  }
  builder.box('paint', halfWidth - 5, localHeight + 2, 0, 2, 13, halfDepth * 0.7, { tint: swatch.flame428, cast: false });
  if (damage) return;
  builder.box('warmGlow', halfWidth - 3.4, localHeight + 6, 0, 1, 4, halfDepth * 0.52, { glow: 2, cast: false });
  for (const side of [-0.5, 0.5]) builder.lamp(halfWidth + 16, localHeight - 12, side * halfDepth, 5, { color: WARM, intensity: 1.2, distance: 1.3 });
  builder.smoke(-halfWidth * 0.5, height + 4, halfDepth * 0.5, 9, 0.3);
}

/** Two rooms and a corridor for the children: bright panels, a bell under a little roof. */
function school(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const localHeight = height * 0.72;
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 4, 11, halfDepth * 2 + 4);
  builder.box('plaster', 0, 3, 0, halfWidth * 2, localHeight, halfDepth * 2, { tint: swatch.sand877 });
  for (let index = 0, posZ = -halfDepth + 20; posZ < halfDepth - 10; posZ += 40, index++) builder.box(
    'paint', halfWidth + 0.6, 3, posZ, 1, localHeight, 13,
    { tint: [swatch.flame600, swatch.mist544, swatch.amber757, swatch.lime583][index % 4], cast: false }
  );
  paneRows(builder, halfWidth, halfDepth, 1, 30, { sill: 13, h: 15, w: 17, spacing: 40, door: true });
  door(builder, halfWidth, 0, HALF_PI, 1, 0, { y: 3, w: 16, h: 24 });
  builder.add(
    'roofMetal', builder.U.gable, 0, localHeight + 3 + (height - localHeight) / 2, 0, halfDepth * 2 + 10,
    height - localHeight, halfWidth * 2 + 10, { ry: HALF_PI, tint: swatch.sea495 }
  );
  for (const side of SIDES) builder.beam('wood', 0, height, side * 8, 0, height + 18, side * 8, 2);
  builder.add('roofMetal', builder.U.pyramid, 0, height + 23, 0, 24, 11, 24, { tint: swatch.sea495 });
  builder.cyl('metalLight', 0, height + 8, 0, 4, 7, { tint: swatch.gold743 });
}

function laundry(builder: Builder, { W: halfWidth, D: halfDepth, H: height, damage }: ObstacleShape) {
  builder.box('concreteDark', 0, -8, 0, halfWidth * 2 + 2, 11, halfDepth * 2 + 2);
  builder.box('brick', 0, 3, 0, halfWidth * 2, height - 6, halfDepth * 2, { tint: swatch.umber725 });
  flatRoof(builder, halfWidth, halfDepth, height - 3, { units: 2, parapet: 3 });
  for (const side of [-0.55, 0, 0.55]) builder.box(damage ? 'glass' : 'coolGlow', halfWidth + 0.6, 7, side * halfDepth, 1, 19, halfDepth * 0.42, { glow: 0.8, cast: false });
  for (const side of [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7]) builder.add('metalLight', builder.U.torus, halfWidth + 1.6, 13, side * halfDepth, 9, 9, 4, { ry: HALF_PI, cast: false });
  builder.box('paint', halfWidth + 1, height - 12, 0, 1.2, 7, halfDepth * 1.2, { tint: swatch.mist512, cast: false });
  if (!damage) builder.smoke(-halfWidth * 0.4, height + 4, 0, 8, 0.25);
}

/** A tent for whoever came last, a lamp in it. */
function tent(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  const tint = pick(builder, [swatch.khaki638, swatch.sand664, swatch.sage599]);
  builder.add('canvas', builder.U.gable, 0, height * 0.62, 0, halfDepth * 2, height * 0.76, halfWidth * 2, { ry: HALF_PI, tint });
  builder.box('canvas', 0, 0, 0, halfWidth * 2 - 2, height * 0.3, halfDepth * 2 - 3, { tint });
  builder.box('warmGlow', halfWidth - 0.4, 0, 0, 1, height * 0.6, 9, { glow: 0.8, cast: false });
  for (const side of SIDES) for (const entry of SIDES) builder.beam(
    'timber', entry * halfWidth * 0.8, height * 0.4, side * halfDepth, entry * (halfWidth * 0.8), 0,
    side * (halfDepth + 13), 0.6, { cast: false }
  );
  builder.light(halfWidth + 10, 14, 0, WARM, 0.6, 0.7);
}

/** A bay between two frames: a machine without its armour hangs in chains, plates and an arm lie beside it, somebody has left the lamps on. */
function repair(builder: Builder, { W: halfWidth, D: halfDepth, H: height, damage }: ObstacleShape) {
  builder.box('concrete', 0, -8, 0, halfWidth * 2 + 8, 11, halfDepth * 2 + 8, { tint: swatch.stone640 });
  for (const side of SIDES) for (const entry of SIDES) lattice2(builder, entry * halfWidth * 0.86, side * halfDepth * 0.86, height);
  for (const entry of SIDES) builder.box('metalDark', entry * halfWidth * 0.86, height - 9, 0, 7, 9, halfDepth * 1.86, { tint: swatch.amber654 });
  for (const side of [-0.86, 0, 0.86]) builder.box('metalDark', 0, height - 3, side * halfDepth, halfWidth * 1.9, 5, 6, { tint: swatch.amber654 });
  builder.box('hazard', halfWidth * 0.86 + 4, height - 8, 0, 0.8, 6, halfDepth * 1.6, { cast: false });
  const hull = swatch.sage484, posY = 40;
  for (const side of SIDES) {
    builder.beam('metalLight', 0, height - 8, side * 12, 0, posY + 34, side * 12, 1.1, { cast: false });
    builder.box('metalDark', 0, posY - 15, side * 11, 15, 16, 10);
    builder.beam('metal', 0, posY - 10, side * 12, 8, 20, side * 13, 8, { tint: hull });
    builder.beam('metalDark', 8, 20, side * 13, -3, 6, side * 13, 6.4);
    builder.box('metal', 4, 3, side * 13, 24, 5, 13, { tint: hull });
  }
  builder.box('metal', 0, posY, 0, 27, 28, 36, { tint: hull });
  builder.box('metalDark', 12, posY + 12, 0, 9, 13, 22, { tint: swatch.steel329 });
  builder.box(damage ? 'glass' : 'coolGlow', 16.8, posY + 17, 0, 0.8, 3, 15, { glow: 1.4, cast: false });
  builder.box('metal', -2, posY + 28, 0, 22, 6, 28, { tint: swatch.sage543 });
  builder.beam('metal', 0, posY + 22, -25, 6, posY - 2, -29, 9, { tint: hull });
  builder.box('metalDark', 14, posY - 8, -29, 34, 9, 9);
  builder.box('metal', halfWidth * 0.4, 3, halfDepth * 0.62, 34, 11, 14, { ry: 0.5, tint: hull }); // the other arm
  builder.box('metal', -halfWidth * 0.45, 3, halfDepth * 0.6, 20, 24, 3, { rz: 0.25, tint: swatch.sage543 });
  builder.box('metalLight', -halfWidth * 0.5, 3, -halfDepth * 0.62, 20, 16, 26, { tint: swatch.flame481 });
  builder.box('metalDark', halfWidth * 0.3, 3, -halfDepth * 0.66, 12, 13, 18);
  if (damage) return;
  for (const side of SIDES) builder.lamp(halfWidth * 0.7, height - 12, side * halfDepth * 0.5, 6, { color: COLD, intensity: 1.5, distance: 1.4, haloScale: 5 });
  builder.coneTo(halfWidth * 0.7, height - 12, halfDepth * 0.5, 0, 4, 6, 34);
  builder.coneTo(halfWidth * 0.7, height - 12, -halfDepth * 0.5, 0, 4, -6, 34);
  builder.spark(7, posY + 8, 20);
  builder.halo(9, posY + 8, 21, 22, swatch.denim893, 0.8);
}

const lattice2 = (builder: Builder, posX: number, posZ: number, height: number) => builder.sub(posX, 0, posZ, 0, () => lattice(builder, 'metalDark', 6, 5, 0, height, 5, 1.6, { tint: swatch.amber654 }));

const BUILDINGS = { quarters, mess, school, laundry, tent, repair };
/** The model of a building's style that belongs here, if it does. */
export const quartersBuilding = (style?: string) => BUILDINGS[style as keyof typeof BUILDINGS];

/** Shells for the great guns, standing on a pallet. */
export function shells(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  builder.box('timber', 0, 0, 0, halfWidth * 2, 3, halfDepth * 2, { tint: swatch.umber601 });
  const nx = 3, nz = 2;
  for (let index = 0; index < nx; index++) for (let row = 0; row < nz; row++) {
    const posX = (index - 1) * halfWidth * 0.6, posZ = (row - 0.5) * halfDepth * 0.9;
    builder.cyl('metal', posX, 3, posZ, 4.4, height * 0.66, { tint: swatch.moss453 });
    builder.cyl('metalLight', posX, 3 + height * 0.12, posZ, 4.7, 1.6, { tint: swatch.amber725, cast: false });
    builder.add('metal', builder.U.pyramid, posX, 3 + height * 0.8, posZ, 7.6, height * 0.3, 7.6, { tint: pick(builder, [swatch.amber655, swatch.flame454]) });
  }
}

// ---------- decor ----------

const kind = (name: string, make: (builder: Builder) => void, extras?: ((builder: Builder, shape: DecorShape) => void) | null, lod = 'small') => ({
  name, lod, cast: true, variant: (decor: DecorShape) => `v${Math.floor(decor.rnd.next() * 3)}`, model: make,
  ...(extras && { extras })
});

/** A shelter with a bench, and beside it the lit board that says who comes and who goes. The road lies toward +X. */
const busstop = kind('busstop', (builder) => {
  for (const posZ of [-34, 34]) builder.beam('metalLight', -9, 0, posZ, -9, 35, posZ, 2);
  for (const posY of [10, 16]) builder.beam('metalLight', -9, posY, -34, -9, posY, 34, 0.8, { cast: false });
  builder.box('roofMetal', 0, 35, 0, 26, 1.6, 76, { rz: 0.06, tint: swatch.mist505 });
  builder.box('wood', -5, 6, 0, 7, 1.4, 54, { tint: swatch.umber549 });
  for (const posZ of [-22, 22]) builder.box('metalDark', -5, 0, posZ, 5, 6, 2);
  builder.box('coolGlow', 0, 33.8, 0, 2, 1, 66, { glow: 1.4, cast: false });
  builder.beam('metalDark', 0, 0, 56, 0, 50, 56, 2.4);
  builder.box('metalDark', 0, 34, 56, 3, 19, 24);
  for (const side of SIDES) for (let index = 0; index < 4; index++) {
    builder.box('allyGlow', side * 1.9, 36.5 + index * 3.8, 56 - side * 5, 0.4, 1.7, 8, { glow: 0.8, cast: false });
    builder.box('warmGlow', side * 1.9, 36.5 + index * 3.8, 56 + side * (6 - (index % 3)), 0.4, 1.7, 8 - (index % 3) * 2, { glow: 1.2, cast: false });
  }
}, (second) => {
  second.light(20, 30, 0, COLD, 1.5, 1.6);
  second.halo(0, 33, 0, 50, COLD, 0.3);
}, 'lamp');

/** What is left of one: the roof on the ground at one end, the board on its face, no light. */
const stopwreck = kind('stopwreck', (builder) => {
  builder.beam('metalLight', -9, 0, 34, -11, 33, 32, 2);
  builder.beam('metalLight', -9, 0, -34, -2, 14, -44, 2);
  builder.box('roofMetal', 0, 16, 0, 26, 1.6, 78, { rx: -0.44, rz: 0.1, tint: swatch.steel379 });
  builder.box('wood', -3, 1, -8, 7, 1.4, 40, { ry: 0.3, rz: 0.2, tint: swatch.umber362 });
  builder.beam('metalDark', 0, 0, 56, 9, 21, 60, 2.4);
  builder.box('metalDark', 24, 1, 62, 19, 3, 24, { ry: 0.5, rz: 0.08 });
  for (let index = 0; index < 5; index++) builder.add(
    'rubble', pick(builder, builder.chips), range(builder, -16, 22), 1, range(builder, -44, 44),
    range(builder, 5, 11), range(builder, 3, 6), range(builder, 5, 9), { ry: range(builder, 0, 6) }
  );
}, null, 'lamp');

/** A case that somebody let go of, one of them open, with what was in it. */
const luggage = kind('luggage', (builder) => {
  const tint = pick(builder, [swatch.umber383, swatch.mist395, swatch.sand475, swatch.red411]);
  if (chance(builder, 0.4)) {
    for (const side of SIDES) builder.box('paint', side * 4.6, 0, 0, 8.6, 1.6, 12, { tint, rz: side * 0.08 });
    for (let index = 0; index < 4; index++) builder.box(
      'canvas', range(builder, -9, 9), 1, range(builder, -10, 10), range(builder, 5, 9), 0.7,
      range(builder, 4, 8), { ry: range(builder, 0, 3), tint: pick(builder, CLOTHES), cast: false }
    );
    return;
  }
  builder.box('paint', 0, 0, 0, 11, 4.4, 7.6, { tint, ry: range(builder, -0.4, 0.4) });
  builder.box('metalDark', 0, 1.6, 0, 11.4, 0.7, 8, { cast: false });
  if (chance(builder, 0.5)) builder.box('canvas', 9, 0, 6, 8, 6, 7, { ry: 0.7, tint: pick(builder, CLOTHES) });
});

/** Four horns on a mast. */
const speaker = kind('speaker', (builder) => {
  builder.cyl('metalDark', 0, 0, 0, 2, 98);
  builder.box('metalDark', 0, 0, 0, 10, 12, 10, { tint: STEEL });
  for (let index = 0; index < 4; index++) builder.sub(
    0, 86 + (index % 2) * 5, 0, index * HALF_PI,
    () => builder.add('metalLight', builder.U.pyramid, 8, 0, 0, 13, 15, 13, { rz: HALF_PI, tint: swatch.moss840 })
  );
}, (second, offset) => second.blink(0, 100 * offset.s, 0, 2.4), 'lamp');

const laundryLine = kind('laundry', (builder) => {
  for (const posZ of [-44, 44]) {
    builder.beam('timber', 0, 0, posZ, 0, 25, posZ, 2);
    builder.beam('timber', -10, 24, posZ, 10, 24, posZ, 1.6);
  }
  for (const posX of [-9, 9]) {
    builder.beam('metalLight', posX, 24, -44, posX, 24, 44, 0.4, { cast: false });
    for (let posZ = -36; posZ < 38; posZ += range(builder, 10, 17)) {
      const height = range(builder, 9, 16);
      builder.box('canvas', posX, 24 - height, posZ, 0.6, height, range(builder, 7, 12), { tint: pick(builder, CLOTHES), rx: range(builder, -0.05, 0.05) });
    }
  }
});

/** Swings, a slide and a little roundabout. */
const swings = kind('swings', (builder) => {
  const red = swatch.flame574, blue = swatch.sky520, yellow = swatch.amber756;
  for (const posZ of [-58, -6]) for (const posX of [-13, 13]) builder.beam('paint', posX, 0, posZ, 0, 34, posZ, 2.2, { tint: red });
  builder.beam('paint', 0, 34, -58, 0, 34, -6, 2.4, { tint: red });
  for (const [posZ, lean] of [[-46, 2], [-32, -4], [-18, 7]]) {
    for (const side of [-3.4, 3.4]) builder.beam('metalLight', 0, 34, posZ + side, lean, 8, posZ + side, 0.6, { cast: false });
    builder.box('wood', lean, 7, posZ, 5, 1.2, 9, { tint: swatch.umber410 });
  }
  builder.box('paint', -20, 0, 34, 18, 30, 18, { tint: blue });
  builder.beam('paint', -12, 29, 34, 34, 3, 34, 3, { depth: 14, tint: yellow });
  builder.add('roofMetal', builder.U.pyramid, -20, 42, 34, 26, 14, 26, { tint: red });
  builder.cyl('paint', 34, 3, 78, 17, 2.4, { tint: yellow });
  for (let index = 0; index < 4; index++) builder.beam('metalLight', 34 + Math.cos(index * HALF_PI) * 13, 5, 78 + Math.sin(index * HALF_PI) * 13, 34, 17, 78, 1);
}, null, 'lamp');

/** A bed of cabbages between boards. */
const bed = kind('bed', (builder) => {
  builder.box('timber', 0, 0, 0, 46, 5, 17, { tint: swatch.umber505 });
  builder.box('soil', 0, 4.6, 0, 43, 1.2, 14);
  for (let posX = -18; posX <= 18; posX += 9) for (const posZ of [-3.6, 3.6]) if (chance(builder, 0.86)) builder.add(
    'foliage', pick(builder, builder.U.blobs), posX, 7.4, posZ, 7, 5, 6.4,
    { tint: pick(builder, [swatch.lime693, swatch.lime624, swatch.yellow736]), cast: false }
  );
});

export const QUARTERS_DECOR = { busstop, speaker, laundry: laundryLine, swings, bed, stopwreck, luggage };
