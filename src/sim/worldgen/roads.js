// Roads: legs routed by A* over a coarse cost grid (slope, rivers, lakes, settlements, bases), straight chords through grid
// settlements, exits through mountain passes, height profiles that follow the ground, bridges over rivers with barriers,
// surface paint and furniture (street lamps, power poles with cables).
import { ROADS, WATER } from '../../config/worldgen.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { SLICE } from '../../config/game.js';
import { chaikin } from '../../core/curve.js';
import { MinHeap } from '../../core/heap.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { closestOnSeg } from '../../core/geom.js';
import { stampSegment, stampShape, resample, polyLength, alongPoly, round1 } from './grid.js';
import { M, W, baseGround, cellIndex, inArena } from './context.js';
import { hAt } from './heightfield.js';
import { makeObstacle, commitObstacle, addDecor } from './place.js';
import { GRID_TYPES } from './plan.js';

// ---------- A* ----------

/** Per-node travel cost over the arena (Infinity in lakes). */
function* costGrid(ctx) {
  const cell = ROADS.gridCell, cols = Math.ceil(ctx.w / cell) + 1, rows = Math.ceil(ctx.h / cell) + 1, cost = new Float32Array(cols * rows);
  const bases = baseGround(ctx.anchors);
  const grids = ctx.sites.filter((s) => !['village', 'ruins'].includes(s.type));
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      const x = Math.min(c * cell, ctx.w), y = Math.min(r * cell, ctx.h), e = cell / 2;
      const gx = (hAt(ctx, x + e, y) - hAt(ctx, x - e, y)) / cell, gy = (hAt(ctx, x, y + e) - hAt(ctx, x, y - e)) / cell;
      let k = 1 + ROADS.slopeCost * (gx * gx + gy * gy);
      const wc = ctx.wclass[cellIndex(ctx, x, y)];
      if (wc >= W.SHALLOW) k = ctx.lakes.some((l) => Math.hypot(x - l.x, y - l.y) < l.r * 1.5) ? Infinity : k + ROADS.riverCost;
      for (const s of grids) if (Math.hypot(x - s.x, y - s.y) < s.r * (GRID_TYPES.includes(s.type) ? 0.8 : 0.95)) k += ROADS.siteCost;
      if (bases.some((b) => Math.hypot(x - b.x, y - b.y) < b.r)) k += ROADS.siteCost;
      if (Math.min(x, y, ctx.w - x, ctx.h - y) < 140) k += ROADS.edgeCost;
      cost[i] = k;
    }
    yield;
  }
  return { cell, cols, rows, cost };
}

const nodeOf = (G, x, y) => clamp(Math.round(y / G.cell), 0, G.rows - 1) * G.cols + clamp(Math.round(x / G.cell), 0, G.cols - 1);

/** A* from node `start` to `goal` (node index) or to any node with goals[n] set; returns node list or null. */
function* astar(G, start, goal, goals) {
  const n = G.cols * G.rows, gs = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const gx = goal % G.cols, gy = Math.floor(goal / G.cols);
  const open = new MinHeap();
  const hfun = (k) => (goals ? 0 : Math.hypot((k % G.cols) - gx, Math.floor(k / G.cols) - gy) * G.cell);
  gs[start] = 0;
  open.push(hfun(start), start);
  for (let turn = 1; open.size; turn++) {
    if (turn % SLICE.nodes === 0) yield;
    const k = open.pop();
    if (closed[k]) continue;
    closed[k] = 1;
    if (goals ? goals[k] : k === goal) {
      const path = [];
      for (let p = k; p >= 0; p = from[p]) path.push(p);
      return path.reverse();
    }
    const c = k % G.cols, r = Math.floor(k / G.cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= G.cols || rr >= G.rows) continue;
        const q = rr * G.cols + cc;
        if (closed[q] || G.cost[q] === Infinity) continue;
        const ng = gs[k] + Math.hypot(dc, dr) * G.cell * (G.cost[k] + G.cost[q]) * 0.5;
        if (ng < gs[q]) { gs[q] = ng; from[q] = k; open.push(ng + hfun(q), q); }
      }
    }
  }
  return null;
}

/** Smooth polyline from a node path with exact end points. */
function pathPoints(G, path, a, b) {
  const pts = path.filter((_, i) => i % ROADS.simplify === 0 || i === path.length - 1).map((k) => [(k % G.cols) * G.cell, Math.floor(k / G.cols) * G.cell]);
  pts[0] = a;
  if (b) pts[pts.length - 1] = b;
  if (pts.length < 2) pts.push(b || a);
  return chaikin(pts, ROADS.chaikin);
}

/** Mark nodes lying on existing roads (link targets), except the linking site's own streets. */
function roadGoals(G, ctx, site) {
  const goals = new Uint8Array(G.cols * G.rows);
  for (const rd of ctx.roads) {
    if (site && rd.site === site) continue;
    for (const [x, y] of rd.pts) if (inArena(ctx, x, y, -G.cell)) goals[nodeOf(G, x, y)] = 1;
  }
  return goals;
}

/** Closest point on any existing road (not of `site`) to (x, y). */
function snapToRoads(ctx, x, y, site) {
  let best = null, bd = Infinity;
  for (const rd of ctx.roads) {
    if (site && rd.site === site) continue;
    for (let i = 1; i < rd.pts.length; i++) {
      const q = closestOnSeg(x, y, rd.pts[i - 1][0], rd.pts[i - 1][1], rd.pts[i][0], rd.pts[i][1]), d = Math.hypot(q[0] - x, q[1] - y);
      if (d < bd) { bd = d; best = q; }
    }
  }
  return best;
}

// ---------- routing ----------

/** Outward extension from an edge exit through its pass; that of the convoy's road runs on straight, as the carriers do, and so does one that has swept out (e.on). */
function exitTail(ctx, e, straight) {
  const px = -e.dy, py = e.dx, ph = ctx.rng.next() * 6, out = [];
  for (let s = 100; s <= ROADS.exitOut + (e.dy > 0.7 ? ctx.onward : 0); s += 100) {
    const wig = straight ? 0 : Math.sin(s / 600 + ph) * 40 * smoothstep(0, 400, s);
    out.push([e.x + e.dx * s + px * wig, e.y + e.dy * s + py * wig]);
  }
  return out;
}

/** Replace waypoints at grid-site centres by the site's two axis ports; the hop between them is marked skip (its street carries it). */
function expandWay(ctx, way) {
  const out = [], d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  way.forEach((p, i) => {
    const s = ctx.sites.find((q) => (q.chord || q.passBy) && d([q.x, q.y], p) < 5);
    if (!s) { out.push({ p }); return; }
    if (!s.chord) { out.push({ p: s.passBy }); return; }
    const [a, b] = s.chord, ref = i > 0 ? way[i - 1] : way[i + 1] || p, aNear = d(a, ref) <= d(b, ref);
    const first = (i > 0) === aNear ? a : b, second = first === a ? b : a;
    out.push({ p: first }, { p: second, skip: true });
  });
  return out;
}

/** Start point of a link leg: the site's port nearest to the network, or the given point. */
function linkStart(ctx, p, s) {
  if (!s || !s.ports.length) return p;
  const target = snapToRoads(ctx, p[0], p[1], s) || [ctx.w / 2, ctx.h / 2];
  return s.ports.reduce((m, q) => (Math.hypot(q[0] - target[0], q[1] - target[1]) < Math.hypot(m[0] - target[0], m[1] - target[1]) ? q : m));
}

/** Route every leg into ctx.roads. */
export function* routeRoads(ctx) {
  const G = yield* costGrid(ctx);
  for (const leg of ctx.legs) {
    let pts = [];
    if (leg.link) {
      const site = ctx.sites.find((q) => Math.hypot(q.x - leg.way[0][0], q.y - leg.way[0][1]) < 5);
      const a = linkStart(ctx, leg.way[0], site), path = ctx.roads.length ? yield* astar(G, nodeOf(G, a[0], a[1]), -1, roadGoals(G, ctx, site)) : null;
      if (!path || path.length < 2) continue;
      const end = path[path.length - 1], q = snapToRoads(ctx, (end % G.cols) * G.cell, Math.floor(end / G.cols) * G.cell, site);
      pts = pathPoints(G, path, a, q);
    } else {
      const way = expandWay(ctx, leg.way);
      for (let i = 1; i < way.length; i++) {
        const a = way[i - 1].p, b = way[i].p;
        if (way[i].skip) {
          if (pts.length > 1) pushRoad(ctx, leg, pts);
          pts = [];
          continue;
        }
        const path = leg.straight ? null : yield* astar(G, nodeOf(G, a[0], a[1]), nodeOf(G, b[0], b[1]));
        const seg = path ? pathPoints(G, path, a, b) : [a, b];
        pts.push(...(pts.length ? seg.slice(1) : seg));
      }
      if (leg.straight && pts.length > 2) pts = chaikin(pts, 1);
      if (leg.sweep) pts.push(...leg.sweep);
    }
    if (pts.length < 2) continue;
    pushRoad(ctx, leg, pts);
  }
  for (const leg of ctx.legs) for (const e of leg.exits) attachExit(ctx, leg, e);
}

function pushRoad(ctx, leg, pts) {
  ctx.roads.push({ kind: leg.kind, half: ROADS.half[leg.kind], pts: resample(pts, 40), leg, convoy: leg.convoy });
}

/** Extend the road that ends at exit e out through its pass. */
function attachExit(ctx, leg, e) {
  for (const rd of ctx.roads) {
    if (rd.leg !== leg) continue;
    const first = rd.pts[0], last = rd.pts[rd.pts.length - 1], tail = exitTail(ctx, e, leg.convoy || e.on);
    if (Math.hypot(first[0] - e.x, first[1] - e.y) < 30) { rd.pts = [...tail.reverse(), ...rd.pts]; return; }
    if (Math.hypot(last[0] - e.x, last[1] - e.y) < 30) { rd.pts = [...rd.pts, ...tail]; return; }
  }
}

/** Add an internal street (settlement plans call this before routing). */
export function addStreet(ctx, kind, pts, opts = {}) {
  const rd = {
    kind, half: opts.half ?? ROADS.half[kind], pts: resample(pts, 40), sidewalk: opts.sidewalk ?? 0, site: opts.site ?? null,
    lamps: opts.lamps ?? kind === 'street',
  };
  ctx.roads.push(rd);
  return rd;
}

/** Per-cell distances for cellsAlong, one array for all the roads of a pass. */
const farAway = (ctx) => new Float32Array(ctx.height.length).fill(Infinity);

/**
 * Steps: the cells within `reach` of a road, with their distance to the whole of it in `best`; the caller puts them back to Infinity
 * for the next road. closer(cell, i, t) hears of every improvement: the nearest point so far is t (0..1) of the way from point i − 1 to i.
 */
function* cellsAlong(ctx, rd, reach, best, closer) {
  const cells = [];
  for (let i = 1; i < rd.pts.length; i++) {
    const [ax, ay] = rd.pts[i - 1], [bx, by] = rd.pts[i];
    stampSegment(ctx.grid, ax, ay, bx, by, reach, (k, d, qx, qy, t) => {
      if (best[k] === Infinity) cells.push(k);
      if (d < best[k]) { best[k] = d; closer?.(k, i, t); }
    });
    if (i % SLICE.segments === 0) yield;
  }
  return cells;
}

// ---------- heights ----------

/** Road height profile along the resampled centreline (water skipped, smoothed, slope-limited). */
function profile(ctx, pts, steep = ROADS.profileSlope) {
  const n = pts.length, h = new Float32Array(n), ok = new Uint8Array(n), step = 40;
  pts.forEach(([x, y], i) => { const k = cellIndex(ctx, x, y); h[i] = hAt(ctx, x, y); ok[i] = k >= 0 && ctx.wclass[k] < W.SHALLOW ? 1 : 0; });
  let last = -1;
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    if (last >= 0 && i - last > 1) for (let j = last + 1; j < i; j++) h[j] = lerp(h[last], h[i], (j - last) / (i - last));
    else if (last < 0) for (let j = 0; j < i; j++) h[j] = h[i];
    last = i;
  }
  if (last >= 0) for (let j = last + 1; j < n; j++) h[j] = h[last];
  const w = ROADS.profileSmooth, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += h[j]; c++; }
    out[i] = s / c;
  }
  const lim = steep * step;
  for (let i = 1; i < n; i++) out[i] = clamp(out[i], out[i - 1] - lim, out[i - 1] + lim);
  for (let i = n - 2; i >= 0; i--) out[i] = clamp(out[i], out[i + 1] - lim, out[i + 1] + lim);
  return out;
}

/** Level every road's cross-section to its profile, blending into the ground beside it. */
export function* smoothRoads(ctx) {
  const H = ctx.height, best = farAway(ctx), tgt = new Float32Array(H.length);
  for (const rd of ctx.roads) {
    const prof = profile(ctx, rd.pts, rd.leg?.steep), reach = rd.half + (ROADS.shoulder[rd.kind] || 0) + (rd.sidewalk || 0) + ROADS.blend, edge = reach - ROADS.blend;
    const cells = yield* cellsAlong(ctx, rd, reach, best, (k, i, t) => { tgt[k] = lerp(prof[i - 1], prof[i], t); });
    for (const k of cells) {
      if (ctx.wclass[k] < W.SHALLOW) H[k] = lerp(tgt[k], H[k], smoothstep(edge, reach, best[k]));
      best[k] = Infinity;
    }
    yield;
  }
}

// ---------- bridges ----------

/** Road and river segment intersection point, or null. */
function segCross(a, b, c, d) {
  const r1 = b[0] - a[0], r2 = b[1] - a[1], s1 = d[0] - c[0], s2 = d[1] - c[1], den = r1 * s2 - r2 * s1;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s2 - (c[1] - a[1]) * s1) / den, u = ((c[0] - a[0]) * r2 - (c[1] - a[1]) * r1) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r1 * t, a[1] + r2 * t] : null;
}

/** Bridge every road over every river it crosses: locked flat deck in the height grid, 'bridge' surface, side barriers. */
export function* buildBridges(ctx) {
  for (const rd of ctx.roads) {
    for (const rv of ctx.rivers) {
      for (let i = 1; i < rd.pts.length; i++) {
        if (i % SLICE.segments === 0) yield;
        for (let j = 1; j < rv.pts.length; j++) {
          const p = segCross(rd.pts[i - 1], rd.pts[i], rv.pts[j - 1], rv.pts[j]);
          if (p) bridgeAt(ctx, rd, p, i);
        }
      }
    }
  }
}

function bridgeAt(ctx, rd, p, i) {
  const [ax, ay] = rd.pts[i - 1], [bx, by] = rd.pts[i], l = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / l, dy = (by - ay) / l;
  const wet = (s) => { const k = cellIndex(ctx, p[0] + dx * s, p[1] + dy * s); return k >= 0 && ctx.wclass[k] >= W.SHALLOW; };
  let s0 = 0, s1 = 0;
  while (s0 > -600 && (wet(s0 - 20) || wet(s0 - 40))) s0 -= 20;
  while (s1 < 600 && (wet(s1 + 20) || wet(s1 + 40))) s1 += 20;
  s0 -= WATER.bridgeEnd; s1 += WATER.bridgeEnd;
  const cx = p[0] + dx * (s0 + s1) / 2, cy = p[1] + dy * (s0 + s1) / 2, len = s1 - s0, half = Math.max(rd.half + WATER.barrier.inset, WATER.bridgeHalf);
  const ends = [hAt(ctx, p[0] + dx * s0, p[1] + dy * s0), hAt(ctx, p[0] + dx * s1, p[1] + dy * s1)];
  const top = Math.max(...ends, (ctx.rivers[0]?.level ?? 0) + WATER.bridgeRise) + WATER.bridgeRise * 0.5, rot = Math.atan2(dy, dx);
  if (ctx.bridges.some((b) => Math.hypot(b.x - cx, b.y - cy) < len / 2)) return;
  ctx.bridges.push({ x: cx, y: cy, rot, len, half, top, kind: rd.kind });
  stampShape(ctx.grid, cx, cy, rot, len / 2, half + 4, 0, 0, (k) => {
    ctx.height[k] = top;
    ctx.lock[k] = 1;
    ctx.mask[k] |= M.ROAD;
    ctx.mask[k] &= ~M.WATER;
  });
  stampShape(ctx.grid, cx, cy, rot, len / 2 + 80, half, 0, 0, (k, sd) => {
    if (ctx.lock[k]) return;
    ctx.height[k] = lerp(top, ctx.height[k], smoothstep(-80, 0, sd));
  });
  const span = len - WATER.bridgeEnd * 1.4, pieces = Math.max(1, Math.ceil(span / 120)), B = WATER.barrier, group = ctx.groupSeq++;
  for (const side of [-1, 1]) {
    for (let k = 0; k < pieces; k++) {
      const u = -span / 2 + (k + 0.5) * (span / pieces);
      const o = makeObstacle(ctx, 'wall', { x: cx + dx * u - dy * side * (half + B.hh), y: cy + dy * u + dx * side * (half + B.hh), rot,
        hw: span / pieces / 2, hh: B.hh, height: B.height, style: 'barrier', shots: false, group });
      o.baseSet = true;
      o.base = top;
      commitObstacle(ctx, o);
      ctx.fixed.add(o);
    }
  }
}

/** Painting: road surfaces (and sidewalks) plus the ROAD mask band; each cell takes its distance to the whole road. */
export function* paintRoads(ctx) {
  const g = ctx.grid, S = ctx.surface, side = SURFACE_ID.concrete, best = farAway(ctx);
  for (const rd of ctx.roads) {
    const surf = SURFACE_ID[ROADS.surface[rd.kind]], sh = ROADS.shoulder[rd.kind] || 0, walk = rd.sidewalk || 0;
    const reach = rd.half + Math.max(sh, walk) + 6;
    for (const k of yield* cellsAlong(ctx, rd, reach, best)) {
      const d = best[k];
      best[k] = Infinity;
      if (d <= reach - 6) ctx.mask[k] |= M.ROAD;
      if (ctx.lock[k] || ctx.wclass[k] >= W.SHALLOW) continue;
      if (d <= rd.half) S[k] = surf;
      else if (walk && d <= rd.half + walk) { if (S[k] !== SURFACE_ID.asphalt) S[k] = side; }
      else if (sh && d <= rd.half + sh && rd.kind === 'highway' && S[k] !== SURFACE_ID.asphalt) S[k] = SURFACE_ID.gravel;
    }
    yield;
  }
  for (const b of ctx.bridges) stampShape(g, b.x, b.y, b.rot, b.len / 2, b.half, 0, 0, (k) => { S[k] = SURFACE_ID.bridge; });
}

// ---------- furniture ----------

/** Street lamps along streets and power poles with cables along highways and country roads. */
export function* roadFurniture(ctx) {
  const { rng, fort } = ctx;
  for (const rd of ctx.roads) {
    yield;
    const cum = polyLength(rd.pts), total = cum[cum.length - 1];
    if (rd.kind === 'rail') continue;
    if (rd.lamps) {
      for (let s = ROADS.lampStep / 2, n = 0; s < total; s += ROADS.lampStep, n++) {
        const p = alongPoly(rd.pts, cum, s), side = n % 2 ? 1 : -1, off = rd.half + (rd.sidewalk || 0) * 0.5 + ROADS.lampOffset * 0.3;
        const x = p.x - p.ty * side * off, y = p.y + p.tx * side * off;
        if (inArena(ctx, x, y, -300) && !wetAt(ctx, x, y)) addDecor(ctx, 'lamp', x, y, Math.atan2(p.tx * side, -p.ty * side) + Math.PI);
      }
      continue;
    }
    if (rd.site || ctx.recipe.poles === false || rng.next() > ROADS.poleChance) continue;
    const side = rng.chance(0.5) ? 1 : -1, off = rd.half + (ROADS.shoulder[rd.kind] || 0) + ROADS.poleOffset;
    let prev = null;
    for (let s = rng.range(0, ROADS.poleStep); s < total; s += ROADS.poleStep) {
      const p = alongPoly(rd.pts, cum, s), x = p.x - p.ty * side * off, y = p.y + p.tx * side * off;
      if (!inArena(ctx, x, y, -900) || wetAt(ctx, x, y) || nearSite(ctx, x, y) || (fort && Math.hypot(x - fort.x, y - fort.y) < fort.r)) { prev = null; continue; }
      addDecor(ctx, 'powerpole', x, y, Math.atan2(p.ty, p.tx));
      if (prev) {
        const len = Math.hypot(x - prev[0], y - prev[1]);
        addDecor(ctx, 'cable', (x + prev[0]) / 2, (y + prev[1]) / 2, Math.atan2(y - prev[1], x - prev[0]), { len: Math.round(len), scale: 1 });
      }
      prev = [x, y];
    }
  }
}

const wetAt = (ctx, x, y) => { const k = cellIndex(ctx, x, y); return k < 0 || ctx.wclass[k] >= W.SHALLOW; };
const nearSite = (ctx, x, y) => ctx.sites.some((s) => GRID_TYPES.includes(s.type) && Math.hypot(x - s.x, y - s.y) < s.r * 0.85);

/** Plain road records for the map. */
export function roadRecords(ctx) {
  return ctx.roads.map((rd) => ({ kind: rd.kind, half: rd.half, pts: rd.pts.map(([x, y]) => [round1(x), round1(y)]) }));
}
