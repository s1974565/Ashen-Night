// What a wall held back comes down with it: where a piece of the outer rampart fell, the edge of the terrace becomes a slope of rubble (RAMPART.breach), with the large pieces of the wall on it (slabs.js).
import { RAMPART as R } from '../../config/index.js';
import { NORTH, angleDiff, clamp, lerp, smoothstep } from '../../core/math.js';
import { hash2 } from '../../core/noise.js';
import { sampleGrid } from './ground.js';

const { r, each } = R.outer, { back, ahead, blend, slabs: S } = R.breach, SPAN = 24; // units to either side by which a slab finds its lie

/** Lay the slope through pieces k0 .. k1 of the wall around (mx, my) into a height grid; returns the box that changed. */
export function carveBreach(grid, mx, my, k0, k1) {
  const { x0, y0, cell, cols, rows, data } = grid, from = NORTH + (k0 - 0.5) * each, to = NORTH + (k1 + 0.5) * each, mid = (from + to) / 2, wide = (to - from) / 2;
  const at = (d, a) => {
    const c = clamp(Math.round((mx + Math.cos(a) * d - x0) / cell), 0, cols - 1), w = clamp(Math.round((my + Math.sin(a) * d - y0) / cell), 0, rows - 1);
    return data[w * cols + c];
  };
  const reach = r + ahead + 40, box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, next = [];
  for (let w = 0; w < rows; w++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * cell, y = y0 + w * cell, dx = x - mx, dy = y - my, d = Math.hypot(dx, dy);
    if (dy > 0 || d > reach || d < r - back) continue;
    const a = Math.atan2(dy, dx), off = (Math.abs(angleDiff(mid, a)) - wide) * d;
    if (off > blend || d > r + ahead) continue;
    const s = (d - (r - back)) / (back + ahead), slope = lerp(at(r - back - cell, a), at(r + ahead + cell, a), smoothstep(-0.08, 1.05, s)), i = w * cols + c;
    next.push([i, lerp(data[i], slope, 1 - smoothstep(-4, blend, off))]);
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
  }
  for (const [i, h] of next) data[i] = h;
  return box;
}

/** What lies where piece k around (mx, my) fell, on the slope that is in the grid by now. road: one went through there. The same for a piece every time. */
export function laySlabs(grid, mx, my, k, road) {
  const a = NORTH + k * each, cos = Math.cos(a), sin = Math.sin(a), places = S.rows.flatMap((row) => S.cols.map((col) => [row, col])), slabs = [];
  const chance = (i, n) => hash2(k * 31 + i, n, 77), between = ([from, to], u) => lerp(from, to, u);
  const paved = ([, col]) => road && col === 0, gaps = new Set(places.map((_, i) => i).filter((i) => !paved(places[i])).sort((i, j) => chance(i, 9) - chance(j, 9)).slice(0, S.gaps));
  places.forEach((place, i) => {
    if (gaps.has(i)) return;
    const [row, col] = place, own = paved(place), u = col + (own ? 0 : (chance(i, 0) * 2 - 1) * S.stray[0]), d = r - row + (chance(i, 1) * 2 - 1) * S.stray[1];
    const x = mx + cos * d - sin * u, y = my + sin * d + cos * u, rise = (dx, dy) => (sampleGrid(grid, x + dx, y + dy) - sampleGrid(grid, x - dx, y - dy)) / (2 * SPAN);
    slabs.push({ x, y, rot: a + Math.PI / 2 + (chance(i, 2) * 2 - 1) * S.turn * (own ? 0.6 : 1), hw: own ? S.road[0] : between(S.half[0], chance(i, 3)), hh: own ? S.road[1] : between(S.half[1], chance(i, 4)),
      top: sampleGrid(grid, x, y) + between(S.proud, chance(i, 5)), east: rise(SPAN, 0) + (chance(i, 6) * 2 - 1) * S.tilt, south: rise(0, SPAN) + (chance(i, 7) * 2 - 1) * S.tilt, paved: own });
  });
  const far = Math.hypot(S.road[0], S.half[0][1]) + S.lip[0], xs = slabs.map((s) => s.x), ys = slabs.map((s) => s.y);
  return { k, x: mx, y: my, a, slabs, box: { x0: Math.min(...xs) - far, y0: Math.min(...ys) - far, x1: Math.max(...xs) + far, y1: Math.max(...ys) + far } };
}
