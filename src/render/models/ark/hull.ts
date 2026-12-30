import type { Bricks } from './bricks.ts';
// Two keels under one back: from outside one broad armoured hull with two prows, from below a long lit vault between the keels, glazed on both sides like a street. That vault
// is the barrel of its gun as well: the keels are its rails, it fires out between the prows. The lamp burns in the brow over it.
import { ARK } from '../../../config/index.ts';
import { dice, KIND } from './bricks.ts';
import { battery, bowGun, greatLamp, launchDeck, longBarrel, mended, nozzle } from './parts.ts';
import { along, around, createSkin, smooth, steps } from './skin.ts';

const { gallery, works } = KIND, LONG = 1400, PROW = 270;
/** Half of the outline amidships, [y, z] from the back over the flank +Z and the keel to the ceiling of the vault. */
const LINE = [[158, 0], [154, 110], [128, 236], [78, 338], [34, 384], [-14, 386], [-64, 366], [-126, 322], [-160, PROW], [-140, 214], [-76, 176], [-14, 138], [26, 80], [34, 0]];
const LENGTHS = LINE.map((point, index) => (index ? Math.hypot(point[0] - LINE[index - 1][0], point[1] - LINE[index - 1][1]) : 0)), SUM = LENGTHS.reduce((angle, second) => angle + second);
/** Where these points are around the ship (v). */
const AT = LENGTHS.map((_, index) => (0.5 * LENGTHS.slice(0, index + 1).reduce((angle, second) => angle + second)) / SUM);
const wide = along([[0, 0.8], [0.14, 0.98], [0.4, 1.04], [0.78, 0.98], [1, 0.8]]), high = along([[0, 0.3], [0.1, 0.66], [0.34, 1], [0.72, 1.08], [1, 0.82]]), slim = (inputAlong: number) => 1 - 0.55 * (1 - smooth(0, 0.2, inputAlong));

function outline(factor: number) { // smooth through the points
  let index = 1; while (index < AT.length - 1 && AT[index] < factor) index++;
  const progress = (factor - AT[index - 1]) / (AT[index] - AT[index - 1]), sectionAt = (step: number) => (step < 0 ? [LINE[1][0], -LINE[1][1]] : step >= LINE.length ? [LINE.at(-2)![0], -LINE.at(-2)![1]] : LINE[step]);
  const [angle, second, color, depth] = [sectionAt(index - 2), sectionAt(index - 1), sectionAt(index), sectionAt(index + 1)];
  return [0, 1].map((offset) => 0.5 * (2 * second[offset] + (color[offset] - angle[offset]) * progress + (2 * angle[offset] - 5 * second[offset] + 4 * color[offset] - depth[offset]) * progress * progress + (3 * second[offset] - angle[offset] - 3 * color[offset] + depth[offset]) * progress ** 3));
}
function surface(inputAlong: number, across: number) {
  const side = across > 0.5 ? -1 : 1, [y0, z0] = outline(across > 0.5 ? 1 - across : across), fore = 1 - smooth(0, 0.34, inputAlong), aft = smooth(0.84, 1, inputAlong);
  const posZ = (PROW + (z0 - PROW) * (z0 > PROW * 0.6 ? slim(inputAlong) : 1)) * wide(inputAlong), posY = y0 * high(inputAlong);
  // the prows run ahead, the middle of the back lies between them; the stern leans back
  const back = 1 - Math.min(1, z0 / PROW) ** 1.6;
  return [LONG - 2 * LONG * inputAlong - 430 * back * fore + fore * 0.9 * Math.max(0, posY) - aft * 0.7 * posY, posY - 20 * fore, side * posZ];
}
const middle = (inputAlong: number) => [LONG - 2 * LONG * inputAlong - 300 * (1 - smooth(0, 0.34, inputAlong)), 88 * high(inputAlong), 0];

export function listArk(bricks: Bricks) {
  const random = dice(8), skin = createSkin(bricks, surface, middle), TORN: [number, number] = [0.44, 0.6], fold = (across: number) => (across > 0.5 ? 1 - across : across), DECK: [number, number] = [AT[6] + 0.016, AT[8] - 0.016], SLIT = [AT[4] - 0.006, AT[5] + 0.006], GUN = 0.474, BAYS: [number, number] = [AT[9] - 0.002, AT[10] + 0.004], WALL: [number, number] = [AT[10] + 0.009, AT[12] - 0.012];
  const half = [...new Set([
    ...AT, 0.03, 0.09, 0.145, SLIT[0], SLIT[0] + 0.002, SLIT[1] - 0.002, SLIT[1], WALL[0],
    (WALL[0] + WALL[1]) / 2, WALL[1], GUN - 0.003, GUN, ...DECK, DECK[0] + 0.0015, DECK[1] - 0.0015, ...BAYS,
    BAYS[0] + 0.0015, BAYS[1] - 0.0015
  ])].sort((first, second) => first - second);
  const vs = [
    ...half, ...half.toReversed().slice(1).map((across) => 1 - across)
  ], within = (factor: number, [angle, second]: readonly number[]) => factor > angle + 1e-3 && factor < second - 1e-3, lit = (inputAlong: number) => inputAlong > 0.1 && inputAlong < 0.93;
  skin.core(steps(0, 1, 90), vs, (inputAlong, across) => (fold(across) >= GUN - 1e-6 && inputAlong > 0.2 && inputAlong < 0.8 ? 30 : within(fold(across), SLIT) ? 26 : (within(fold(across), DECK) || within(fold(across), BAYS)) && inputAlong > 0.17 && inputAlong < 0.89 ? 30 : 8), (inputAlong, across) => {
    const folded = fold(across);
    if (within(folded, SLIT)) return { m: 'hull', kind: gallery, street: 1 };
    return within(folded, WALL) && lit(inputAlong) ? { m: 'dark', kind: gallery, street: 0.35 } : { m: 'dark', kind: works, street: 0.75 };
  });
  const hole = (start: number, end: number, side: number) => (side > 0 ? around(start, end, TORN) : [[start, end]]), fine = { round: 70, long: 56 };
  skin.band(0.008, 0.994, 0, 0.032, { ...fine, m: 'white', shade: 0.9, lift: 13, wall: 20, tile: 0.27, kind: 0, gap: 1.5 });
  skin.band(0.008, 0.994, 0.032, 0.088, { ...fine, m: 'plate', lift: 9, tile: 0.18, shift: 0.3, kind: 0 });
  skin.band(0.008, 0.99, 0.088, AT[3], { ...fine, m: 'hull', lift: 10, tile: 0.15, shift: 0.55, skip: hole });
  skin.band(0.008, 0.985, AT[3], SLIT[0], { ...fine, m: 'plate', lift: 15, wall: 26, bevel: 5, tile: 0.22, shift: 0.1, skip: hole });
  skin.band(0.008, 0.985, SLIT[1], DECK[0], { ...fine, m: 'plate', lift: 12, wall: 24, bevel: 4, tile: 0.2, shift: 0.42, shade: 0.92 });
  for (const [angle, second] of [[0.008, 0.18], [0.505, 0.555], [0.88, 0.985]]) skin.band(angle, second, ...DECK, { ...fine, m: 'hull', lift: 9, tile: 0.14, shift: 0.2 });
  skin.band(0.008, 0.985, DECK[1], AT[8] + 0.016, { ...fine, m: 'white', shade: 0.85, lift: 12, tile: 0.24, shift: 0.5, kind: 0 }); // the shoes of the keels
  skin.band(0.008, 0.985, AT[8] + 0.016, BAYS[0], { ...fine, m: 'plate', lift: 8, tile: 0.17, shift: 0.15, shade: 0.9 });
  skin.band(0.008, 0.985, WALL[1], GUN, { ...fine, m: 'plate', lift: 7, tile: 0.2, shift: 0.35, shade: 0.9 });
  skin.band(0.008, 0.985, BAYS[1], WALL[0], { m: 'white', shade: 0.85, lift: 9, tile: 0.2, kind: 0, gap: 1 });
  for (const [angle, second] of [[0.008, 0.18], [0.5, 0.56], [0.88, 0.985]]) skin.band(angle, second, ...BAYS, { ...fine, m: 'hull', lift: 8, tile: 0.3 });
  for (const [angle, second] of [[0.008, 0.1], [0.93, 0.985]]) skin.band(angle, second, ...WALL, { ...fine, m: 'hull', lift: 8, tile: 0.3 });
  for (const [angle, second] of [[0.008, 0.19], [0.81, 0.985]]) skin.band(angle, second, GUN, 0.5, { m: 'plate', lift: 4, gap: 0, bevel: 0, tile: 0.3 });
  for (let localAlong = 0.1; localAlong < 0.931; localAlong += 0.0208) skin.band(
    localAlong - 0.0022, localAlong + 0.0022, ...WALL,
    { m: 'steel', kind: 0, lift: 3, wall: 12, gap: 0, tile: 1 }
  );
  const bays = [1, -1].flatMap((side) => ([
    [0.18, 0.505, 8, DECK], [0.555, 0.88, 8, DECK], [0.18, 0.5, 9, BAYS], [0.56, 0.88, 9, BAYS]
  ] as const).flatMap(([angle, second, count, [color, depth]]) => launchDeck(bricks, skin, angle, second, side > 0 ? color : 1 - depth, side > 0 ? depth : 1 - color, count, 30, color === BAYS[0])));
  mended(bricks, skin, random, ...TORN, 0.088, SLIT[0]);
  // the gun: the walls of the vault are the inner sides of the keels, found on the skin
  const inner = [...Array(9)].map((_, index) => AT[8] + ((AT[12] - AT[8]) * index) / 8), sheet = steps(0, 1, 60).map((inputAlong) => inner.map((across) => surface(inputAlong, across)));
  const wall = (posX: number, posY: number) => { // z of the skin there: from the row of points nearest along, then by height
    let posZ = 0, best = Infinity;
    for (const row of sheet) for (let localRow = 0; localRow + 1 < row.length; localRow++) {
      const [point, nextPoint] = [row[localRow], row[localRow + 1]], progress = Math.min(
        1, Math.max(0, (posY - point[1]) / (nextPoint[1] - point[1] || 1))
      ), distance = Math.hypot(point[0] + (nextPoint[0] - point[0]) * progress - posX, 3 * (point[1] + (nextPoint[1] - point[1]) * progress - posY));
      if (distance < best) { best = distance; posZ = point[2] + (nextPoint[2] - point[2]) * progress; }
    }
    return posZ;
  };
  const uOf = (posX: number) => (LONG - posX) / (2 * LONG), axis = (posX: number) => -46 * high(uOf(posX)) - 8, tall = (posX: number) => 104 * high(uOf(posX)), ROOF = LONG - 520, TIP = LONG - 6;
  const { ahead: AHEAD, share: SHARE, wide: [BORE, MOUTH], ribs: RIBS, pivot: [, posY] } = ARK.barrel;
  bricks.turning(() => longBarrel(bricks, { from: [LONG - 300, posY, BORE], to: [LONG + AHEAD, posY, MOUTH], ribs: RIBS, ahead: SHARE }));
  bowGun(bricks, {
    x0: -LONG + 170, x1: TIP, ahead: SHARE, wall, axis, tall, roof: (posX: number) => surface(uOf(posX), 0.5)[1],
    yokes: [
      ...steps(-LONG + 260, ROOF - 60, 13).map((posX): [number, number, number, boolean] => [posX, 34, 20, false]),
      [ROOF + 130, 54, 26, true], [ROOF + 270, 50, 24, true], [ROOF + 395, 46, 22, true],
      [TIP - 22, 56, 24, true]
    ],
  });
  const gun = [LONG + AHEAD + 26, posY, 0];
  for (const side of [1, -1]) for (let index = 0; index < 7; index++) battery(
    bricks, skin, 0.14 + index * 0.12, side > 0 ? AT[8] + 0.001 : 1 - AT[8] - 0.001, 30,
    side * (0.5 + ((index * 0.37) % 0.6))
  );
  skin.cap(0, 30, vs, { m: 'dark', kind: works, street: 0.5 }); skin.cap(1, 46, vs, { m: 'dark', kind: works, street: 0.15 });
  const lamp = [LONG - 404, 46, 0];
  greatLamp(bricks, lamp, 40);
  bricks.mirror((side) => bricks.beam([LONG - 420, 48, side * 30], [LONG - 560, 56, side * 60], [30, 34], { m: 'plate' }));
  bricks.mirror((side) => { nozzle(bricks, -LONG - 4, 70, side * 60, 44); nozzle(bricks, -LONG + 6, 40, side * 168, 44); nozzle(bricks, -LONG + 40, -62, side * 232, 36); });
  for (let index = 1; index < 14; index++) for (const side of [1, -1]) bricks.light(skin.lifted(index / 14, side > 0 ? AT[8] : 1 - AT[8], [0, -1, 0], 12), 9, 'run');
  for (const side of [1, -1]) { bricks.light([LONG + 10, -10, side * PROW * 0.8], 26, side > 0 ? 'starboard' : 'port', 0.7); bricks.light(
    skin.lifted(0.98, 0.5 - side * 0.3, [0, 0, side], 14), 18, side > 0 ? 'starboard' : 'port', 0.7, 0.5
  ); }
  return { lamp, gun, bays };
}
