import type { GameMap, Grid } from './types.ts';
// The ground itself: height and surface grids of a map, and what a surface does to feet and paths.
import { MAP_RULES, SURFACE_TUNING, SURFACE } from '../../config/index.ts';
import { clamp, lerp } from '../../core/math.ts';
import { plateauAt } from '../../core/world/plateau.ts';
import { gridBounds, valleyCutter } from '../../core/world/valley.ts';
import { crownAt } from './crown.ts';
import { deckOver } from './decks.ts';
import { onSlabs } from './slabs.ts';

const SURF_SPEED = Float64Array.from(SURFACE, (key) => SURFACE_TUNING[key as keyof typeof SURFACE_TUNING].speed);
const BRIDGE = SURFACE.indexOf('bridge');
const SURF_COST = Float64Array.from(SURFACE, (key) => SURFACE_TUNING[key as keyof typeof SURFACE_TUNING].nav);

/** Movement multiplier at a point (SURFACE_TUNING speed: wading, mud, snow...). */
export function terrainSpeed(map: GameMap, positionX: number, positionY: number) {
  return SURF_SPEED[surfaceAt(map, positionX, positionY)];
}

/** Path cost multiplier at a point for nav (SURFACE_TUNING nav). */
export function navCostAt(map: GameMap, positionX: number, positionY: number) {
  return SURF_COST[surfaceAt(map, positionX, positionY)];
}

/** Footstep material at a point (SURFACE_TUNING step: 'stone', 'metal', 'dirt', 'water', 'snow'...). */
export function stepMaterial(map: GameMap, positionX: number, positionY: number) {
  return SURFACE_TUNING[SURFACE[surfaceAt(map, positionX, positionY)] as keyof typeof SURFACE_TUNING].step;
}

// ---------- height ----------

/** Bilinear sample of a {x0, y0, cell, cols, rows, data} grid; outside it the edge value holds. */
export function sampleGrid(grid: Grid<ArrayLike<number>>, positionX: number, positionY: number) {
  const fx = clamp((positionX - grid.x0) / grid.cell, 0, grid.cols - 1.001), fy = clamp((positionY - grid.y0) / grid.cell, 0, grid.rows - 1.001);
  const column = Math.floor(fx), row = Math.floor(fy), offsetX = fx - column, offsetY = fy - row, index = row * grid.cols + column, data = grid.data;
  return lerp(lerp(data[index], data[index + 1], offsetX), lerp(data[index + grid.cols], data[index + grid.cols + 1], offsetX), offsetY);
}

/** Surface id (config/world/catalog.ts SURFACE) of the nearest cell; 0 ('ash') off the grid or without one. */
export function surfaceAt(map: { surface: Grid<Uint8Array | Float32Array>, decks?: GameMap['decks'] }, positionX: number, positionY: number) {
  const grid = map.surface;
  if (!grid) return 0;
  if (map.decks && deckOver(map.decks, positionX, positionY)) return BRIDGE;
  const column = Math.round((positionX - grid.x0) / grid.cell), radius = Math.round((positionY - grid.y0) / grid.cell);
  return column < 0 || radius < 0 || column >= grid.cols || radius >= grid.rows ? 0 : grid.data[radius * grid.cols + column];
}

/** Height of the water that stands at (x, y) (map.top), or null where there is none. */
export function waterAt(map: GameMap, positionX: number, positionY: number) {
  const grid = map.top;
  if (!grid) return null;
  const column = Math.round((positionX - grid.x0) / grid.cell), radius = Math.round((positionY - grid.y0) / grid.cell);
  const top = column < 0 || radius < 0 || column >= grid.cols || radius >= grid.rows ? -Infinity : grid.data[radius * grid.cols + column];
  return top === -Infinity ? null : top;
}

/** Height of the feet of somebody `height` tall at (x, y): on the ground, and where the water is too deep for that they swim, so that MAP_RULES.afloat of them shows. */
export function feetAt(map: GameMap, positionX: number, positionY: number, height: number) {
  const ground = heightAt(map, positionX, positionY), top = waterAt(map, positionX, positionY);
  return top === null ? ground : Math.max(ground, top - (1 - MAP_RULES.afloat) * height);
}

/** Height of the ground itself (sim units) at (x, y): the map's height grid, and the top of its rampart. */
export function groundAt(map: GameMap, positionX: number, positionY: number) {
  const height = sampleGrid(map.height, positionX, positionY);
  return map.crown ? crownAt(map.crown, positionX, positionY, height) : height;
}

const beyond = new WeakMap<GameMap, ReturnType<typeof valleyCutter>>(); // of every map: its valleys, cut into the land out there

/** Height of the land at (x, y), also beyond the map's own ground: over a plain that goes on, elsewhere as at its edge, but for the valleys that lead out of it. */
export function landAt(map: GameMap, positionX: number, positionY: number) {
  const grid = map.height;
  if (positionX >= grid.x0 && positionY >= grid.y0 && positionX <= grid.x0 + (grid.cols - 1) * grid.cell && positionY <= grid.y0 + (grid.rows - 1) * grid.cell) return groundAt(map, positionX, positionY);
  if (map.plateau) return plateauAt(map.plateau, positionX, positionY);
  let cut = beyond.get(map);
  if (!cut) beyond.set(map, (cut = valleyCutter(map.passes ?? [], (px: number, py: number) => groundAt(map, px, py), gridBounds(grid))));
  return cut(positionX, positionY, groundAt(map, positionX, positionY));
}

/** Height of what one stands on at (x, y): the ground, the bridge over it, or what lies on it of a wall that fell. */
export function heightAt(map: GameMap, positionX: number, positionY: number) {
  const land = (map.decks && deckOver(map.decks, positionX, positionY)?.top) ?? landAt(map, positionX, positionY);
  return map.breaches ? onSlabs(map.breaches, positionX, positionY, land) : land;
}

/** The most that the ground rises or falls between any two of the points on a circle of r around (x, y) and its middle. */
export function unevenness(map: GameMap, positionX: number, positionY: number, radius: number) {
  let lo = heightAt(map, positionX, positionY), hi = lo;
  for (let index = 0; index < 12; index++) {
    const angle = (index / 12) * Math.PI * 2, height = heightAt(map, positionX + Math.cos(angle) * radius, positionY + Math.sin(angle) * radius);
    lo = Math.min(lo, height);
    hi = Math.max(hi, height);
  }
  return hi - lo;
}
