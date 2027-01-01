import type { Context, Lake } from './types.ts';
// Water: meandering rivers that cross the arena and leave through gorges, lakes in basins (frozen in frost), and the carve
// ceiling (ctx.wcone) that cuts beds, shallow rims and banks into the ground. Classes per cell go to ctx.wclass and the mask.
import { WATER, RELIEF } from '../../config/world/worldgen.ts';
import { CONVOY } from '../../config/missions/convoy.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { lerp, smoothstep, TAU } from '../../core/math.ts';
import { valueNoise } from '../../core/noise.ts';
import { eachCellSteps, stampSegment, polyDist, resample, round1 } from './grid.ts';
import { ANCHOR_CLEAR, anchorCircles, baseGround, MASK, WATER_CLASS, outside, inArena, perArea } from './context.ts';
import { hAt } from './heightfield.ts';

/** Circles [x, y, r] to keep water away from. */
const waterAvoid = ({ anchors }: Context) => [
  ...anchorCircles(anchors, { ...ANCHOR_CLEAR, allies: WATER.allyClear }), ...baseGround(anchors).map(({ x: positionX, y: positionY, r: radius }) => [positionX, positionY, radius]),
];

/** River centreline through (px, py) along angle `ang`; `pin` straightens it near (px, py). */
function riverLine(context: Context, px: number, py: number, ang: number, pin: boolean) {
  const rng = context.rng, amplitude = rng.range(...WATER.meander), lam = rng.range(...WATER.wavelength), f1 = rng.next() * TAU, f2 = rng.next() * TAU;
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx, length = Math.hypot(context.w, context.h) / 2 + 1500, pts = [];
  for (let step = -length; step <= length; step += WATER.step) {
    const bx = px + dx * step, by = py + dy * step;
    const taper = (pin ? smoothstep(0, WATER.pinTaper, Math.abs(step)) : 1) * (1 - 0.6 * smoothstep(0, 600, outside(context, bx, by)));
    const off = amplitude * taper * (0.65 * Math.sin((step / lam) * TAU + f1) + 0.35 * Math.sin((step / (lam * 0.47)) * TAU + f2));
    const positionX = bx + nx * off, positionY = by + ny * off;
    if (positionX < context.grid.x0 - 200 || positionY < context.grid.y0 - 200 || positionX > context.w + 1600 || positionY > context.h + 1600) continue;
    pts.push([positionX, positionY]);
  }
  return pts;
}

/** Where a polyline crosses the arena border: [{x, y, dx, dy}] with the outward direction. */
export function borderCrossings(context: Context, pts: readonly (readonly number[])[]) {
  const out = [];
  for (let index = 1; index < pts.length; index++) {
    const enabled = inArena(context, pts[index - 1][0], pts[index - 1][1]), blocked = inArena(context, pts[index][0], pts[index][1]);
    if (enabled === blocked) continue;
    const [ox, oy] = enabled ? pts[index] : pts[index - 1], [indexX, iy] = enabled ? pts[index - 1] : pts[index], distance = Math.hypot(ox - indexX, oy - iy) || 1;
    out.push({ x: (ox + indexX) / 2, y: (oy + iy) / 2, dx: (ox - indexX) / distance, dy: (oy - iy) / distance });
  }
  return out;
}

function riverClear(context: Context, pts: readonly (readonly number[])[], half: number) {
  return waterAvoid(context).every(([positionX, positionY, radius]) => polyDist(pts, positionX, positionY) > radius + half + 60)
    && context.sites.every((settlement) => settlement.allowRiver || polyDist(pts, settlement.x, settlement.y) > settlement.r * 0.35 + half);
}

/** The convoy river: through the bridge on the road, of a few courses the one that stays farthest from the start and the squad. */
function* pinnedRiver(context: Context, half: number) {
  const positionX = context.w * CONVOY.bridgeX, [, positionY] = context.anchors.road!.pts.find((coordinates) => coordinates[0] >= positionX)!, avoid = waterAvoid(context);
  let best = null;
  for (let step = 0; step < WATER.courses; step++) {
    yield;
    const pts = riverLine(context, positionX, positionY, Math.PI / 2 + context.rng.range(-0.15, 0.15), true);
    const room = Math.min(...avoid.map(([ax, ay, radius]) => polyDist(pts, ax, ay) - radius - half));
    if (!best || room > best.room) best = { pts, room };
  }
  return best!.pts;
}

/** Plan rivers: the convoy's river (pinned at CONVOY.bridgeX on its road) or random crossings for the biome. */
export function* planRivers(context: Context) {
  const rng = context.rng, OTHER_WATER = context.biome.water, count = context.recipe.water?.rivers ?? rng.int(...OTHER_WATER.rivers);
  const pinned = context.recipe.special?.convoyRiver && context.anchors.road;
  for (let slot = 0; slot < count; slot++) {
    const half = rng.range(...OTHER_WATER.half);
    let pts = null;
    if (pinned && slot === 0) pts = yield* pinnedRiver(context, half);
    for (let step = 0; step < 30 && !pts; step++) {
      const cand = riverLine(context, rng.range(0.25, 0.75) * context.w, rng.range(0.25, 0.75) * context.h, rng.next() * Math.PI, false);
      if (riverClear(context, cand, half)) pts = cand;
      yield;
    }
    if (!pts) continue;
    const river = { kind: 'river', half, pts, level: 0, frozen: OTHER_WATER.frozen };
    context.rivers.push(river);
    for (const center of borderCrossings(context, pts)) context.passes.push({ ...center, half: half + RELIEF.passWidth * 0.6 });
  }
}

/** Lake outline radius at angle a (periodic noise lobes). */
function lakeRadius(lake: Lake, angle: number) {
  const lobes = WATER.lakeLobes, key = 1.6;
  return lake.r * (1 + lobes * (2 * valueNoise(Math.cos(angle) * key + 5, Math.sin(angle) * key + 5, lake.seed) - 1) + 0.12 * Math.sin(angle * 3 + lake.seed));
}

/** Plan lakes away from anchors, sites and rivers. */
export function planLakes(context: Context) {
  const rng = context.rng, OTHER_WATER = context.biome.water, count = context.recipe.water?.lakes ?? perArea(context, rng.int(...OTHER_WATER.lakes)), avoid = waterAvoid(context);
  for (let slot = 0; slot < count; slot++) {
    for (let step = 0; step < 60; step++) {
      const radius = rng.range(...WATER.lakeRadius) * (step > 30 ? WATER.pondShrink : 1), middle = radius * (1 + WATER.lakeLobes) + 150;
      if (context.w < 2 * middle + 200) break;
      const positionX = rng.range(middle, context.w - middle), positionY = rng.range(middle, context.h - middle);
      if (avoid.some(([ax, ay, ar]) => Math.hypot(positionX - ax, positionY - ay) < ar + middle)) continue;
      if (context.sites.some((settlement) => Math.hypot(positionX - settlement.x, positionY - settlement.y) < settlement.r * 0.6 + middle * 0.8)) continue;
      if (context.rivers.some((rv) => polyDist(rv.pts, positionX, positionY) < middle + rv.half + 200)) continue;
      if (context.lakes.some((lake) => Math.hypot(positionX - lake.x, positionY - lake.y) < lake.r + middle + 200)) continue;
      if (context.anchors.road && polyDist(context.anchors.road.pts, positionX, positionY) < middle + MAP_RULES.roadClear) continue;
      const lake = { kind: 'lake', x: positionX, y: positionY, r: radius, seed: rng.int(1, 1e6), level: 0, frozen: OTHER_WATER.frozen } as Lake;
      lake.poly = Array.from({ length: WATER.lakePoints }, (_, index) => {
        const angle = (index / WATER.lakePoints) * TAU, rr = lakeRadius(lake, angle);
        return [positionX + Math.cos(angle) * rr, positionY + Math.sin(angle) * rr];
      });
      context.lakes.push(lake);
      break;
    }
  }
}

/** Bank-to-bed ceiling at distance d outside the water edge (d <= 0 inside: depth below the level). */
function coneAt(level: number, distance: number, depth: number, slope: number, frozen: boolean | undefined) {
  if (distance <= 0) return frozen ? level : level - 1 - Math.min(depth, -distance * WATER.innerSlope);
  return level + WATER.bankRise * smoothstep(0, 24, distance) + Math.max(0, distance - 24) * slope;
}

/** ford: shallow all the way across. */
function classify(context: Context, index: number, distance: number, bank: number, ford: boolean | undefined = false) {
  const column = distance <= -WATER.rim && !ford ? WATER_CLASS.DEEP : distance <= 0 ? WATER_CLASS.SHALLOW : distance <= bank ? WATER_CLASS.BANK : WATER_CLASS.NONE;
  if (column > context.wclass[index]) context.wclass[index] = column;
}

/** Keep every part of the river on its side of the gate, including the rounded ends of nearby segments. */
function pastGate([x, y]: number[], [insideX, insideY]: number[]) {
  const dx = insideX - x, dy = insideY - y;
  return (px: number, py: number) => (px - x) * dx + (py - y) * dy < 0;
}

/** Compute levels and the carve ceiling ctx.wcone and classes for every river and lake (call after baseHeights). */
export function* planCarve(context: Context) {
  const layout = context.grid, bank = context.biome.water.bank;
  for (const rv of context.rivers) {
    const inside = rv.pts.filter(([positionX, positionY]) => inArena(context, positionX, positionY));
    rv.level ??= Math.min(...(inside.length ? inside : rv.pts).map(([positionX, positionY]) => hAt(context, positionX, positionY))) - WATER.levelDrop;
    const pts = rv.ford ? rv.pts : resample(rv.pts, WATER.carveStep), last = pts.length - 1;
    const before = rv.ends?.[0] && pastGate(pts[0], pts[1]), after = rv.ends?.[1] && pastGate(pts[last], pts[last - 1]);
    for (let index = 1; index <= last; index++) {
      const [ax, ay, ah = rv.half] = pts[index - 1], [bx, by, bh = rv.half] = pts[index], od = Math.min(outside(context, ax, ay), outside(context, bx, by));
      const reach = Math.max(ah, bh) + (od > 0 ? WATER.reachOut : WATER.reachIn);
      stampSegment(layout, ax, ay, bx, by, reach, (slot, distance, _qx, _qy, progress) => {
        const positionX = layout.x0 + (slot % layout.cols) * layout.cell, positionY = layout.y0 + ((slot / layout.cols) | 0) * layout.cell;
        if ((before && before(positionX, positionY)) || (after && after(positionX, positionY))) return;
        const slope = lerp(WATER.innerSlope, WATER.outerSlope, smoothstep(0, 300, outside(context, positionX, positionY))), off = distance - lerp(ah, bh, progress);
        const offsetY = coneAt(rv.level, off, rv.depth ?? WATER.depth, slope, rv.frozen);
        if (offsetY < context.wcone[slot]) context.wcone[slot] = offsetY;
        if (off >= bank) return;
        classify(context, slot, off, bank, rv.ford);
        if (!rv.frozen) context.top[slot] = Math.max(context.top[slot], rv.level);
      });
      if (index % 8 === 0) yield;
    }
  }
  for (const lk of context.lakes) {
    lk.level = Math.min(...lk.poly.map(([positionX, positionY]) => hAt(context, positionX, positionY))) - WATER.levelDrop;
    const reach = lk.r * (1 + WATER.lakeLobes) + 320;
    yield* eachCellSteps(layout, lk.x - reach, lk.y - reach, lk.x + reach, lk.y + reach, (slot, positionX, positionY) => {
      const ex = positionX - lk.x, ey = positionY - lk.y, dist = Math.sqrt(ex * ex + ey * ey), distance = dist - lakeRadius(lk, Math.atan2(ey, ex));
      if (distance > reach - lk.r) return;
      const offsetY = coneAt(lk.level, distance, WATER.lakeDepth, WATER.innerSlope, lk.frozen);
      if (offsetY < context.wcone[slot]) context.wcone[slot] = offsetY;
      classify(context, slot, distance, bank);
      if (distance < bank && !lk.frozen) context.top[slot] = Math.max(context.top[slot], lk.level);
    });
  }
  for (let index = 0; index < context.mask.length; index++) {
    const column = context.wclass[index];
    if (column >= WATER_CLASS.SHALLOW) context.mask[index] |= MASK.WATER;
    if (column === WATER_CLASS.DEEP) context.mask[index] |= MASK.DEEP;
    if (column === WATER_CLASS.BANK) context.mask[index] |= MASK.BANK;
  }
}

/** Cut the ground down to the water ceiling (idempotent; run again after pads and roads). */
export function applyCarve(context: Context) {
  const heights = context.height, ceilings = context.wcone, locks = context.lock;
  for (let index = 0; index < heights.length; index++) if (ceilings[index] < heights[index] && !locks[index]) heights[index] = ceilings[index];
}

/** Map water records: lakes as polygons, rivers as centrelines (resampled) with half width. */
export function waterRecords(context: Context) {
  return [
    ...context.lakes.map((lake) => ({ kind: 'lake' as const, level: round1(lake.level), poly: lake.poly.map(roundPt) as [number, number][], ...(lake.frozen ? { frozen: true } : {}) })),
    ...context.rivers.map((river) => ({
      kind: 'river' as const, level: round1(river.level), half: round1(river.half), pts: (river.ford ? river.pts : resample(river.pts, WATER.step * 2)).map(roundPt), ...(river.wild && { wild: river.wild }), ...(river.ends?.[1] && { sluice: true }), // sluice: a door stands at its last point, and it comes out below that
      ...(river.frozen ? { frozen: true } : {}),
    })),
  ];
}

const roundPt = (point: readonly number[]) => point.map(round1);
