// Layout planning: settlement sites (recipe positions or random spots that respect anchors), road legs and their exits
// (passes through the mountains), and the axis each grid settlement aligns to.
import { PLAN, RELIEF, VILLAGE, FARMSTEAD, TOWN, CITY, INDUSTRIAL, OUTPOST, MINING, RUINS } from '../../config/worldgen.js';
import { MAP_RULES } from '../../config/maps.js';
import { clamp } from '../../core/math.js';
import { ANCHOR_CLEAR, anchorCircles, inArena } from './context.js';

/** Template radius range per settlement type. */
export const RADIUS = { village: VILLAGE.radius, farmstead: FARMSTEAD.radius, town: TOWN.radius, city: CITY.radius, industrial: INDUSTRIAL.radius,
  outpost: OUTPOST.radius, mining: MINING.radius, ruins: RUINS.radius };
/** Settlement types laid out on a straight axis (roads pass through them as a straight chord). */
export const GRID_TYPES = ['town', 'city', 'industrial', 'outpost'];

/** Points (with radii) a random site must stay clear of. */
export function siteAvoid(ctx) {
  const { structures, nests, bossSpawn } = ANCHOR_CLEAR, wide = ctx.keepouts.filter((k) => k.r > PLAN.wideKeepout);
  return [
    ...anchorCircles(ctx.anchors, { structures, nests: nests + PLAN.fromSwarm, bossSpawn: bossSpawn + PLAN.fromSwarm }),
    ...wide.map((k) => [k.ax, k.ay, k.r]),
  ];
}

/** Build a site record. */
export function makeSite(ctx, def, x, y, r) {
  const rng = ctx.rng;
  return { type: def.type, x, y, r, rot: def.rot ?? rng.range(-Math.PI, Math.PI), axis: def.axis ?? null, main: !!def.main, def,
    allowRiver: def.type === 'city' || def.type === 'town' || def.type === 'village', pads: [], name: '', ports: [] };
}

/** Pick a radius for a site definition. */
function siteRadius(ctx, def) {
  const range = RADIUS[def.type];
  return def.r ?? ctx.rng.range(range[0], range[1]);
}

/**
 * A random point at least `margin` inside the arena for which free(x, y) holds: the first one found, or with score(x, y) the
 * best of all tries. null when there is none.
 */
export function findSpot(ctx, margin, free, { tries = PLAN.siteTries, score } = {}) {
  const m = Math.min(margin, ctx.w / 2 - 1);
  let best = null, top = -Infinity;
  for (let t = 0; t < tries; t++) {
    const x = ctx.rng.range(m, ctx.w - m), y = ctx.rng.range(m, ctx.h - m);
    if (!free(x, y)) continue;
    if (!score) return [x, y];
    const s = score(x, y);
    if (s > top) { top = s; best = [x, y]; }
  }
  return best;
}

/** A free random spot for a recipe site of radius r. */
function randomSpot(ctx, r) {
  const avoid = siteAvoid(ctx), [px, py] = ctx.anchors.player;
  return findSpot(ctx, PLAN.siteEdge + r * 0.4, (x, y) => !avoid.some(([ax, ay, ar]) => Math.hypot(x - ax, y - ay) < ar + r * 0.5)
    && Math.hypot(x - px, y - py) >= MAP_RULES.startClear + r * 0.6
    && !ctx.sites.some((s) => Math.hypot(x - s.x, y - s.y) < s.r + r + PLAN.siteGap));
}

/** Turn recipe.sites into ctx.sites (positions as fractions, or random when `at` is missing). */
export function planSites(ctx) {
  for (const def of ctx.recipe.sites || []) {
    const r = siteRadius(ctx, def);
    const at = def.at ? [def.at[0] * ctx.w, def.at[1] * ctx.h] : randomSpot(ctx, r);
    if (at) ctx.sites.push(makeSite(ctx, def, at[0], at[1], r));
  }
}

/** Point on the arena border for a side letter near the fraction `t` along it, with the outward direction. */
function borderPoint(ctx, side, t) {
  const u = clamp(t, 0.15, 0.85);
  if (side === 'w') return { x: 0, y: u * ctx.h, dx: -1, dy: 0 };
  if (side === 'e') return { x: ctx.w, y: u * ctx.h, dx: 1, dy: 0 };
  if (side === 'n') return { x: u * ctx.w, y: 0, dx: 0, dy: -1 };
  return { x: u * ctx.w, y: ctx.h, dx: 0, dy: 1 };
}

const frac = (ctx, p) => [p[0] * ctx.w, p[1] * ctx.h];

/** The site (if any) whose centre is within a few units of point p. */
const siteAt = (ctx, p) => ctx.sites.find((s) => Math.hypot(s.x - p[0], s.y - p[1]) < 5);

/** The rest of a road that leaves its last two points `a`, `b` in one bend (spec.sweep): its points up to the border, and the exit there {x, y, dx, dy}. */
function sweepOut(ctx, a, b, { ahead, r, turn }) {
  const pts = [], end = (turn * Math.PI) / 180, side = Math.sign(turn), STEP = 40;
  let [x, y] = b, way = Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let s = 0, bent = 0; inArena(ctx, x, y, 0); s += STEP) {
    const by = s < ahead ? 0 : Math.min(STEP / r, Math.abs(end) - bent) * side;
    bent += Math.abs(by);
    way += by;
    x += Math.cos(way) * STEP;
    y += Math.sin(way) * STEP;
    pts.push([x, y]);
  }
  return { pts, exit: { x, y, dx: Math.cos(way), dy: Math.sin(way), on: true } };
}

/**
 * Resolve recipe.roads into legs: ctx.legs [{kind, pts: [[x,y]...] (waypoints, A* between them), straight?, exits: [edge points]}].
 * A leg with a `sweep` [[x, y]...] goes on along that to its exit (sweepOut).
 * Exits register mountain passes, and so do recipe.valleys [[side, share of its length, how far it turns off (rad)]], which no road uses. Grid sites on a road get their axis from the road direction.
 */
export function planRoads(ctx) {
  const rng = ctx.rng;
  for (const spec of ctx.recipe.roads || []) {
    if (spec.convoy) {
      const { pts } = ctx.anchors.road, a = borderPoint(ctx, 'w', pts[0][1] / ctx.h), b = borderPoint(ctx, 'e', pts.at(-1)[1] / ctx.h);
      ctx.legs.push({ kind: spec.kind, way: pts, straight: true, exits: [a, b], convoy: true });
      continue;
    }
    const way = [], exits = [];
    const via = (spec.via || []).map((p) => frac(ctx, p));
    const exitAt = (side, near) => {
      const t = side === 'w' || side === 'e' ? near[1] / ctx.h : near[0] / ctx.w;
      const e = borderPoint(ctx, side, t + rng.range(-0.08, 0.08));
      exits.push(e);
      return [e.x, e.y];
    };
    const linked = spec.site !== undefined ? ctx.sites.find((q) => q.def === ctx.recipe.sites[spec.site]) : null;
    if (spec.site !== undefined && !linked) continue;
    const first = linked ? [linked.x, linked.y] : spec.from ? frac(ctx, spec.from) : null;
    const anchorPt = first || via[0] || [ctx.w / 2, ctx.h / 2];
    if (spec.exit && !spec.from) way.push(exitAt(spec.exit, anchorPt));
    if (first) way.push(first);
    way.push(...via);
    if (spec.to) way.push(typeof spec.to === 'string' ? exitAt(spec.to, way[way.length - 1]) : frac(ctx, spec.to));
    if (spec.exit && spec.from) way.push(exitAt(spec.exit, first));
    const sweep = spec.sweep && sweepOut(ctx, ...way.slice(-2), spec.sweep);
    if (sweep) exits.push(sweep.exit);
    ctx.legs.push({ kind: spec.kind, way, sweep: sweep?.pts, steep: spec.steep, straight: spec.kind === 'rail', exits, link: !!spec.link, spec });
  }
  for (const [side, t, turn = 0] of ctx.recipe.valleys ?? []) {
    const { x, y, dx, dy } = borderPoint(ctx, side, t), c = Math.cos(turn), s = Math.sin(turn);
    ctx.passes.push({ x, y, dx: dx * c - dy * s, dy: dx * s + dy * c, half: RELIEF.passWidth });
  }
  for (const leg of ctx.legs) {
    for (const e of leg.exits) ctx.passes.push({ x: e.x, y: e.y, dx: e.dx, dy: e.dy, half: RELIEF.passWidth, road: true });
    leg.way.forEach((p, i) => {
      const s = siteAt(ctx, p);
      if (!s || !GRID_TYPES.includes(s.type)) return;
      s.through ??= leg.kind;
      if (s.axis !== null) return;
      const a = leg.way[Math.max(0, i - 1)], b = leg.way[Math.min(leg.way.length - 1, i + 1)];
      s.axis = Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
  }
  for (const s of ctx.sites) if (s.axis === null) s.axis = s.rot;
}
