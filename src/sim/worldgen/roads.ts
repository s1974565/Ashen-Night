import type { Context, ExitPoint, Leg, Settlement, Street, StreetOptions } from './types.ts';
// Roads: legs routed by A* over a coarse cost grid (slope, rivers, lakes, settlements, bases), straight chords through grid
// settlements, exits through mountain passes, height profiles that follow the ground, bridges over rivers with barriers,
// surface paint and furniture (street lamps, power poles with cables).
import { ROADS, WATER } from '../../config/world/worldgen.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { SLICE } from '../../config/game.ts';
import { chaikin } from '../../core/curve.ts';
import { MinHeap } from '../../core/heap.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { closestOnSeg } from '../../core/geom.ts';
import { stampSegment, stampShape, resample, polyLength, alongPoly, round1 } from './grid.ts';
import { MASK, WATER_CLASS, baseGround, cellIndex, inArena } from './context.ts';
import { hAt } from './heightfield.ts';
import { makeObstacle, commitObstacle, addDecor } from './place.ts';
import { GRID_TYPES } from './plan.ts';

// ---------- A* ----------

/** Per-node travel cost over the arena (Infinity in lakes). */
function* costGrid(context: Context) {
  const cell = ROADS.gridCell, cols = Math.ceil(context.w / cell) + 1, rows = Math.ceil(context.h / cell) + 1, cost = new Float32Array(cols * rows);
  const bases = baseGround(context.anchors);
  const grids = context.sites.filter((settlement) => !['village', 'ruins'].includes(settlement.type));
  for (let row = 0, index = 0; row < rows; row++) {
    for (let column = 0; column < cols; column++, index++) {
      const positionX = Math.min(column * cell, context.w), positionY = Math.min(row * cell, context.h), end = cell / 2;
      const gx = (hAt(context, positionX + end, positionY) - hAt(context, positionX - end, positionY)) / cell, gy = (hAt(context, positionX, positionY + end) - hAt(context, positionX, positionY - end)) / cell;
      let slot = 1 + ROADS.slopeCost * (gx * gx + gy * gy);
      const wc = context.wclass[cellIndex(context, positionX, positionY)];
      if (wc >= WATER_CLASS.SHALLOW) slot = context.lakes.some((lake) => Math.hypot(positionX - lake.x, positionY - lake.y) < lake.r * 1.5) ? Infinity : slot + ROADS.riverCost;
      for (const settlement of grids) if (Math.hypot(positionX - settlement.x, positionY - settlement.y) < settlement.r * (GRID_TYPES.includes(settlement.type) ? 0.8 : 0.95)) slot += ROADS.siteCost;
      if (bases.some((currentEnd) => Math.hypot(positionX - currentEnd.x, positionY - currentEnd.y) < currentEnd.r)) slot += ROADS.siteCost;
      if (Math.min(positionX, positionY, context.w - positionX, context.h - positionY) < 140) slot += ROADS.edgeCost;
      cost[index] = slot;
    }
    yield;
  }
  return { cell, cols, rows, cost };
}

interface RouteGrid { cell: number; cols: number; rows: number; cost: Float32Array }
const nodeOf = (routeGrid: RouteGrid, positionX: number, positionY: number) => clamp(
  Math.round(positionY / routeGrid.cell), 0, routeGrid.rows - 1
) * routeGrid.cols + clamp(Math.round(positionX / routeGrid.cell), 0, routeGrid.cols - 1);

/** A* from node `start` to `goal` (node index) or to any node with goals[n] set; returns node list or null. */
function* astar(routeGrid: RouteGrid, start: number, goal: number, goals?: Uint8Array) {
  const count = routeGrid.cols * routeGrid.rows, gs = new Float32Array(count).fill(Infinity), from = new Int32Array(count).fill(-1), closed = new Uint8Array(count);
  const gx = goal % routeGrid.cols, gy = Math.floor(goal / routeGrid.cols);
  const open = new MinHeap();
  const hfun = (slot: number) => (goals ? 0 : Math.hypot((slot % routeGrid.cols) - gx, Math.floor(slot / routeGrid.cols) - gy) * routeGrid.cell);
  gs[start] = 0;
  open.push(hfun(start), start);
  for (let turn = 1; open.size; turn++) {
    if (turn % SLICE.nodes === 0) yield;
    const slot = open.pop();
    if (closed[slot]) continue;
    closed[slot] = 1;
    if (goals ? goals[slot] : slot === goal) {
      const path = [];
      for (let offset = slot; offset >= 0; offset = from[offset]) path.push(offset);
      return path.reverse();
    }
    const column = slot % routeGrid.cols, row = Math.floor(slot / routeGrid.cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = column + dc, rr = row + dr;
        if (cc < 0 || rr < 0 || cc >= routeGrid.cols || rr >= routeGrid.rows) continue;
        const candidate = rr * routeGrid.cols + cc;
        if (closed[candidate] || routeGrid.cost[candidate] === Infinity) continue;
        const ng = gs[slot] + Math.hypot(dc, dr) * routeGrid.cell * (routeGrid.cost[slot] + routeGrid.cost[candidate]) * 0.5;
        if (ng < gs[candidate]) { gs[candidate] = ng; from[candidate] = slot; open.push(ng + hfun(candidate), candidate); }
      }
    }
  }
  return null;
}

/** Smooth polyline from a node path with exact end points. */
function pathPoints(routeGrid: RouteGrid, path: number[], values: number[], otherValues: number[] | null) {
  const pts = path.filter((_, index) => index % ROADS.simplify === 0 || index === path.length - 1).map((slot) => [(slot % routeGrid.cols) * routeGrid.cell, Math.floor(slot / routeGrid.cols) * routeGrid.cell]);
  pts[0] = values;
  if (otherValues) pts[pts.length - 1] = otherValues;
  if (pts.length < 2) pts.push(otherValues || values);
  return chaikin(pts, ROADS.chaikin);
}

/** Mark nodes lying on existing roads (link targets), except the linking site's own streets. */
function roadGoals(routeGrid: RouteGrid, context: Context, site: Settlement | undefined) {
  const goals = new Uint8Array(routeGrid.cols * routeGrid.rows);
  for (const rd of context.roads) {
    if (site && rd.site === site) continue;
    for (const [positionX, positionY] of rd.pts) if (inArena(context, positionX, positionY, -routeGrid.cell)) goals[nodeOf(routeGrid, positionX, positionY)] = 1;
  }
  return goals;
}

/** Closest point on any existing road (not of `site`) to (x, y). */
function snapToRoads(context: Context, positionX: number, positionY: number, site: Settlement | undefined) {
  let best = null, bd = Infinity;
  for (const rd of context.roads) {
    if (site && rd.site === site) continue;
    for (let index = 1; index < rd.pts.length; index++) {
      const values = closestOnSeg(positionX, positionY, rd.pts[index - 1][0], rd.pts[index - 1][1], rd.pts[index][0], rd.pts[index][1]), distance = Math.hypot(values[0] - positionX, values[1] - positionY);
      if (distance < bd) { bd = distance; best = values; }
    }
  }
  return best;
}

// ---------- routing ----------

/** Outward extension from an edge exit through its pass; that of the convoy's road runs on straight, as the carriers do, and so does one that has swept out (e.on). */
function exitTail(context: Context, exitPoint: ExitPoint, straight?: boolean) {
  const px = -exitPoint.dy, py = exitPoint.dx, ph = context.rng.next() * 6, out: [number,number][] = [];
  for (let step = 100; step <= ROADS.exitOut + (exitPoint.dy > 0.7 ? context.onward : 0); step += 100) {
    const wig = straight ? 0 : Math.sin(step / 600 + ph) * 40 * smoothstep(0, 400, step);
    out.push([exitPoint.x + exitPoint.dx * step + px * wig, exitPoint.y + exitPoint.dy * step + py * wig]);
  }
  return out;
}

/** Replace waypoints at grid-site centres by the site's two axis ports; the hop between them is marked skip (its street carries it). */
function expandWay(context: Context, way: number[][]) {
  const out: {p: number[], skip?: boolean}[] = [], definition = (point: readonly number[], values: readonly number[]) => Math.hypot(point[0] - values[0], point[1] - values[1]);
  way.forEach((point, index) => {
    const settlement = context.sites.find((settlement) => (settlement.chord || settlement.passBy) && definition([settlement.x, settlement.y], point) < 5);
    if (!settlement) { out.push({ p: point }); return; }
    if (!settlement.chord) { out.push({ p: settlement.passBy! }); return; }
    const [coordinates, otherCoordinates] = settlement.chord, ref = index > 0 ? way[index - 1] : way[index + 1] || point, aNear = definition(coordinates, ref) <= definition(otherCoordinates, ref);
    const first = (index > 0) === aNear ? coordinates : otherCoordinates, second = first === coordinates ? otherCoordinates : coordinates;
    out.push({ p: first }, { p: second, skip: true });
  });
  return out;
}

/** Start point of a link leg: the site's port nearest to the network, or the given point. */
function linkStart(context: Context, point: number[], settlement: Settlement | undefined) {
  if (!settlement || !settlement.ports.length) return point;
  const target = snapToRoads(context, point[0], point[1], settlement) || [context.w / 2, context.h / 2];
  return settlement.ports.reduce((coordinates, otherCoordinates) => (Math.hypot(
    otherCoordinates[0] - target[0], otherCoordinates[1] - target[1]
  ) < Math.hypot(coordinates[0] - target[0], coordinates[1] - target[1]) ? otherCoordinates : coordinates));
}

/** Route every leg into ctx.roads. */
export function* routeRoads(context: Context) {
  const grid = yield* costGrid(context);
  for (const leg of context.legs) {
    let pts = [];
    if (leg.link) {
      const site = context.sites.find((settlement) => Math.hypot(settlement.x - leg.way[0][0], settlement.y - leg.way[0][1]) < 5);
      const values = linkStart(context, leg.way[0], site), path = context.roads.length ? yield* astar(grid, nodeOf(grid, values[0], values[1]), -1, roadGoals(grid, context, site)) : null;
      if (!path || path.length < 2) continue;
      const end = path[path.length - 1], otherValues = snapToRoads(context, (end % grid.cols) * grid.cell, Math.floor(end / grid.cols) * grid.cell, site);
      pts = pathPoints(grid, path, values, otherValues);
    } else {
      const way = expandWay(context, leg.way);
      for (let index = 1; index < way.length; index++) {
        const values = way[index - 1].p, otherValues = way[index].p;
        if (way[index].skip) {
          if (pts.length > 1) pushRoad(context, leg, pts);
          pts = [];
          continue;
        }
        const path = leg.straight ? null : yield* astar(grid, nodeOf(grid, values[0], values[1]), nodeOf(grid, otherValues[0], otherValues[1]));
        const seg = path ? pathPoints(grid, path, values, otherValues) : [values, otherValues];
        pts.push(...(pts.length ? seg.slice(1) : seg));
      }
      if (leg.straight && pts.length > 2) pts = chaikin(pts, 1);
      if (leg.sweep) pts.push(...leg.sweep);
    }
    if (pts.length < 2) continue;
    pushRoad(context, leg, pts);
  }
  for (const leg of context.legs) for (const exitPoint of leg.exits) attachExit(context, leg, exitPoint);
}

function pushRoad(context: Context, leg: Leg, pts: readonly (readonly number[])[]) {
  context.roads.push({ kind: leg.kind, half: ROADS.half[leg.kind as keyof typeof ROADS.half], pts: resample(pts, 40), leg, convoy: leg.convoy });
}

/** Extend the road that ends at exit e out through its pass. */
function attachExit(context: Context, leg: Leg, exitPoint: ExitPoint) {
  for (const rd of context.roads) {
    if (rd.leg !== leg) continue;
    const first = rd.pts[0], last = rd.pts[rd.pts.length - 1], tail = exitTail(context, exitPoint, leg.convoy || exitPoint.on);
    if (Math.hypot(first[0] - exitPoint.x, first[1] - exitPoint.y) < 30) { rd.pts = [...tail.reverse(), ...rd.pts]; return; }
    if (Math.hypot(last[0] - exitPoint.x, last[1] - exitPoint.y) < 30) { rd.pts = [...rd.pts, ...tail]; return; }
  }
}

/** Add an internal street (settlement plans call this before routing). */
export function addStreet(context: Context, kind: string, pts: readonly (readonly number[])[], opts: StreetOptions = {}): Street {
  const rd = {
    kind, half: opts.half ?? ROADS.half[kind as keyof typeof ROADS.half], pts: resample(pts, 40), sidewalk: opts.sidewalk ?? 0, site: opts.site ?? null,
    lamps: opts.lamps ?? kind === 'street',
  };
  context.roads.push(rd);
  return rd;
}

/** Per-cell distances for cellsAlong, one array for all the roads of a pass. */
const farAway = (context: Context) => new Float32Array(context.height.length).fill(Infinity);

/**
 * Steps: the cells within `reach` of a road, with their distance to the whole of it in `best`; the caller puts them back to Infinity
 * for the next road. closer(cell, i, t) hears of every improvement: the nearest point so far is t (0..1) of the way from point i − 1 to i.
 */
function* cellsAlong(context: Context, rd: Street, reach: number, best: Float32Array, closer?: (index: number, segment: number, progress: number) => void) {
  const cells: number[] = [];
  for (let index = 1; index < rd.pts.length; index++) {
    const [ax, ay] = rd.pts[index - 1], [bx, by] = rd.pts[index];
    stampSegment(context.grid, ax, ay, bx, by, reach, (slot, distance, qx, qy, progress) => {
      if (best[slot] === Infinity) cells.push(slot);
      if (distance < best[slot]) { best[slot] = distance; closer?.(slot, index, progress); }
    });
    if (index % SLICE.segments === 0) yield;
  }
  return cells;
}

// ---------- heights ----------

/** Road height profile along the resampled centreline (water skipped, smoothed, slope-limited). */
function profile(context: Context, pts: readonly (readonly number[])[], steep = ROADS.profileSlope) {
  const count = pts.length, heights = new Float32Array(count), ok = new Uint8Array(count), step = 40;
  pts.forEach(([positionX, positionY], index) => { const slot = cellIndex(context, positionX, positionY); heights[index] = hAt(context, positionX, positionY); ok[index] = slot >= 0 && context.wclass[slot] < WATER_CLASS.SHALLOW ? 1 : 0; });
  let last = -1;
  for (let index = 0; index < count; index++) {
    if (!ok[index]) continue;
    if (last >= 0 && index - last > 1) for (let offset = last + 1; offset < index; offset++) heights[offset] = lerp(heights[last], heights[index], (offset - last) / (index - last));
    else if (last < 0) for (let offset = 0; offset < index; offset++) heights[offset] = heights[index];
    last = index;
  }
  if (last >= 0) for (let offset = last + 1; offset < count; offset++) heights[offset] = heights[last];
  const width = ROADS.profileSmooth, out = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    let sum = 0, samples = 0;
    for (let offset = Math.max(0, index - width); offset <= Math.min(count - 1, index + width); offset++) { sum += heights[offset]; samples++; }
    out[index] = sum / samples;
  }
  const lim = steep * step;
  for (let index = 1; index < count; index++) out[index] = clamp(out[index], out[index - 1] - lim, out[index - 1] + lim);
  for (let otherIndex = count - 2; otherIndex >= 0; otherIndex--) out[otherIndex] = clamp(out[otherIndex], out[otherIndex + 1] - lim, out[otherIndex + 1] + lim);
  return out;
}

/** Level every road's cross-section to its profile, blending into the ground beside it. */
export function* smoothRoads(context: Context) {
  const heights = context.height, best = farAway(context), tgt = new Float32Array(heights.length);
  for (const rd of context.roads) {
    const prof = profile(context, rd.pts, rd.leg?.steep), reach = rd.half + (ROADS.shoulder[rd.kind as keyof typeof ROADS.shoulder] || 0) + (rd.sidewalk || 0) + ROADS.blend, edge = reach - ROADS.blend;
    const cells = yield* cellsAlong(context, rd, reach, best, (slot, index, progress) => { tgt[slot] = lerp(prof[index - 1], prof[index], progress); });
    for (const slot of cells) {
      if (context.wclass[slot] < WATER_CLASS.SHALLOW) heights[slot] = lerp(tgt[slot], heights[slot], smoothstep(edge, reach, best[slot]));
      best[slot] = Infinity;
    }
    yield;
  }
}

// ---------- bridges ----------

/** Road and river segment intersection point, or null. */
function segCross(values: readonly number[], otherValues: readonly number[], currentValues: readonly number[], distances: readonly number[]) {
  const r1 = otherValues[0] - values[0], r2 = otherValues[1] - values[1], s1 = distances[0] - currentValues[0], s2 = distances[1] - currentValues[1], den = r1 * s2 - r2 * s1;
  if (Math.abs(den) < 1e-9) return null;
  const progress = ((currentValues[0] - values[0]) * s2 - (currentValues[1] - values[1]) * s1) / den, offsetX = ((currentValues[0] - values[0]) * r2 - (currentValues[1] - values[1]) * r1) / den;
  return progress >= 0 && progress <= 1 && offsetX >= 0 && offsetX <= 1 ? [values[0] + r1 * progress, values[1] + r2 * progress] : null;
}

/** Bridge every road over every river it crosses: locked flat deck in the height grid, 'bridge' surface, side barriers. */
export function* buildBridges(context: Context) {
  for (const rd of context.roads) {
    for (const rv of context.rivers) {
      for (let index = 1; index < rd.pts.length; index++) {
        if (index % SLICE.segments === 0) yield;
        for (let offset = 1; offset < rv.pts.length; offset++) {
          const point = segCross(rd.pts[index - 1], rd.pts[index], rv.pts[offset - 1], rv.pts[offset]);
          if (point) bridgeAt(context, rd, point, index);
        }
      }
    }
  }
}

function bridgeAt(context: Context, rd: Street, point: readonly number[], index: number) {
  const [ax, ay] = rd.pts[index - 1], [bx, by] = rd.pts[index], distance = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / distance, dy = (by - ay) / distance;
  const wet = (distanceAlong: number) => { const slot = cellIndex(context, point[0] + dx * distanceAlong, point[1] + dy * distanceAlong); return slot >= 0 && context.wclass[slot] >= WATER_CLASS.SHALLOW; };
  let s0 = 0, s1 = 0;
  while (s0 > -600 && (wet(s0 - 20) || wet(s0 - 40))) s0 -= 20;
  while (s1 < 600 && (wet(s1 + 20) || wet(s1 + 40))) s1 += 20;
  s0 -= WATER.bridgeEnd; s1 += WATER.bridgeEnd;
  const cx = point[0] + dx * (s0 + s1) / 2, cy = point[1] + dy * (s0 + s1) / 2, len = s1 - s0, half = Math.max(rd.half + WATER.barrier.inset, WATER.bridgeHalf);
  const ends = [hAt(context, point[0] + dx * s0, point[1] + dy * s0), hAt(context, point[0] + dx * s1, point[1] + dy * s1)];
  const top = Math.max(...ends, (context.rivers[0]?.level ?? 0) + WATER.bridgeRise) + WATER.bridgeRise * 0.5, rot = Math.atan2(dy, dx);
  if (context.bridges.some((bridge) => Math.hypot(bridge.x - cx, bridge.y - cy) < len / 2)) return;
  context.bridges.push({ x: cx, y: cy, rot, len, half, top, kind: rd.kind });
  stampShape(context.grid, cx, cy, rot, len / 2, half + 4, 0, 0, (slot) => {
    context.height[slot] = top;
    context.lock[slot] = 1;
    context.mask[slot] |= MASK.ROAD;
    context.mask[slot] &= ~MASK.WATER;
  });
  stampShape(context.grid, cx, cy, rot, len / 2 + 80, half, 0, 0, (slot, sd) => {
    if (context.lock[slot]) return;
    context.height[slot] = lerp(top, context.height[slot], smoothstep(-80, 0, sd));
  });
  const span = len - WATER.bridgeEnd * 1.4, pieces = Math.max(1, Math.ceil(span / 120)), BARRIER = WATER.barrier, group = context.groupSeq++;
  for (const side of [-1, 1]) {
    for (let slot = 0; slot < pieces; slot++) {
      const offsetX = -span / 2 + (slot + 0.5) * (span / pieces);
      const scenery = makeObstacle(context, 'wall', { x: cx + dx * offsetX - dy * side * (half + BARRIER.hh), y: cy + dy * offsetX + dx * side * (half + BARRIER.hh), rot,
        hw: span / pieces / 2, hh: BARRIER.hh, height: BARRIER.height, style: 'barrier', shots: false, group });
      scenery.baseSet = true;
      scenery.base = top;
      commitObstacle(context, scenery);
      context.fixed.add(scenery);
    }
  }
}

/** Painting: road surfaces (and sidewalks) plus the ROAD mask band; each cell takes its distance to the whole road. */
export function* paintRoads(context: Context) {
  const layout = context.grid, surfaces = context.surface, side = SURFACE_ID.concrete, best = farAway(context);
  for (const rd of context.roads) {
    const surf = SURFACE_ID[ROADS.surface[rd.kind as keyof typeof ROADS.surface]], sh = ROADS.shoulder[rd.kind as keyof typeof ROADS.shoulder] || 0, walk = rd.sidewalk || 0;
    const reach = rd.half + Math.max(sh, walk) + 6;
    for (const slot of yield* cellsAlong(context, rd, reach, best)) {
      const distance = best[slot];
      best[slot] = Infinity;
      if (distance <= reach - 6) context.mask[slot] |= MASK.ROAD;
      if (context.lock[slot] || context.wclass[slot] >= WATER_CLASS.SHALLOW) continue;
      if (distance <= rd.half) surfaces[slot] = surf;
      else if (walk && distance <= rd.half + walk) { if (surfaces[slot] !== SURFACE_ID.asphalt) surfaces[slot] = side; }
      else if (sh && distance <= rd.half + sh && rd.kind === 'highway' && surfaces[slot] !== SURFACE_ID.asphalt) surfaces[slot] = SURFACE_ID.gravel;
    }
    yield;
  }
  for (const bridge of context.bridges) stampShape(layout, bridge.x, bridge.y, bridge.rot, bridge.len / 2, bridge.half, 0, 0, (slot) => { surfaces[slot] = SURFACE_ID.bridge; });
}

// ---------- furniture ----------

/** Street lamps along streets and power poles with cables along highways and country roads. */
export function* roadFurniture(context: Context) {
  const { rng, fort } = context;
  for (const rd of context.roads) {
    yield;
    const cum = polyLength(rd.pts), total = cum[cum.length - 1];
    if (rd.kind === 'rail') continue;
    if (rd.lamps) {
      for (let step = ROADS.lampStep / 2, count = 0; step < total; step += ROADS.lampStep, count++) {
        const point = alongPoly(rd.pts, cum, step), side = count % 2 ? 1 : -1, off = rd.half + (rd.sidewalk || 0) * 0.5 + ROADS.lampOffset * 0.3;
        const positionX = point.x - point.ty * side * off, positionY = point.y + point.tx * side * off;
        if (inArena(context, positionX, positionY, -300) && !wetAt(context, positionX, positionY)) addDecor(context, 'lamp', positionX, positionY, Math.atan2(point.tx * side, -point.ty * side) + Math.PI);
      }
      continue;
    }
    if (rd.site || context.recipe.poles === false || rng.next() > ROADS.poleChance) continue;
    const side = rng.chance(0.5) ? 1 : -1, off = rd.half + (ROADS.shoulder[rd.kind as keyof typeof ROADS.shoulder] || 0) + ROADS.poleOffset;
    let prev = null;
    for (let step = rng.range(0, ROADS.poleStep); step < total; step += ROADS.poleStep) {
      const point = alongPoly(rd.pts, cum, step), positionX = point.x - point.ty * side * off, positionY = point.y + point.tx * side * off;
      const inClearing = context.recipe.poles === 'outsideClearings' && (context.mask[cellIndex(context, positionX, positionY)] & MASK.KEEP);
      if (inClearing || !inArena(context, positionX, positionY, -900) || wetAt(context, positionX, positionY) ||
          nearSite(context, positionX, positionY) || (fort && Math.hypot(positionX - fort.x, positionY - fort.y) < fort.r)) {
        prev = null;
        continue;
      }
      addDecor(context, 'powerpole', positionX, positionY, Math.atan2(point.ty, point.tx));
      if (prev) {
        const len = Math.hypot(positionX - prev[0], positionY - prev[1]);
        addDecor(context, 'cable', (positionX + prev[0]) / 2, (positionY + prev[1]) / 2, Math.atan2(positionY - prev[1], positionX - prev[0]), { len: Math.round(len), scale: 1 });
      }
      prev = [positionX, positionY];
    }
  }
}

const wetAt = (context: Context, positionX: number, positionY: number) => { const slot = cellIndex(context, positionX, positionY); return slot < 0 || context.wclass[slot] >= WATER_CLASS.SHALLOW; };
const nearSite = (context: Context, index: number, positionY: number) => context.sites.some((settlement) => GRID_TYPES.includes(settlement.type) && Math.hypot(index - settlement.x, positionY - settlement.y) < settlement.r * 0.85);

/** Plain road records for the map. */
export function roadRecords(context: Context) {
  return context.roads.map((rd) => ({ kind: rd.kind, half: rd.half, pts: rd.pts.map(([positionX, positionY]): [number, number] => [round1(positionX), round1(positionY)]) }));
}
