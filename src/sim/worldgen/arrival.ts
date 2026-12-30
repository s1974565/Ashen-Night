import type { Rng } from '../../core/rng.ts';
import type { Context } from './types.ts';
// The end of the convoy's road (ARRIVAL, recipe.special.arrival): Reedwater from the west. Its outer wall crosses the way just beyond the border and bends away on both sides; the road
// goes in by an open gate, past what a fortress has behind its wall, to a hall. All of it lies outside the arena, so it is there to be seen and driven into, not to be fought over.
// Leaves map.anchors.gate: {x, y (the middle of the way in, in line with the outside of the wall), way (half as wide as it is open), aim (outward)}.
import { ARRIVAL } from '../../config/missions/arrival.ts';
import { RAMPART } from '../../config/missions/rampart.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { TAU, lerp, smoothstep } from '../../core/math.ts';
import { MASK, WATER_CLASS } from './context.ts';
import { eachCellSteps, stampShape } from './grid.ts';
import { hAt } from './heightfield.ts';
import { addDecor, commitObstacle, makeObstacle, place } from './place.ts';
import { behind, halfOf } from './rampart.ts';

const WALL = RAMPART.outer, WEST = TAU / 2, BUILT = { forbid: MASK.ROAD, gap: 0, outside: true };

/** The middle of the ring that the wall is a part of. */
function middleOf(context: Context) {
  const [, positionY] = context.anchors.road!.pts.at(-1)!;
  return [context.w + ARRIVAL.out + WALL.r, positionY];
}

/** The place [beside, back] of the way in: to its right, and behind the outside of the wall. */
const inYard = (middle: readonly number[], [beside, back]: readonly number[]) => behind(middle, WALL.r, WEST, -beside, back);

/** The ground of the fortress and before its wall is as high as the road where it leaves the arena; before the roads are levelled. */
export function* levelArrival(context: Context) {
  if (!context.recipe.special?.arrival) return;
  const [mx, my] = middleOf(context), { level, fade } = ARRIVAL.ground, reach = WALL.r + level + fade, floor = hAt(context, context.w, my);
  yield* eachCellSteps(context.grid, mx - reach, my - reach, mx + reach, my + reach, (index, positionX, positionY) => {
    if (context.wclass[index] === WATER_CLASS.NONE) context.height[index] = lerp(floor, context.height[index], smoothstep(WALL.r + level, reach, Math.hypot(positionX - mx, positionY - my)));
  });
}

/** One piece of the wall at angle a. As with the wall of the first night, what stands in the way is its brow, `rail` before the wall itself. */
function piece(context: Context, middle: readonly number[], angle: number, group: number) {
  commitObstacle(context, makeObstacle(
    context, 'wall',
    { ...behind(middle, WALL.r, angle, 0, -RAMPART.crown.rail), rot: angle + TAU / 4, hw: halfOf(WALL), hh: WALL.hh, height: WALL.height, style: WALL.style, shots: false, group }
  ));
}

function wallAndGate(context: Context, middle: readonly number[]) {
  const { way, tower } = ARRIVAL.gate, group = context.groupSeq++, from = Math.atan((way + 2 * tower.hw) / WALL.r); // from where on the wall runs, off the middle of the gate
  for (const side of [-1, 1]) {
    commitObstacle(context, makeObstacle(
      context, 'wall',
      { ...behind(middle, WALL.r, WEST, side * (way + tower.hw), 0), rot: WEST + TAU / 4 + (side > 0 ? TAU / 2 : 0), ...tower, style: 'opengate', shots: false, group }
    ));
    for (let slot = 0; slot < ARRIVAL.reach; slot++) piece(context, middle, WEST + side * (from + (slot + 0.5) * WALL.each), group);
  }
}

function yard(context: Context, middle: readonly number[]) {
  const { hall, command, lamps } = ARRIVAL, along = 0;
  for (const [kind, style, at, hw, hh, height] of ARRIVAL.yardPieces) place(context, kind, { ...inYard(middle, at), rot: along, hw, hh, height, style }, BUILT);
  const { radius: radius } = command;
  place(context, 'building', { ...inYard(middle, command.at), rot: along, hw: radius, hh: radius, height: command.height, style: 'command' }, BUILT);
  for (const at of ARRIVAL.trucks) place(context, 'truck', { ...inYard(middle, at), rot: along, style: 'military' }, BUILT);
  commitObstacle(context, makeObstacle(context, 'warehouse', { ...inYard(middle, [0, hall.at + hall.hw]), rot: WEST, hw: hall.hw, hh: hall.hh, height: hall.height, style: 'hangar' }));
  for (const back of lamps.at) for (const side of [-1, 1]) {
    const { x: positionX, y: positionY } = inYard(middle, [side * lamps.beside, back]);
    addDecor(context, 'lamp', positionX, positionY, -side * (TAU / 4), { scale: 1 });
  }
}

/** What the ground is `out` from the outside of the wall (below 0: behind it) and `beside` the way in, or undefined for what it was. */
function groundAt(rng: Rng, out: number, beside: number) {
  if (out < -ARRIVAL.yard.paved) return beside < ARRIVAL.yard.half ? 'gravel' : undefined;
  if (out < 20) return 'concrete';
  return out < 150 ? 'gravel' : rng.chance(0.4) ? 'dirt' : undefined;
}

/** Nothing else stands there or grows there. */
function clearGround(context: Context) {
  const { grid: layout, mask, wclass, surface, rng } = context, { clear } = ARRIVAL.ground, { x: positionX, y: positionY, r: radius } = context.fort!;
  stampShape(layout, positionX, positionY, 0, 0, 0, radius, 0, (index, within) => {
    if (wclass[index] >= WATER_CLASS.SHALLOW || mask[index] & MASK.ROAD) return;
    mask[index] |= MASK.KEEP | MASK.PAVED | MASK.SITE;
    const kind = groundAt(rng, clear + within, Math.abs(layout.y0 + Math.floor(index / layout.cols) * layout.cell - positionY));
    if (kind) surface[index] = SURFACE_ID[kind];
  });
}

export function arrival(context: Context) {
  const middle = middleOf(context);
  context.anchors.gate = { x: context.w + ARRIVAL.out, y: middle[1], way: ARRIVAL.gate.way, aim: WEST };
  wallAndGate(context, middle);
  yard(context, middle);
  context.fort = { x: middle[0], y: middle[1], r: WALL.r + ARRIVAL.ground.clear };
  clearGround(context);
}
