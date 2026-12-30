// The ground itself: height and surface grids of a map, and what a surface does to feet and paths.
import { MAP_RULES, SURFACE_TUNING, SURFACE } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { plateauAt } from '../../core/plateau.js';
import { gridBounds, valleyCutter } from '../../core/valley.js';
import { crownAt } from './crown.js';
import { deckOver } from './decks.js';
import { onSlabs } from './slabs.js';

const SURF_SPEED = Float64Array.from(SURFACE, (k) => SURFACE_TUNING[k].speed);
const BRIDGE = SURFACE.indexOf('bridge');
const SURF_COST = Float64Array.from(SURFACE, (k) => SURFACE_TUNING[k].nav);

/** Movement multiplier at a point (SURFACE_TUNING speed: wading, mud, snow...). */
export function terrainSpeed(map, x, y) {
  return SURF_SPEED[surfaceAt(map, x, y)];
}

/** Path cost multiplier at a point for nav (SURFACE_TUNING nav). */
export function navCostAt(map, x, y) {
  return SURF_COST[surfaceAt(map, x, y)];
}

/** Footstep material at a point (SURFACE_TUNING step: 'stone', 'metal', 'dirt', 'water', 'snow'...). */
export function stepMaterial(map, x, y) {
  return SURFACE_TUNING[SURFACE[surfaceAt(map, x, y)]].step;
}

// ---------- height ----------

/** Bilinear sample of a {x0, y0, cell, cols, rows, data} grid; outside it the edge value holds. */
export function sampleGrid(g, x, y) {
  const fx = clamp((x - g.x0) / g.cell, 0, g.cols - 1.001), fy = clamp((y - g.y0) / g.cell, 0, g.rows - 1.001);
  const c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r, i = r * g.cols + c, d = g.data;
  return lerp(lerp(d[i], d[i + 1], u), lerp(d[i + g.cols], d[i + g.cols + 1], u), v);
}

/** Surface id (config/catalog.js SURFACE) of the nearest cell; 0 ('ash') off the grid or without one. */
export function surfaceAt(map, x, y) {
  const g = map.surface;
  if (!g) return 0;
  if (map.decks && deckOver(map.decks, x, y)) return BRIDGE;
  const c = Math.round((x - g.x0) / g.cell), r = Math.round((y - g.y0) / g.cell);
  return c < 0 || r < 0 || c >= g.cols || r >= g.rows ? 0 : g.data[r * g.cols + c];
}

/** Height of the water that stands at (x, y) (map.top), or null where there is none. */
export function waterAt(map, x, y) {
  const g = map.top;
  if (!g) return null;
  const c = Math.round((x - g.x0) / g.cell), r = Math.round((y - g.y0) / g.cell);
  const top = c < 0 || r < 0 || c >= g.cols || r >= g.rows ? -Infinity : g.data[r * g.cols + c];
  return top === -Infinity ? null : top;
}

/** Height of the feet of somebody `height` tall at (x, y): on the ground, and where the water is too deep for that they swim, so that MAP_RULES.afloat of them shows. */
export function feetAt(map, x, y, height) {
  const ground = heightAt(map, x, y), top = waterAt(map, x, y);
  return top === null ? ground : Math.max(ground, top - (1 - MAP_RULES.afloat) * height);
}

/** Height of the ground itself (sim units) at (x, y): the map's height grid, and the top of its rampart. */
export function groundAt(map, x, y) {
  const h = sampleGrid(map.height, x, y);
  return map.crown ? crownAt(map.crown, x, y, h) : h;
}

const beyond = new WeakMap(); // of every map: its valleys, cut into the land out there

/** Height of the land at (x, y), also beyond the map's own ground: over a plain that goes on, elsewhere as at its edge, but for the valleys that lead out of it. */
export function landAt(map, x, y) {
  const g = map.height;
  if (x >= g.x0 && y >= g.y0 && x <= g.x0 + (g.cols - 1) * g.cell && y <= g.y0 + (g.rows - 1) * g.cell) return groundAt(map, x, y);
  if (map.plateau) return plateauAt(map.plateau, x, y);
  let cut = beyond.get(map);
  if (!cut) beyond.set(map, (cut = valleyCutter(map.passes ?? [], (px, py) => groundAt(map, px, py), gridBounds(g))));
  return cut(x, y, groundAt(map, x, y));
}

/** Height of what one stands on at (x, y): the ground, the bridge over it, or what lies on it of a wall that fell. */
export function heightAt(map, x, y) {
  const land = (map.decks && deckOver(map.decks, x, y)?.top) ?? landAt(map, x, y);
  return map.breaches ? onSlabs(map.breaches, x, y, land) : land;
}

/** The most that the ground rises or falls between any two of the points on a circle of r around (x, y) and its middle. */
export function unevenness(map, x, y, r) {
  let lo = heightAt(map, x, y), hi = lo;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, z = heightAt(map, x + Math.cos(a) * r, y + Math.sin(a) * r);
    lo = Math.min(lo, z);
    hi = Math.max(hi, z);
  }
  return hi - lo;
}
