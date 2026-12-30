import type { Point } from '../../../core/math.ts';
import type { Context, Frame, PieceSpec, Placement, Scenery, Street } from '../types.ts';
// Shared settlement helpers: local frames, lines of segments (fences, walls, sandbags), house lots, parked cars, lots along roads.
import { VILLAGE, TOWN, SETPIECES, OBSTACLE_SIZE, WORLDGEN } from '../../../config/world/worldgen.ts';
import { usualStyles } from '../../../config/world/catalog.ts';
import { polyLength, alongPoly } from '../grid.ts';
import { ANYWHERE, makeObstacle, canPlace, commitObstacle, place, addDecor } from '../place.ts';

/** [x, y] -> {x, y} for obstacle specs. */
export const xy = ([positionX, positionY]: readonly number[]) => ({ x: positionX, y: positionY });

/** Local frame: (u, v) -> world [x, y] around (cx, cy) rotated by rot. */
export function frame(cx: number, cy: number, rot: number): Frame {
  const cosine = Math.cos(rot), sine = Math.sin(rot);
  return (offsetX, offsetY) => [cx + offsetX * cosine - offsetY * sine, cy + offsetX * sine + offsetY * cosine];
}

/**
 * Segments of `kind` along a-b (touching, one group), each placed only if it passes the placement test; `gaps` are openings
 * [{t (0..1 centre), w}]. Returns the placed segments.
 */
interface LotBounds { cu: number; cv: number; bw: number; bh: number }
interface LotOptions extends PieceSpec {
  seg?: number; overlap?: number; gaps?: { t: number; w: number }[]; force?: boolean; place?: Placement; skeleton?: number;
  yard?: number; setback?: number; frontage?: number; fenceChance?: number; carChance?: number; depth0?: number;
  touch?: number; order?: number[][]; n?: number;
}
interface LotSpec extends PieceSpec { kind: string; width: number[]; depth: number[]; setback?: number; neon?: number }
export function lineOf(context: Context, kind: string, ax: number, ay: number, bx: number, by: number, opts: LotOptions = {}) {
  const len = Math.hypot(bx - ax, by - ay), rot = Math.atan2(by - ay, bx - ax), seg = opts.seg ?? 90, group = opts.group ?? context.groupSeq++;
  const count = Math.max(1, Math.round(len / seg)), placed = [], size = OBSTACLE_SIZE[kind];
  for (let slot = 0; slot < count; slot++) {
    const t0 = slot / count, t1 = (slot + 1) / count, tm = (t0 + t1) / 2;
    if ((opts.gaps || []).some((group) => Math.abs(tm - group.t) * len < group.w / 2 + (len / count) / 2)) continue;
    const spec = { x: ax + (bx - ax) * tm, y: ay + (by - ay) * tm, rot, hw: len / count / 2 + (opts.overlap ?? 1), hh: opts.hh ?? size.hh![0],
      style: opts.style, group, height: opts.height, shots: opts.shots };
    const scenery = makeObstacle(context, kind, spec);
    if (opts.force || canPlace(context, scenery, opts.place)) placed.push(commitObstacle(context, scenery));
  }
  return placed;
}

/** Pick a style for a kind from a list (falls back to any catalog style). */
const styleOf = (context: Context, kind: string, list: readonly string[]) => context.rng.pick(list?.length ? list : usualStyles(kind) ?? [undefined]);

/** A parked or abandoned car (maybe with a skeleton inside). */
export function addCar(context: Context, positionX: number, positionY: number, rot: number, opts: LotOptions = {}) {
  const scenery = place(context, 'car', {
    x: positionX, y: positionY, rot, style: opts.style ?? styleOf(context, 'car', TOWN.carStyles), group: opts.group,
  }, opts.place ?? ANYWHERE);
  if (scenery && context.rng.chance(opts.skeleton ?? SETPIECES.carSkeleton)) addDecor(context, 'skeleton', positionX, positionY, rot, { keep: true });
  return scenery;
}

/**
 * Walk a road and call fn(x, y, rot, side) at lot centres on both sides: centre at road half + offset(side) from the centreline,
 * rot facing along the road. Stops within the radius around (cx, cy) when given.
 */
export function lotsAlong(
  context: Context, rd: Street, step: number, offset: (side: number) => number,
  fn: (positionX: number, positionY: number, rotation: number, side: number, point: Point) => void,
  area?: { x: number, y: number, r: number }
) {
  const cum = polyLength(rd.pts), total = cum[cum.length - 1];
  for (const side of [-1, 1]) {
    for (let otherStep = step / 2 + context.rng.range(0, step * 0.3); otherStep < total - step / 3; otherStep += step) {
      const point = alongPoly(rd.pts, cum, otherStep), off = rd.half + offset(side);
      const positionX = point.x - point.ty * side * off, positionY = point.y + point.tx * side * off;
      if (area && Math.hypot(positionX - area.x, positionY - area.y) > area.r) continue;
      fn(positionX, positionY, Math.atan2(point.ty, point.tx), side, point);
    }
  }
}

/**
 * A house lot whose front edge sits at (x, y) facing a road (rot along the road; side = which side of the road the lot is on).
 * The house goes first; the back fence, garden rows, yard tree, car, mailbox and flowers follow where they fit.
 */
export function houseLot(context: Context, positionX: number, positionY: number, rot: number, side: number, opts: LotOptions = {}) {
  const rng = context.rng, style = opts.style ?? rng.pick(VILLAGE.styles), sz = OBSTACLE_SIZE.house;
  const hw = opts.hw ?? rng.range(...sz.hw), hh = opts.hh ?? rng.range(...sz.hh);
  // local frame: origin at the lot front, u along the road, v away from it (house spans v = 0 .. 2 hh)
  const nx = -Math.sin(rot) * side, ny = Math.cos(rot) * side, ux = Math.cos(rot), uy = Math.sin(rot);
  const at: Frame = (offsetX: number, offsetY: number) => [positionX + ux * offsetX + nx * offsetY, positionY + uy * offsetX + ny * offsetY];
  const house = place(context, opts.kind ?? 'house', { ...xy(at(0, hh)), rot, hw, hh, style, height: opts.height }, opts.place);
  if (!house) return null;
  const back = 2 * hh, yard = opts.yard ?? VILLAGE.yard + 100;
  addDecor(context, 'mailbox', ...at(hw * 0.7, -Math.max(10, (opts.setback ?? VILLAGE.setback) * 0.6)), rot);
  for (let slot = 0, count = rng.int(0, 3); slot < count; slot++) addDecor(context, 'flowers', ...at(rng.range(-hw, hw), -8), rng.next() * 6);
  if (yard > 0 && rng.chance(opts.fenceChance ?? VILLAGE.yardChance)) {
    const half = Math.min((opts.frontage ?? VILLAGE.frontage) / 2 - 32, hw + 60);
    const fence = lineOf(context, 'fence', ...at(-half, back + yard), ...at(half, back + yard), { style: rng.pick(VILLAGE.fence), hh: 3, place: opts.place });
    if (fence.length && rng.chance(VILLAGE.garden)) {
      const crop = rng.pick(['cabbage', 'cabbage', 'corn']);
      for (let slot = 0; slot < 2; slot++) addDecor(context, 'crop', ...at(rng.range(-hw, hw) * 0.5, back + 40 + slot * 24), rot, { len: Math.round(hw * 0.9), style: crop });
    }
  }
  if (yard > 0 && rng.chance(VILLAGE.treeChance)) {
    place(context, 'tree', { ...xy(at(rng.chance(0.5) ? -hw * 0.6 : hw * 0.6, back + 80)), style: rng.pick(context.biome.nature.trees) }, opts.place);
  }
  if (style === 'farmhouse' && rng.chance(0.5)) addDecor(context, 'haybale', ...at(-hw - 30, hh * 1.3), rng.next() * 6);
  if (rng.chance(0.4)) addDecor(context, 'log', ...at(hw + 22, hh * 1.5), rot + 1.57);
  if (rng.chance(opts.carChance ?? 0.3)) addCar(context, ...at((hw + 64 + 12) * (rng.chance(0.5) ? 1 : -1), 26), rot + Math.PI / 2 + rng.range(-0.1, 0.1));
  return house;
}

/**
 * Buildings around the edges of a block (frame `at`, rotation rot, block {cu, cv, bw, bh}), fronts on the streets, the
 * courtyard left open: long edges first, then the short edges between them, leaving walkable openings at every corner.
 * pick(k, edge) -> {kind, style?, width: [a, b], depth: [a, b], height?, setback?, neon?} or null; opts {setback, order (edge
 * vectors, first two get the full length), depth0, touch, place}.
 */
export function perimeterLots(context: Context, at: Frame, rot: number, lotBounds: LotBounds, pick: (index: number, edge: number[]) => LotSpec | null, opts: LotOptions = {}) {
  const rng = context.rng, gap = WORLDGEN.passage, setback = opts.setback ?? 0, placed: Scenery[] = [];
  const longU = lotBounds.bw >= lotBounds.bh, edges = opts.order ?? (longU ? [[0, -1], [0, 1], [-1, 0], [1, 0]] : [[-1, 0], [1, 0], [0, -1], [0, 1]]);
  let depthA = opts.depth0 ?? 0, pair = null; // the two first edges face away from each other: split by a passage or back to back
  edges.forEach(([eu, ev], index) => {
    const alongU = ev !== 0, len = alongU ? lotBounds.bw : lotBounds.bh, reserve = index < 2 ? Math.max(setback, WORLDGEN.cornerInset) : depthA + gap;
    const end = len / 2 - reserve;
    let group = context.groupSeq++;
    for (let step = -len / 2 + reserve; step < end - 50;) {
      const spec = pick(index, [eu, ev]);
      if (!spec) break;
      const sb = spec.setback ?? setback, width = Math.min(rng.range(spec.width[0], spec.width[1]), end - step);
      let depth = rng.range(spec.depth[0], spec.depth[1]);
      if (width < spec.width[0] * 0.8) break;
      if (index < 2) {
        const room = (alongU ? lotBounds.bh : lotBounds.bw) - 2 * sb;
        pair ??= { split: (room - gap) / 2 >= spec.depth[0] * 0.75, group: context.groupSeq++ };
        if (pair.split) depth = Math.min(depth, (room - gap) / 2);
        else { depth = room / 2 + 1; group = pair.group; }
      }
      const along = step + width / 2, inward = (alongU ? lotBounds.bh : lotBounds.bw) / 2 - sb - depth / 2;
      const offsetX = alongU ? lotBounds.cu + along : lotBounds.cu + eu * inward, offsetY = alongU ? lotBounds.cv + ev * inward : lotBounds.cv + along;
      const brot = rot + (alongU ? (ev > 0 ? Math.PI : 0) : (eu > 0 ? Math.PI / 2 : -Math.PI / 2));
      const scenery = place(context, spec.kind, { ...xy(at(offsetX, offsetY)), rot: brot, hw: width / 2, hh: depth / 2, style: spec.style, height: spec.height, group }, opts.place);
      if (scenery) {
        placed.push(scenery);
        if (index < 2) depthA = Math.max(depthA, sb + depth);
        const fu = alongU ? offsetX : offsetX + eu * (depth / 2 + 10), fv = alongU ? offsetY + ev * (depth / 2 + 10) : offsetY;
        if (spec.kind === 'house') addDecor(context, rng.chance(0.6) ? 'mailbox' : 'flowers', ...at(fu, fv), brot);
        if (spec.neon && rng.chance(spec.neon)) addDecor(context, 'neon', ...at(fu, fv), brot, { style: rng.pick(['pink', 'cyan', 'amber', 'green']), keep: true });
      }
      step += width + (rng.chance(opts.touch ?? 0.5) ? 0 : rng.range(...WORLDGEN.lotGap));
    }
  });
  return placed;
}

/**
 * Fill a block's inner yard (the area inside the perimeter rows) with trees, bushes, sheds, parked cars and garden rows;
 * every piece passes the placement test, so walkways stay open.
 */
export function courtyard(context: Context, at: Frame, rot: number, lotBounds: LotBounds, opts: LotOptions = {}) {
  const rng = context.rng, count = opts.n ?? rng.int(...WORLDGEN.courtyard), trees = context.biome.nature.trees;
  for (let slot = 0; slot < count; slot++) {
    const offsetX = lotBounds.cu + rng.range(-0.32, 0.32) * lotBounds.bw, offsetY = lotBounds.cv + rng.range(-0.32, 0.32) * lotBounds.bh, [positionX, positionY] = at(offsetX, offsetY), roll = rng.next();
    if (roll < 0.45) place(context, 'tree', { x: positionX, y: positionY, style: rng.pick(trees) });
    else if (roll < 0.6) place(context, 'bush', { x: positionX, y: positionY, style: context.biome.nature.bush });
    else if (roll < 0.72) place(context, 'greenhouse', { x: positionX, y: positionY, rot: rot + rng.range(-0.2, 0.2), hw: 34, hh: 20, height: 26 });
    else if (roll < 0.84) addCar(context, positionX, positionY, rot + rng.range(-1.6, 1.6), { place: undefined });
    else addDecor(context, 'crop', positionX, positionY, rot, { len: 70, style: rng.pick(['cabbage', 'corn']) });
    if (rng.chance(0.3)) addDecor(context, rng.pick(['barrel', 'trash', 'log', 'flowers', 'tire']), positionX + rng.range(-40, 40), positionY + rng.range(-40, 40), rng.next() * 6);
  }
}
