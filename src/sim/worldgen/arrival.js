// The end of the convoy's road (ARRIVAL, recipe.special.arrival): Reedwater from the west. Its outer wall crosses the way just beyond the border and bends away on both sides; the road
// goes in by an open gate, past what a fortress has behind its wall, to a hall. All of it lies outside the arena, so it is there to be seen and driven into, not to be fought over.
// Leaves map.anchors.gate: {x, y (the middle of the way in, in line with the outside of the wall), way (half as wide as it is open), aim (outward)}.
import { ARRIVAL as A } from '../../config/arrival.js';
import { RAMPART } from '../../config/rampart.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { TAU, lerp, smoothstep } from '../../core/math.js';
import { M, W } from './context.js';
import { eachCellSteps, stampShape } from './grid.js';
import { hAt } from './heightfield.js';
import { addDecor, commitObstacle, makeObstacle, place } from './place.js';
import { behind, halfOf } from './rampart.js';

const WALL = RAMPART.outer, WEST = TAU / 2, BUILT = { forbid: M.ROAD, gap: 0, outside: true };

/** The middle of the ring that the wall is a part of. */
function middleOf(ctx) {
  const [, y] = ctx.anchors.road.pts.at(-1);
  return [ctx.w + A.out + WALL.r, y];
}

/** The place [beside, back] of the way in: to its right, and behind the outside of the wall. */
const inYard = (middle, [beside, back]) => behind(middle, WALL.r, WEST, -beside, back);

/** The ground of the fortress and before its wall is as high as the road where it leaves the arena; before the roads are levelled. */
export function* levelArrival(ctx) {
  if (!ctx.recipe.special?.arrival) return;
  const [mx, my] = middleOf(ctx), { level, fade } = A.ground, reach = WALL.r + level + fade, floor = hAt(ctx, ctx.w, my);
  yield* eachCellSteps(ctx.grid, mx - reach, my - reach, mx + reach, my + reach, (i, x, y) => {
    if (ctx.wclass[i] === W.NONE) ctx.height[i] = lerp(floor, ctx.height[i], smoothstep(WALL.r + level, reach, Math.hypot(x - mx, y - my)));
  });
}

/** One piece of the wall at angle a. As with the wall of the first night, what stands in the way is its brow, `rail` before the wall itself. */
function piece(ctx, middle, a, group) {
  commitObstacle(ctx, makeObstacle(ctx, 'wall', { ...behind(middle, WALL.r, a, 0, -RAMPART.crown.rail), rot: a + TAU / 4, hw: halfOf(WALL), hh: WALL.hh, height: WALL.height, style: WALL.style, shots: false, group }));
}

function wallAndGate(ctx, middle) {
  const { way, tower } = A.gate, group = ctx.groupSeq++, from = Math.atan((way + 2 * tower.hw) / WALL.r); // from where on the wall runs, off the middle of the gate
  for (const side of [-1, 1]) {
    commitObstacle(ctx, makeObstacle(ctx, 'wall', { ...behind(middle, WALL.r, WEST, side * (way + tower.hw), 0), rot: WEST + TAU / 4 + (side > 0 ? TAU / 2 : 0), ...tower, style: 'opengate', shots: false, group }));
    for (let k = 0; k < A.reach; k++) piece(ctx, middle, WEST + side * (from + (k + 0.5) * WALL.each), group);
  }
}

function yard(ctx, middle) {
  const { hall, command, lamps } = A, along = 0;
  for (const [kind, style, at, hw, hh, height] of A.yardPieces) place(ctx, kind, { ...inYard(middle, at), rot: along, hw, hh, height, style }, BUILT);
  const { radius: r } = command;
  place(ctx, 'building', { ...inYard(middle, command.at), rot: along, hw: r, hh: r, height: command.height, style: 'command' }, BUILT);
  for (const at of A.trucks) place(ctx, 'truck', { ...inYard(middle, at), rot: along, style: 'military' }, BUILT);
  commitObstacle(ctx, makeObstacle(ctx, 'warehouse', { ...inYard(middle, [0, hall.at + hall.hw]), rot: WEST, hw: hall.hw, hh: hall.hh, height: hall.height, style: 'hangar' }));
  for (const back of lamps.at) for (const side of [-1, 1]) {
    const { x, y } = inYard(middle, [side * lamps.beside, back]);
    addDecor(ctx, 'lamp', x, y, -side * (TAU / 4), { scale: 1 });
  }
}

/** What the ground is `out` from the outside of the wall (below 0: behind it) and `beside` the way in, or undefined for what it was. */
function groundAt(rng, out, beside) {
  if (out < -A.yard.paved) return beside < A.yard.half ? 'gravel' : undefined;
  if (out < 20) return 'concrete';
  return out < 150 ? 'gravel' : rng.chance(0.4) ? 'dirt' : undefined;
}

/** Nothing else stands there or grows there. */
function clearGround(ctx) {
  const { grid: g, mask, wclass, surface, rng } = ctx, { clear } = A.ground, { x, y, r } = ctx.fort;
  stampShape(g, x, y, 0, 0, 0, r, 0, (i, within) => {
    if (wclass[i] >= W.SHALLOW || mask[i] & M.ROAD) return;
    mask[i] |= M.KEEP | M.PAVED | M.SITE;
    const kind = groundAt(rng, clear + within, Math.abs(g.y0 + Math.floor(i / g.cols) * g.cell - y));
    if (kind) surface[i] = SURFACE_ID[kind];
  });
}

export function arrival(ctx) {
  const middle = middleOf(ctx);
  ctx.anchors.gate = { x: ctx.w + A.out, y: middle[1], way: A.gate.way, aim: WEST };
  wallAndGate(ctx, middle);
  yard(ctx, middle);
  ctx.fort = { x: middle[0], y: middle[1], r: WALL.r + A.ground.clear };
  clearGround(ctx);
}
