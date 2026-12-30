import type { GameMap, GeneratedMap, Obstacle, ObstacleIndex } from './types.ts';
// Where a mech can walk: obstacles rasterised onto the nav grid, what is reachable from a point, and the repair that opens
// pockets a generated map sealed off.
import { MAP_RULES, NAV, SLICE } from '../../config/index.ts';
import { runNow } from '../../core/tasks.ts';
import { applyTuning } from './destruction.ts';
import { changesSince, GEOMETRY_STRIDE, gather, geoDist, geoExtents, indexObstacles, unindex } from './obstacles.ts';

/** Stamp geometry slot i (grown by inflate) onto grid cells within c0..c1 x r0..r1; a cell is blocked if its centre is inside. */
function stampSlot(geometry: Float64Array, index: number, cell: number, inflate: number, grid: Uint8Array, cols: number, c0: number, r0: number, c1: number, r1: number) {
  const [ex, ey] = geoExtents(geometry, index);
  const a0 = Math.max(c0, Math.floor((geometry[index] - ex - inflate) / cell)), a1 = Math.min(c1, Math.floor((geometry[index] + ex + inflate) / cell));
  const b0 = Math.max(r0, Math.floor((geometry[index + 1] - ey - inflate) / cell)), b1 = Math.min(r1, Math.floor((geometry[index + 1] + ey + inflate) / cell));
  for (let row = b0; row <= b1; row++) {
    for (let column = a0; column <= a1; column++) if (geoDist(geometry, index, (column + 0.5) * cell, (row + 0.5) * cell) < inflate) grid[row * cols + column] = 1;
  }
}

/** Rasterise live obstacles (grown by `inflate`), or those of them that `fits(obstacle)`, onto a cols x rows grid over the arena; 1 = blocked. */
export function rasterize(map: GameMap, cell: number, inflate: number, out?: Uint8Array, fits: ((obstacle: Obstacle) => boolean) | null = null) {
  const { w: width, h: height } = map.arena, cols = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const grid = out ?? new Uint8Array(cols * rows), obstacleIndex = map.index;
  grid.fill(0);
  for (let step = 0; step < obstacleIndex.objs.length; step++) if (obstacleIndex.alive[step] && (!fits || fits(obstacleIndex.objs[step]))) stampSlot(
    obstacleIndex.geo, step * GEOMETRY_STRIDE, cell, inflate, grid, cols, 0, 0, cols - 1, rows - 1
  );
  return { grid, cols, rows };
}

/** Re-rasterise only the grid cells whose centres lie in the rectangle (x0, y0)-(x1, y1); same grid layout as rasterize. */
export function rasterizeRegion(map: GameMap, cell: number, inflate: number, grid: Uint8Array, x0: number, y0: number, x1: number, y1: number) {
  const { w: width, h: height } = map.arena, cols = Math.ceil(width / cell), rows = Math.ceil(height / cell);
  const c0 = Math.max(0, Math.floor(x0 / cell)), c1 = Math.min(cols - 1, Math.floor(x1 / cell));
  const r0 = Math.max(0, Math.floor(y0 / cell)), r1 = Math.min(rows - 1, Math.floor(y1 / cell));
  if (c0 > c1 || r0 > r1) return;
  for (let row = r0; row <= r1; row++) grid.fill(0, row * cols + c0, row * cols + c1 + 1);
  const obstacleIndex = map.index, count = gather(obstacleIndex, c0 * cell - inflate, r0 * cell - inflate, (c1 + 1) * cell + inflate, (r1 + 1) * cell + inflate);
  for (let offset = 0; offset < count; offset++) stampSlot(obstacleIndex.geo, obstacleIndex.scratch[offset] * GEOMETRY_STRIDE, cell, inflate, grid, cols, c0, r0, c1, r1);
}

/** Free cells 4-connected to any of the cells `from` (1 = reached). */
function flood(grid: Uint8Array, cols: number, rows: number, ...from: number[]) {
  const mark = new Uint8Array(grid.length), queue = new Int32Array(grid.length);
  let head = 0, tail = 0;
  const visit = (cellIndex: number) => { if (!grid[cellIndex] && !mark[cellIndex]) { mark[cellIndex] = 1; queue[tail++] = cellIndex; } };
  from.forEach(visit);
  while (head < tail) {
    const cellIndex = queue[head++], column = cellIndex % cols;
    if (column > 0) visit(cellIndex - 1);
    if (column < cols - 1) visit(cellIndex + 1);
    if (cellIndex >= cols) visit(cellIndex - cols);
    if (cellIndex < grid.length - cols) visit(cellIndex + cols);
  }
  return mark;
}

/** Score of removing slot s to open `pocket`: its AABB area, huge unless it also touches the reachable area; Infinity if not on the pocket. */
function pocketScore(obstacleIndex: ObstacleIndex, slot: number, grid: Uint8Array, cols: number, rows: number, pocket: Uint8Array, reach: Uint8Array, cell: number, inflate: number) {
  const geometry = obstacleIndex.geo, index = slot * GEOMETRY_STRIDE, [ex, ey] = geoExtents(geometry, index);
  let inPocket = false, inReach = false;
  const c0 = Math.max(0, Math.floor((geometry[index] - ex - inflate) / cell) - 1), c1 = Math.min(cols - 1, Math.floor((geometry[index] + ex + inflate) / cell) + 1);
  const r0 = Math.max(0, Math.floor((geometry[index + 1] - ey - inflate) / cell) - 1), r1 = Math.min(rows - 1, Math.floor((geometry[index + 1] + ey + inflate) / cell) + 1);
  const touches = (
    data: Uint8Array, cellIndex: number, column: number, row: number
  ) => (column > 0 && data[cellIndex - 1]) || (column < cols - 1 && data[cellIndex + 1]) || (row > 0 && data[cellIndex - cols]) || (row < rows - 1 && data[cellIndex + cols]);
  for (let row = r0; row <= r1; row++) {
    for (let column = c0; column <= c1; column++) {
      const cellIndex = row * cols + column;
      if (!grid[cellIndex] || geoDist(geometry, index, (column + 0.5) * cell, (row + 0.5) * cell) >= inflate) continue;
      inPocket ||= !!touches(pocket, cellIndex, column, row);
      inReach ||= !!touches(reach, cellIndex, column, row);
    }
  }
  return inPocket ? ex * ey + (inReach ? 0 : 1e12) : Infinity; // prefer the small wall between the pocket and the reachable area
}

/** Nav cells one can walk to from the player's start, or from the places beyond a wall that shuts the player in (anchors.afield): {mark (1 = reached), grid (1 = blocked), cols, rows}. */
export function reachable(map: GameMap, raster = rasterize(map, NAV.cell, NAV.inflate)) {
  const { grid, cols, rows } = raster, { player, afield = [] } = map.anchors;
  const cells = [player, ...afield].map(([positionX, positionY]) => Math.floor(positionY / NAV.cell) * cols + Math.floor(positionX / NAV.cell));
  return { mark: flood(grid, cols, rows, ...cells), grid, cols, rows };
}

/** Remove the obstacles that seal free pockets off from the player start until every free nav cell is reachable. */
function* openSealedPockets(map: GameMap, fixedIds: Set<number>) {
  const cell = NAV.cell, inflate = NAV.inflate, obstacleIndex = map.index, raster = rasterize(map, cell, inflate), { grid, cols, rows } = raster;
  let cursor = obstacleIndex.log.length;
  for (let pass = 0; pass < MAP_RULES.repairPasses; pass++) {
    yield;
    const { mark } = reachable(map, raster);
    const sealed = grid.findIndex((other, cellIndex) => !other && !mark[cellIndex]);
    if (sealed < 0) return;
    yield;
    const pocket = flood(grid, cols, rows, sealed);
    let best = -1, bestScore = Infinity;
    for (let step = 0; step < obstacleIndex.objs.length; step++) {
      if (step % SLICE.obstacles === 0) yield;
      if (!obstacleIndex.alive[step] || fixedIds.has(obstacleIndex.objs[step].id)) continue;
      const score = pocketScore(obstacleIndex, step, grid, cols, rows, pocket, mark, cell, inflate);
      if (score < bestScore) { best = step; bestScore = score; }
    }
    if (best < 0) return;
    unindex(obstacleIndex, best);
    map.obstacles.splice(map.obstacles.indexOf(obstacleIndex.objs[best]), 1);
    cursor = changesSince(map, cursor, (x0, y0, x1, y1) => rasterizeRegion(map, cell, inflate, grid, x0 - inflate, y0 - inflate, x1 + inflate, y1 + inflate));
  }
}

/**
 * Finish a generated map (worldgen calls it last): ids kept (missing ones assigned), hp/maxHp/explosive from OBSTACLE_TUNING,
 * index built, sealed pockets opened without removing `fixedIds` (Set or array of ids), map.rubble ensured, rev = 0.
 * A step generator; finalizeMap runs it at once (tests, hand-made maps).
 */
export function* finalizeMapSteps(map: GeneratedMap, fixedIds: Set<number> | number[] = new Set()) {
  applyTuning(map);
  map.rubble ??= [];
  yield;
  const indexed = indexObstacles(map);
  yield;
  yield* openSealedPockets(indexed, fixedIds instanceof Set ? fixedIds : new Set(fixedIds));
  indexed.rev = 0;
  return indexed;
}

export const finalizeMap = (map: GeneratedMap, fixedIds?: Set<number> | number[]) => runNow(finalizeMapSteps(map, fixedIds));
