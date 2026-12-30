// Shared settlement helpers: local frames, lines of segments (fences, walls, sandbags), house lots, parked cars, lots along roads.
import { VILLAGE, TOWN, SETPIECES, OBSTACLE_SIZE, WORLDGEN } from '../../../config/worldgen.js';
import { usualStyles } from '../../../config/catalog.js';
import { polyLength, alongPoly } from '../grid.js';
import { ANYWHERE, makeObstacle, canPlace, commitObstacle, place, addDecor } from '../place.js';

/** [x, y] -> {x, y} for obstacle specs. */
export const xy = ([x, y]) => ({ x, y });

/** Local frame: (u, v) -> world [x, y] around (cx, cy) rotated by rot. */
export function frame(cx, cy, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
}

/**
 * Segments of `kind` along a-b (touching, one group), each placed only if it passes the placement test; `gaps` are openings
 * [{t (0..1 centre), w}]. Returns the placed segments.
 */
export function lineOf(ctx, kind, ax, ay, bx, by, opts = {}) {
  const len = Math.hypot(bx - ax, by - ay), rot = Math.atan2(by - ay, bx - ax), seg = opts.seg ?? 90, group = opts.group ?? ctx.groupSeq++;
  const n = Math.max(1, Math.round(len / seg)), placed = [], size = OBSTACLE_SIZE[kind];
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n, tm = (t0 + t1) / 2;
    if ((opts.gaps || []).some((g) => Math.abs(tm - g.t) * len < g.w / 2 + (len / n) / 2)) continue;
    const spec = { x: ax + (bx - ax) * tm, y: ay + (by - ay) * tm, rot, hw: len / n / 2 + (opts.overlap ?? 1), hh: opts.hh ?? size.hh[0],
      style: opts.style, group, height: opts.height, shots: opts.shots };
    const o = makeObstacle(ctx, kind, spec);
    if (opts.force || canPlace(ctx, o, opts.place)) placed.push(commitObstacle(ctx, o));
  }
  return placed;
}

/** Pick a style for a kind from a list (falls back to any catalog style). */
const styleOf = (ctx, kind, list) => ctx.rng.pick(list?.length ? list : usualStyles(kind) ?? [undefined]);

/** A parked or abandoned car (maybe with a skeleton inside). */
export function addCar(ctx, x, y, rot, opts = {}) {
  const o = place(ctx, 'car', {
    x, y, rot, style: opts.style ?? styleOf(ctx, 'car', TOWN.carStyles), group: opts.group,
  }, opts.place ?? ANYWHERE);
  if (o && ctx.rng.chance(opts.skeleton ?? SETPIECES.carSkeleton)) addDecor(ctx, 'skeleton', x, y, rot, { keep: true });
  return o;
}

/**
 * Walk a road and call fn(x, y, rot, side) at lot centres on both sides: centre at road half + offset(side) from the centreline,
 * rot facing along the road. Stops within the radius around (cx, cy) when given.
 */
export function lotsAlong(ctx, rd, step, offset, fn, area) {
  const cum = polyLength(rd.pts), total = cum[cum.length - 1];
  for (const side of [-1, 1]) {
    for (let s = step / 2 + ctx.rng.range(0, step * 0.3); s < total - step / 3; s += step) {
      const p = alongPoly(rd.pts, cum, s), off = rd.half + offset(side);
      const x = p.x - p.ty * side * off, y = p.y + p.tx * side * off;
      if (area && Math.hypot(x - area.x, y - area.y) > area.r) continue;
      fn(x, y, Math.atan2(p.ty, p.tx), side, p);
    }
  }
}

/**
 * A house lot whose front edge sits at (x, y) facing a road (rot along the road; side = which side of the road the lot is on).
 * The house goes first; the back fence, garden rows, yard tree, car, mailbox and flowers follow where they fit.
 */
export function houseLot(ctx, x, y, rot, side, opts = {}) {
  const rng = ctx.rng, V = VILLAGE, style = opts.style ?? rng.pick(V.styles), sz = OBSTACLE_SIZE.house;
  const hw = opts.hw ?? rng.range(...sz.hw), hh = opts.hh ?? rng.range(...sz.hh);
  // local frame: origin at the lot front, u along the road, v away from it (house spans v = 0 .. 2 hh)
  const nx = -Math.sin(rot) * side, ny = Math.cos(rot) * side, ux = Math.cos(rot), uy = Math.sin(rot);
  const at = (u, v) => [x + ux * u + nx * v, y + uy * u + ny * v];
  const house = place(ctx, opts.kind ?? 'house', { ...xy(at(0, hh)), rot, hw, hh, style, height: opts.height }, opts.place);
  if (!house) return null;
  const back = 2 * hh, yard = opts.yard ?? V.yard + 100;
  addDecor(ctx, 'mailbox', ...at(hw * 0.7, -Math.max(10, (opts.setback ?? V.setback) * 0.6)), rot);
  for (let k = 0, n = rng.int(0, 3); k < n; k++) addDecor(ctx, 'flowers', ...at(rng.range(-hw, hw), -8), rng.next() * 6);
  if (yard > 0 && rng.chance(opts.fenceChance ?? V.yardChance)) {
    const half = Math.min((opts.frontage ?? V.frontage) / 2 - 32, hw + 60);
    const fence = lineOf(ctx, 'fence', ...at(-half, back + yard), ...at(half, back + yard), { style: rng.pick(V.fence), hh: 3, place: opts.place });
    if (fence.length && rng.chance(V.garden)) {
      const crop = rng.pick(['cabbage', 'cabbage', 'corn']);
      for (let k = 0; k < 2; k++) addDecor(ctx, 'crop', ...at(rng.range(-hw, hw) * 0.5, back + 40 + k * 24), rot, { len: Math.round(hw * 0.9), style: crop });
    }
  }
  if (yard > 0 && rng.chance(V.treeChance)) {
    place(ctx, 'tree', { ...xy(at(rng.chance(0.5) ? -hw * 0.6 : hw * 0.6, back + 80)), style: rng.pick(ctx.biome.nature.trees) }, opts.place);
  }
  if (style === 'farmhouse' && rng.chance(0.5)) addDecor(ctx, 'haybale', ...at(-hw - 30, hh * 1.3), rng.next() * 6);
  if (rng.chance(0.4)) addDecor(ctx, 'log', ...at(hw + 22, hh * 1.5), rot + 1.57);
  if (rng.chance(opts.carChance ?? 0.3)) addCar(ctx, ...at((hw + 64 + 12) * (rng.chance(0.5) ? 1 : -1), 26), rot + Math.PI / 2 + rng.range(-0.1, 0.1));
  return house;
}

/**
 * Buildings around the edges of a block (frame `at`, rotation rot, block {cu, cv, bw, bh}), fronts on the streets, the
 * courtyard left open: long edges first, then the short edges between them, leaving walkable openings at every corner.
 * pick(k, edge) -> {kind, style?, width: [a, b], depth: [a, b], height?, setback?, neon?} or null; opts {setback, order (edge
 * vectors, first two get the full length), depth0, touch, place}.
 */
export function perimeterLots(ctx, at, rot, b, pick, opts = {}) {
  const rng = ctx.rng, gap = WORLDGEN.passage, setback = opts.setback ?? 0, placed = [];
  const longU = b.bw >= b.bh, edges = opts.order ?? (longU ? [[0, -1], [0, 1], [-1, 0], [1, 0]] : [[-1, 0], [1, 0], [0, -1], [0, 1]]);
  let depthA = opts.depth0 ?? 0, pair = null; // the two first edges face away from each other: split by a passage or back to back
  edges.forEach(([eu, ev], k) => {
    const alongU = ev !== 0, len = alongU ? b.bw : b.bh, reserve = k < 2 ? Math.max(setback, WORLDGEN.cornerInset) : depthA + gap;
    const end = len / 2 - reserve;
    let group = ctx.groupSeq++;
    for (let s = -len / 2 + reserve; s < end - 50;) {
      const spec = pick(k, [eu, ev]);
      if (!spec) break;
      const sb = spec.setback ?? setback, width = Math.min(rng.range(...spec.width), end - s);
      let depth = rng.range(...spec.depth);
      if (width < spec.width[0] * 0.8) break;
      if (k < 2) {
        const room = (alongU ? b.bh : b.bw) - 2 * sb;
        pair ??= { split: (room - gap) / 2 >= spec.depth[0] * 0.75, group: ctx.groupSeq++ };
        if (pair.split) depth = Math.min(depth, (room - gap) / 2);
        else { depth = room / 2 + 1; group = pair.group; }
      }
      const along = s + width / 2, inward = (alongU ? b.bh : b.bw) / 2 - sb - depth / 2;
      const u = alongU ? b.cu + along : b.cu + eu * inward, v = alongU ? b.cv + ev * inward : b.cv + along;
      const brot = rot + (alongU ? (ev > 0 ? Math.PI : 0) : (eu > 0 ? Math.PI / 2 : -Math.PI / 2));
      const o = place(ctx, spec.kind, { ...xy(at(u, v)), rot: brot, hw: width / 2, hh: depth / 2, style: spec.style, height: spec.height, group }, opts.place);
      if (o) {
        placed.push(o);
        if (k < 2) depthA = Math.max(depthA, sb + depth);
        const fu = alongU ? u : u + eu * (depth / 2 + 10), fv = alongU ? v + ev * (depth / 2 + 10) : v;
        if (spec.kind === 'house') addDecor(ctx, rng.chance(0.6) ? 'mailbox' : 'flowers', ...at(fu, fv), brot);
        if (spec.neon && rng.chance(spec.neon)) addDecor(ctx, 'neon', ...at(fu, fv), brot, { style: rng.pick(['pink', 'cyan', 'amber', 'green']), keep: true });
      }
      s += width + (rng.chance(opts.touch ?? 0.5) ? 0 : rng.range(...WORLDGEN.lotGap));
    }
  });
  return placed;
}

/**
 * Fill a block's inner yard (the area inside the perimeter rows) with trees, bushes, sheds, parked cars and garden rows;
 * every piece passes the placement test, so walkways stay open.
 */
export function courtyard(ctx, at, rot, b, opts = {}) {
  const rng = ctx.rng, n = opts.n ?? rng.int(...WORLDGEN.courtyard), trees = ctx.biome.nature.trees;
  for (let k = 0; k < n; k++) {
    const u = b.cu + rng.range(-0.32, 0.32) * b.bw, v = b.cv + rng.range(-0.32, 0.32) * b.bh, [x, y] = at(u, v), roll = rng.next();
    if (roll < 0.45) place(ctx, 'tree', { x, y, style: rng.pick(trees) });
    else if (roll < 0.6) place(ctx, 'bush', { x, y, style: ctx.biome.nature.bush });
    else if (roll < 0.72) place(ctx, 'greenhouse', { x, y, rot: rot + rng.range(-0.2, 0.2), hw: 34, hh: 20, height: 26 });
    else if (roll < 0.84) addCar(ctx, x, y, rot + rng.range(-1.6, 1.6), { place: undefined });
    else addDecor(ctx, 'crop', x, y, rot, { len: 70, style: rng.pick(['cabbage', 'corn']) });
    if (rng.chance(0.3)) addDecor(ctx, rng.pick(['barrel', 'trash', 'log', 'flowers', 'tire']), x + rng.range(-40, 40), y + rng.range(-40, 40), rng.next() * 6);
  }
}
