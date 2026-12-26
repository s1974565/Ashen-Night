// The ground itself: height and surface grids of a map, and what a surface does to feet and paths.
import { SURFACE_TUNING, SURFACE } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';

const SURF_SPEED = Float64Array.from(SURFACE, (k) => SURFACE_TUNING[k].speed);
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
  const c = Math.round((x - g.x0) / g.cell), r = Math.round((y - g.y0) / g.cell);
  return c < 0 || r < 0 || c >= g.cols || r >= g.rows ? 0 : g.data[r * g.cols + c];
}

/** Ground height (sim units) at (x, y) from the map's height grid. */
export function heightAt(map, x, y) {
  return sampleGrid(map.height, x, y);
}
