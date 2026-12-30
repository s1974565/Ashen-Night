import type { Pair } from '../types.ts';
import type { Context, ExitPoint, Settlement, SiteSpec, Sweep } from './types.ts';
// Layout planning: settlement sites (recipe positions or random spots that respect anchors), road legs and their exits
// (passes through the mountains), and the axis each grid settlement aligns to.
import { PLAN, RELIEF, VILLAGE, FARMSTEAD, TOWN, CITY, INDUSTRIAL, OUTPOST, MINING, RUINS } from '../../config/world/worldgen.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { clamp } from '../../core/math.ts';
import { ANCHOR_CLEAR, anchorCircles, inArena } from './context.ts';

/** Template radius range per settlement type. */
export const RADIUS = { village: VILLAGE.radius, farmstead: FARMSTEAD.radius, town: TOWN.radius, city: CITY.radius, industrial: INDUSTRIAL.radius,
  outpost: OUTPOST.radius, mining: MINING.radius, ruins: RUINS.radius };
/** Settlement types laid out on a straight axis (roads pass through them as a straight chord). */
export const GRID_TYPES = ['town', 'city', 'industrial', 'outpost'];

/** Points (with radii) a random site must stay clear of. */
export function siteAvoid(context: Context) {
  const { structures, nests, bossSpawn } = ANCHOR_CLEAR, wide = context.keepouts.filter((key) => key.r > PLAN.wideKeepout);
  return [
    ...anchorCircles(context.anchors, { structures, nests: nests + PLAN.fromSwarm, bossSpawn: bossSpawn + PLAN.fromSwarm }),
    ...wide.map((key) => [key.ax, key.ay, key.r]),
  ];
}

/** Build a site record. */
export function makeSite(context: Context, def: SiteSpec, positionX: number, positionY: number, radius: number): Settlement {
  const rng = context.rng;
  const site: Partial<Settlement> = { type: def.type, x: positionX, y: positionY, r: radius, rot: def.rot ?? rng.range(-Math.PI, Math.PI), axis: def.axis ?? null, main: !!def.main, def,
    allowRiver: def.type === 'city' || def.type === 'town' || def.type === 'village', pads: [], name: '', ports: [] };
  return site as Settlement;
}

/** Pick a radius for a site definition. */
function siteRadius(context: Context, def: SiteSpec) {
  const range = RADIUS[def.type as keyof typeof RADIUS];
  return def.r ?? context.rng.range(range[0], range[1]);
}

/**
 * A random point at least `margin` inside the arena for which free(x, y) holds: the first one found, or with score(x, y) the
 * best of all tries. null when there is none.
 */
export function findSpot(
  context: Context, margin: number, free: (positionX: number, positionY: number) => boolean,
  { tries = PLAN.siteTries, score }: { tries?: number, score?: (positionX: number, positionY: number) => number } = {}
): Pair | null {
  const middle = Math.min(margin, context.w / 2 - 1);
  let best: Pair | null = null, top = -Infinity;
  for (let step = 0; step < tries; step++) {
    const positionX = context.rng.range(middle, context.w - middle), positionY = context.rng.range(middle, context.h - middle);
    if (!free(positionX, positionY)) continue;
    if (!score) return [positionX, positionY];
    const rating = score(positionX, positionY);
    if (rating > top) { top = rating; best = [positionX, positionY]; }
  }
  return best;
}

/** A free random spot for a recipe site of radius r. */
function randomSpot(context: Context, radius: number) {
  const avoid = siteAvoid(context), [px, py] = context.anchors.player;
  return findSpot(context, PLAN.siteEdge + radius * 0.4, (positionX, index) => !avoid.some(([ax, ay, ar]) => Math.hypot(positionX - ax, index - ay) < ar + radius * 0.5)
    && Math.hypot(positionX - px, index - py) >= MAP_RULES.startClear + radius * 0.6
    && !context.sites.some((settlement) => Math.hypot(positionX - settlement.x, index - settlement.y) < settlement.r + radius + PLAN.siteGap));
}

/** Turn recipe.sites into ctx.sites (positions as fractions, or random when `at` is missing). */
export function planSites(context: Context) {
  for (const def of context.recipe.sites || []) {
    const radius = siteRadius(context, def);
    const at = def.at ? [def.at[0] * context.w, def.at[1] * context.h] : randomSpot(context, radius);
    if (at) context.sites.push(makeSite(context, def, at[0], at[1], radius));
  }
}

/** Point on the arena border for a side letter near the fraction `t` along it, with the outward direction. */
function borderPoint(context: Context, side: string, progress: number) {
  const offsetX = clamp(progress, 0.15, 0.85);
  if (side === 'w') return { x: 0, y: offsetX * context.h, dx: -1, dy: 0 };
  if (side === 'e') return { x: context.w, y: offsetX * context.h, dx: 1, dy: 0 };
  if (side === 'n') return { x: offsetX * context.w, y: 0, dx: 0, dy: -1 };
  return { x: offsetX * context.w, y: context.h, dx: 0, dy: 1 };
}

const frac = (context: Context, point: readonly number[]): Pair => [point[0] * context.w, point[1] * context.h];

/** The site (if any) whose centre is within a few units of point p. */
const siteAt = (context: Context, point: readonly number[]) => context.sites.find((settlement) => Math.hypot(settlement.x - point[0], settlement.y - point[1]) < 5);

/** The rest of a road that leaves its last two points `a`, `b` in one bend (spec.sweep): its points up to the border, and the exit there {x, y, dx, dy}. */
function sweepOut(context: Context, values: readonly number[], otherValues: readonly number[], { ahead, r: radius, turn }: Sweep) {
  const pts: Pair[] = [], end = (turn * Math.PI) / 180, side = Math.sign(turn), STEP = 40;
  let [positionX, positionY] = otherValues, way = Math.atan2(otherValues[1] - values[1], otherValues[0] - values[0]);
  for (let step = 0, bent = 0; inArena(context, positionX, positionY, 0); step += STEP) {
    const by = step < ahead ? 0 : Math.min(STEP / radius, Math.abs(end) - bent) * side;
    bent += Math.abs(by);
    way += by;
    positionX += Math.cos(way) * STEP;
    positionY += Math.sin(way) * STEP;
    pts.push([positionX, positionY]);
  }
  return { pts, exit: { x: positionX, y: positionY, dx: Math.cos(way), dy: Math.sin(way), on: true } };
}

/**
 * Resolve recipe.roads into legs: ctx.legs [{kind, pts: [[x,y]...] (waypoints, A* between them), straight?, exits: [edge points]}].
 * A leg with a `sweep` [[x, y]...] goes on along that to its exit (sweepOut).
 * Exits register mountain passes, and so do recipe.valleys [[side, share of its length, how far it turns off (rad)]], which no road uses. Grid sites on a road get their axis from the road direction.
 */
export function planRoads(context: Context) {
  const rng = context.rng;
  for (const spec of context.recipe.roads || []) {
    if (spec.convoy) {
      const { pts } = context.anchors.road!, start = borderPoint(context, 'w', pts[0][1] / context.h), end = borderPoint(context, 'e', pts.at(-1)![1] / context.h);
      context.legs.push({ kind: spec.kind, way: pts, straight: true, exits: [start, end], convoy: true });
      continue;
    }
    const way: Pair[] = [], exits: ExitPoint[] = [];
    const via = (spec.via || []).map((coordinates) => frac(context, coordinates));
    const exitAt = (side: string, near: readonly number[]): Pair => {
      const progress = side === 'w' || side === 'e' ? near[1] / context.h : near[0] / context.w;
      const point = borderPoint(context, side, progress + rng.range(-0.08, 0.08));
      exits.push(point);
      return [point.x, point.y];
    };
    const linked = spec.site !== undefined ? context.sites.find((settlement) => settlement.def === context.recipe.sites[spec.site!]) : null;
    if (spec.site !== undefined && !linked) continue;
    const first: Pair | null = linked ? [linked.x, linked.y] : spec.from ? frac(context, spec.from) : null;
    const anchorPt = first || via[0] || [context.w / 2, context.h / 2];
    if (spec.exit && !spec.from) way.push(exitAt(spec.exit, anchorPt));
    if (first) way.push(first);
    way.push(...via);
    if (spec.to) way.push(typeof spec.to === 'string' ? exitAt(spec.to, way[way.length - 1]) : frac(context, spec.to));
    if (spec.exit && spec.from) way.push(exitAt(spec.exit, first!));
    const sweep = spec.sweep && sweepOut(context, ...way.slice(-2) as [Pair, Pair], spec.sweep);
    if (sweep) exits.push(sweep.exit);
    context.legs.push({ kind: spec.kind, way, sweep: sweep?.pts, steep: spec.steep, straight: spec.kind === 'rail', exits, link: !!spec.link, spec });
  }
  for (const [side, progress, turn = 0] of (context.recipe.valleys ?? []) as [string, number, number?][]) {
    const { x: positionX, y: positionY, dx, dy } = borderPoint(context, side, progress), cosine = Math.cos(turn), sine = Math.sin(turn);
    context.passes.push({ x: positionX, y: positionY, dx: dx * cosine - dy * sine, dy: dx * sine + dy * cosine, half: RELIEF.passWidth });
  }
  for (const leg of context.legs) {
    for (const exitPoint of leg.exits) context.passes.push({ x: exitPoint.x, y: exitPoint.y, dx: exitPoint.dx, dy: exitPoint.dy, half: RELIEF.passWidth, road: true });
    leg.way.forEach((coordinates, index) => {
      const settlement = siteAt(context, coordinates);
      if (!settlement || !GRID_TYPES.includes(settlement.type)) return;
      settlement.through ??= leg.kind;
      if (settlement.axis !== null) return;
      const otherCoordinates = leg.way[Math.max(0, index - 1)], currentCoordinates = leg.way[Math.min(leg.way.length - 1, index + 1)];
      settlement.axis = Math.atan2(currentCoordinates[1] - otherCoordinates[1], currentCoordinates[0] - otherCoordinates[0]);
    });
  }
  for (const settlement of context.sites) if (settlement.axis === null) settlement.axis = settlement.rot;
}
