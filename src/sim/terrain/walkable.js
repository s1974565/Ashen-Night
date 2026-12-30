// Where a mech can walk: obstacles rasterised onto the nav grid, what is reachable from a point, and the repair that opens
// pockets a generated map sealed off.
import { MAP_RULES, NAV, SLICE } from '../../config/index.js';
import { runNow } from '../../core/tasks.js';
import { applyTuning } from './destruction.js';
import { changesSince, G, gather, geoDist, geoExtents, indexObstacles, unindex } from './obstacles.js';

/** Stamp geometry slot i (grown by inflate) onto grid cells within c0..c1 x r0..r1; a cell is blocked if its centre is inside. */
function stampSlot(g, i, cell, inflate, grid, cols, c0, r0, c1, r1) {
  const [ex, ey] = geoExtents(g, i);
  const a0 = Math.max(c0, Math.floor((g[i] - ex - inflate) / cell)), a1 = Math.min(c1, Math.floor((g[i] + ex + inflate) / cell));
  const b0 = Math.max(r0, Math.floor((g[i + 1] - ey - inflate) / cell)), b1 = Math.min(r1, Math.floor((g[i + 1] + ey + inflate) / cell));
  for (let r = b0; r <= b1; r++) {
    for (let c = a0; c <= a1; c++) if (geoDist(g, i, (c + 0.5) * cell, (r + 0.5) * cell) < inflate) grid[r * cols + c] = 1;
  }
}

/** Rasterise live obstacles (grown by `inflate`), or those of them that `fits(obstacle)`, onto a cols x rows grid over the arena; 1 = blocked. */
export function rasterize(map, cell, inflate, out, fits = null) {
  const { w, h } = map.arena, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const grid = out ?? new Uint8Array(cols * rows), ix = map.index;
  grid.fill(0);
  for (let s = 0; s < ix.objs.length; s++) if (ix.alive[s] && (!fits || fits(ix.objs[s]))) stampSlot(ix.geo, s * G, cell, inflate, grid, cols, 0, 0, cols - 1, rows - 1);
  return { grid, cols, rows };
}

/** Re-rasterise only the grid cells whose centres lie in the rectangle (x0, y0)-(x1, y1); same grid layout as rasterize. */
export function rasterizeRegion(map, cell, inflate, grid, x0, y0, x1, y1) {
  const { w, h } = map.arena, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const c0 = Math.max(0, Math.floor(x0 / cell)), c1 = Math.min(cols - 1, Math.floor(x1 / cell));
  const r0 = Math.max(0, Math.floor(y0 / cell)), r1 = Math.min(rows - 1, Math.floor(y1 / cell));
  if (c0 > c1 || r0 > r1) return;
  for (let r = r0; r <= r1; r++) grid.fill(0, r * cols + c0, r * cols + c1 + 1);
  const ix = map.index, n = gather(ix, c0 * cell - inflate, r0 * cell - inflate, (c1 + 1) * cell + inflate, (r1 + 1) * cell + inflate);
  for (let j = 0; j < n; j++) stampSlot(ix.geo, ix.scratch[j] * G, cell, inflate, grid, cols, c0, r0, c1, r1);
}

/** Free cells 4-connected to any of the cells `from` (1 = reached). */
function flood(grid, cols, rows, ...from) {
  const mark = new Uint8Array(grid.length), queue = new Int32Array(grid.length);
  let head = 0, tail = 0;
  const visit = (k) => { if (!grid[k] && !mark[k]) { mark[k] = 1; queue[tail++] = k; } };
  from.forEach(visit);
  while (head < tail) {
    const k = queue[head++], c = k % cols;
    if (c > 0) visit(k - 1);
    if (c < cols - 1) visit(k + 1);
    if (k >= cols) visit(k - cols);
    if (k < grid.length - cols) visit(k + cols);
  }
  return mark;
}

/** Score of removing slot s to open `pocket`: its AABB area, huge unless it also touches the reachable area; Infinity if not on the pocket. */
function pocketScore(ix, s, grid, cols, rows, pocket, reach, cell, inflate) {
  const g = ix.geo, i = s * G, [ex, ey] = geoExtents(g, i);
  let inPocket = false, inReach = false;
  const c0 = Math.max(0, Math.floor((g[i] - ex - inflate) / cell) - 1), c1 = Math.min(cols - 1, Math.floor((g[i] + ex + inflate) / cell) + 1);
  const r0 = Math.max(0, Math.floor((g[i + 1] - ey - inflate) / cell) - 1), r1 = Math.min(rows - 1, Math.floor((g[i + 1] + ey + inflate) / cell) + 1);
  const touches = (m, k, c, r) => (c > 0 && m[k - 1]) || (c < cols - 1 && m[k + 1]) || (r > 0 && m[k - cols]) || (r < rows - 1 && m[k + cols]);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const k = r * cols + c;
      if (!grid[k] || geoDist(g, i, (c + 0.5) * cell, (r + 0.5) * cell) >= inflate) continue;
      inPocket ||= touches(pocket, k, c, r);
      inReach ||= touches(reach, k, c, r);
    }
  }
  return inPocket ? ex * ey + (inReach ? 0 : 1e12) : Infinity; // prefer the small wall between the pocket and the reachable area
}

/** Nav cells one can walk to from the player's start, or from the places beyond a wall that shuts the player in (anchors.afield): {mark (1 = reached), grid (1 = blocked), cols, rows}. */
export function reachable(map, raster = rasterize(map, NAV.cell, NAV.inflate)) {
  const { grid, cols, rows } = raster, { player, afield = [] } = map.anchors;
  const cells = [player, ...afield].map(([x, y]) => Math.floor(y / NAV.cell) * cols + Math.floor(x / NAV.cell));
  return { mark: flood(grid, cols, rows, ...cells), grid, cols, rows };
}

/** Remove the obstacles that seal free pockets off from the player start until every free nav cell is reachable. */
function* openSealedPockets(map, fixedIds) {
  const cell = NAV.cell, inflate = NAV.inflate, ix = map.index, raster = rasterize(map, cell, inflate), { grid, cols, rows } = raster;
  let cursor = ix.log.length;
  for (let pass = 0; pass < MAP_RULES.repairPasses; pass++) {
    yield;
    const { mark } = reachable(map, raster);
    const sealed = grid.findIndex((b, k) => !b && !mark[k]);
    if (sealed < 0) return;
    yield;
    const pocket = flood(grid, cols, rows, sealed);
    let best = -1, bestScore = Infinity;
    for (let s = 0; s < ix.objs.length; s++) {
      if (s % SLICE.obstacles === 0) yield;
      if (!ix.alive[s] || fixedIds.has(ix.objs[s].id)) continue;
      const score = pocketScore(ix, s, grid, cols, rows, pocket, mark, cell, inflate);
      if (score < bestScore) { best = s; bestScore = score; }
    }
    if (best < 0) return;
    unindex(ix, best);
    map.obstacles.splice(map.obstacles.indexOf(ix.objs[best]), 1);
    cursor = changesSince(map, cursor, (x0, y0, x1, y1) => rasterizeRegion(map, cell, inflate, grid, x0 - inflate, y0 - inflate, x1 + inflate, y1 + inflate));
  }
}

/**
 * Finish a generated map (worldgen calls it last): ids kept (missing ones assigned), hp/maxHp/explosive from OBSTACLE_TUNING,
 * index built, sealed pockets opened without removing `fixedIds` (Set or array of ids), map.rubble ensured, rev = 0.
 * A step generator; finalizeMap runs it at once (tests, hand-made maps).
 */
export function* finalizeMapSteps(map, fixedIds = new Set()) {
  map.obstacles.forEach(applyTuning);
  map.rubble ??= [];
  yield;
  indexObstacles(map);
  yield;
  yield* openSealedPockets(map, fixedIds instanceof Set ? fixedIds : new Set(fixedIds));
  map.rev = 0;
  return map;
}

export const finalizeMap = (map, fixedIds) => runNow(finalizeMapSteps(map, fixedIds));
