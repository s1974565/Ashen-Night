import type { Context, Placement } from './types.ts';
// The settlement of those who hold the walls of Reedwater (QUARTERS): crew quarters and family homes in rows behind the inner wall, a square with canteen, clinic and school, and in the yard
// between the walls what an army of machines needs. It is the same place on every night: `damage` 0 as it was lived in, 1 as the first night left it.
// Leaves map.anchors.evacuation (EVACUATION) on a night on which people leave.
import { EVACUATION, QUARTERS } from '../../config/missions/quarters.ts';
import { RAMPART } from '../../config/missions/rampart.ts';
import { TAU } from '../../core/math.ts';
import { MASK } from './context.ts';
import { addDecor, place } from './place.ts';
import { pave } from './surface.ts';

const NORTH = -TAU / 4, HERE = { forbid: MASK.KEEP | MASK.ROAD, gap: 0 }, YARD = { forbid: 0, gap: 0 };

/** One building with its front toward `rot`, on ground of its own; it leaves a place before its door in ctx.doors. */
function build(
  context: Context, kind: string, style: string, positionX: number, positionY: number, rot: number,
  depth: number, wide: number, height: number, opts: Placement, damage: number
) {
  const round = kind === 'watertower', scenery = place(
    context, kind,
    { x: positionX, y: positionY, rot, height, style, ...(round ? { r: depth } : { hw: depth, hh: wide }), group: context.groupSeq++ },
    opts
  );
  if (!scenery) { // where the last night has dug in nothing stands any more
    if (damage && !round) context.rubble.push({ kind, style, x: positionX, y: positionY, rot, height: height * 0.7, hw: depth, hh: wide });
    return null;
  }
  if (!round) pave(context, positionX, positionY, rot, depth + 22, wide + 16, 0, 'concrete', MASK.PAVED);
  if (damage && kind === 'building') scenery.damage = context.rng.range(0.4, 0.95);
  if (['building', 'house', 'shop', 'warehouse'].includes(kind) && style !== 'tent') context.doors!.push([positionX + Math.cos(rot) * (depth + 16), positionY + Math.sin(rot) * (depth + 16)]);
  return scenery;
}

function rows(context: Context, [mx, my]: readonly number[], damage: number) {
  const { street: STREET, gardens } = QUARTERS, { rng } = context;
  for (let step = STREET.from; step < STREET.to; step += 0.05) for (const side of [-1, 1]) pave(
    context, mx + Math.sin(side * step) * STREET.r, my - Math.cos(step) * STREET.r, NORTH + side * step,
    STREET.half, 36, 0, 'gravel', MASK.PAVED
  );
  for (const { kind, style, half: [depth, wide], height, r: radius, face, at } of QUARTERS.rows) {
    for (const progress of at) build(context, kind, style, mx + Math.sin(progress) * radius, my - Math.cos(progress) * radius, NORTH + progress + face, depth, wide, height, HERE, damage);
  }
  const homes = QUARTERS.rows[1];
  homes.at.forEach((progress, index) => {
    const angle = NORTH + progress, positionX = mx + Math.sin(progress) * gardens.r, positionY = my - Math.cos(progress) * gardens.r, beside = (distance: number): [number, number] => [positionX - Math.sin(angle) * distance, positionY + Math.cos(angle) * distance];
    if (!damage && index % 2) addDecor(context, 'laundry', ...beside(0), angle);
    for (let slot = 0; slot < gardens.beds; slot++) if (index % 2 === 0) addDecor(context, 'bed', ...beside((slot - 1) * 28), angle + TAU / 4);
    if (rng.chance(0.5)) addDecor(context, 'flowers', ...beside(38), angle);
  });
  for (const progress of [-0.74, -0.57, -0.4, 0.44, 0.61, 0.78]) if (!damage || rng.chance(QUARTERS.wrecked.lamps)) addDecor(
    context, 'lamp', mx + Math.sin(progress) * (STREET.r + 20), my - Math.cos(progress) * (STREET.r + 20),
    NORTH + progress + TAU / 2
  );
}

function town(context: Context, [mx, my]: readonly number[], damage: number) {
  const { at: [u0, v0], r: radius } = QUARTERS.square, [pu, pv] = QUARTERS.playground;
  pave(context, mx + u0, my + v0, 0, 0, 0, radius + 20, 'concrete', MASK.PAVED);
  for (const [offsetX, offsetY, kind, style, depth, wide, height, rot] of QUARTERS.town as [number, number, string, string, number, number, number, number][]) build(
    context, kind, style, mx + offsetX, my + offsetY, rot, depth, wide, height, HERE, damage
  );
  for (const [offsetX, offsetY, hw, turn] of QUARTERS.stand.cover) place(
    context, 'sandbag',
    { x: mx + offsetX, y: my + offsetY, rot: turn, hw, hh: QUARTERS.stand.hh, height: QUARTERS.stand.height, style: 'bags', group: context.groupSeq++ },
    YARD
  );
  pave(context, mx + pu, my + pv, 0, 60, 80, 0, 'sand', MASK.PAVED);
  addDecor(context, 'swings', mx + pu, my + pv, TAU / 2);
  for (let slot = 0; slot < 6; slot++) { // no lamp where the player comes down
    const angle = (slot / 6) * TAU, positionX = mx + u0 + Math.cos(angle) * (radius - 30), positionY = my + v0 + Math.sin(angle) * (radius - 30);
    if (slot !== 2 && (!damage || slot === 4)) addDecor(context, 'lamp', positionX, positionY, angle + TAU / 2);
    if (!damage || slot % 3) addDecor(context, damage ? 'debris' : slot % 2 ? 'bench' : 'flowers', positionX + Math.cos(angle) * 24, positionY + Math.sin(angle) * 24, angle - TAU / 4);
  }
  for (const [offsetX, offsetY] of [[-160, -470], [165, -520], [-150, 160], [150, -140]]) place(
    context, 'car',
    { x: mx + offsetX, y: my + offsetY, rot: TAU / 4 + context.rng.range(-0.05, 0.05), group: context.groupSeq++ },
    HERE
  );
}

function yard(context: Context, middle: readonly number[], damage: number) {
  const { rng } = context, polar = (progress: number, radius: number): [number, number] => [
    middle[0] + Math.sin(progress) * radius, middle[1] - Math.cos(progress) * radius
  ], { tents: TENTS, ammo: AMMO } = QUARTERS;
  for (const [kind, style, progress, radius, depth, wide, height, face] of QUARTERS.yard as [string, string, number, number, number, number, number, number][]) if (!damage || (kind !== 'kiosk' && rng.chance(0.6))) {
    const scenery = build(context, kind, style, ...polar(progress, radius), NORTH + progress + face, depth, wide, height, YARD, damage);
    if (scenery && ['wall', 'container'].includes(kind)) context.fixed.add(scenery); // a way up onto the inner wall
  }
  if (!damage) for (const progress of TENTS.at) build(context, 'building', 'tent', ...polar(progress, TENTS.r), NORTH + progress, TENTS.half[0], TENTS.half[1], TENTS.height, YARD, 0);
  for (const slot of RAMPART.cannons.outer) {
    const angle = NORTH + slot * RAMPART.outer.each, [positionX, positionY] = polar(slot * RAMPART.outer.each, RAMPART.outer.r), group = context.groupSeq++;
    for (const far of AMMO.beside) for (const back of AMMO.back) {
      const beside = far * Math.sign(slot);
      if (damage && rng.chance(0.7)) continue;
      place(
        context, 'crate',
        { x: positionX - Math.sin(angle) * beside - Math.cos(angle) * back, y: positionY + Math.cos(angle) * beside - Math.sin(angle) * back, rot: angle, hw: AMMO.half[0], hh: AMMO.half[1], height: AMMO.height, style: 'shells', group },
        YARD
      );
    }
  }
}

/** Lamps along the main street, horns on masts, a shelter at every stop. */
function street(context: Context, [mx, my]: readonly number[], damage: number) {
  for (let offsetY = -2260; offsetY < 700; offsetY += QUARTERS.lamps.every) for (const side of [-1, 1]) {
    if (Math.abs(offsetY + RAMPART.inner.r) < 200 || (damage && !context.rng.chance(QUARTERS.wrecked.lamps))) continue;
    const waits = side > 0 && EVACUATION.stops.some(([at]) => Math.abs(offsetY + 40 - at) < EVACUATION.long);
    addDecor(context, 'lamp', mx + side * (waits ? QUARTERS.lamps.behind : QUARTERS.lamps.off), my + offsetY + side * 40, side < 0 ? 0 : TAU / 2);
  }
  for (const [progress, radius] of QUARTERS.speakers) addDecor(context, 'speaker', mx + Math.sin(progress) * radius, my - Math.cos(progress) * radius, NORTH + progress);
  EVACUATION.stops.forEach(([offsetY], index) => {
    const positionX = mx - EVACUATION.curb, positionY = my + offsetY;
    if (!damage) addDecor(context, 'busstop', positionX + 46, positionY, TAU / 2);
    else addDecor(context, 'stopwreck', positionX + 46, positionY, TAU / 2 + 0.1 * (index % 3 - 1));
    if (damage && [3, 5].includes(index)) Object.assign(
      place(context, 'bus', { x: positionX + 4, y: positionY, rot: TAU / 4 + 0.13 * (index - 4), group: context.groupSeq++ }, YARD) ?? {},
      { damage: 1 }
    ); // one that never left
  });
}

/** The last night: what lies about where they lived and waited. Nothing of it is in the way. */
function litter(context: Context, [mx, my]: readonly number[]) {
  const { rng } = context, { r: radius, ...QUARTERS_SETTINGS } = QUARTERS.wrecked, [u0, v0] = QUARTERS.square.at;
  const anywhere = (): [number, number] => { const angle = rng.next() * TAU, distance = radius * Math.sqrt(rng.next()); return [mx + u0 + Math.cos(angle) * distance, my + v0 + Math.sin(angle) * distance]; };
  const strew = (count: number, kinds: readonly string[]) => { for (let index = 0; index < count; index++) addDecor(context, rng.pick(kinds), ...anywhere(), rng.next() * TAU); };
  for (let index = 0; index < QUARTERS_SETTINGS.craters + QUARTERS_SETTINGS.burnt; index++) {
    const [positionX, positionY] = anywhere(), size = index < QUARTERS_SETTINGS.craters ? rng.range(24, 58) : rng.range(40, 95);
    pave(context, positionX, positionY, 0, 0, 0, size, index < QUARTERS_SETTINGS.craters ? 'dirt' : 'ash');
    if (index < QUARTERS_SETTINGS.craters) for (let slot = 0; slot < 3; slot++) { const angle = rng.next() * TAU; addDecor(
      context, 'rubble', positionX + Math.cos(angle) * size, positionY + Math.sin(angle) * size, angle
    ); }
  }
  strew(QUARTERS_SETTINGS.heaps, ['rubble', 'debris', 'debris', 'tire', 'barrel']);
  strew(QUARTERS_SETTINGS.fires, ['blaze']);
  for (let index = 0; index < QUARTERS_SETTINGS.luggage; index++) { // dropped where they stood and ran
    const [offsetY] = rng.pick(EVACUATION.stops);
    addDecor(context, 'luggage', mx - EVACUATION.curb + rng.range(26, 130), my + offsetY + rng.range(-90, 90), rng.next() * TAU);
  }
}

/** The way out: down the middle of the road, from the first stop to the land beyond the border. */
function wayOut(context: Context, [mx, my]: readonly number[]) {
  const first = my + Math.min(...EVACUATION.stops.map(([offsetY]) => offsetY)) - 200, way: [number,number][] = [[mx, first]];
  const pts = context.roads.flatMap((street) => street.pts).filter(([positionX, positionY]) => positionY > my + 260 && Math.abs(positionX - mx) < 900).sort((coordinates, otherCoordinates) => coordinates[1] - otherCoordinates[1]);
  way.push([mx, my + 200]);
  for (const [positionX, positionY] of pts) if (positionY > way.at(-1)![1] + 60) way.push([Math.round(positionX), Math.round(positionY)]);
  context.anchors.evacuation = {
    way, stops: EVACUATION.stops.map(([offsetY]) => my + offsetY - first),
    doors: context.doors!.map((coordinates) => coordinates.map(Math.round) as [number, number])
  };
}

export function quarters(context: Context, damage: number) {
  const middle = [RAMPART.middle[0] * context.w, RAMPART.middle[1] * context.h];
  context.doors = [];
  rows(context, middle, damage);
  town(context, middle, damage);
  yard(context, middle, damage);
  street(context, middle, damage);
  if (damage) litter(context, middle);
  else wayOut(context, middle);
}
