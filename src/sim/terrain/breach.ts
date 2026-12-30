import type { Breach, Grid } from './types.ts';
// What a wall held back comes down with it: where a piece of the outer rampart fell, the edge of the terrace becomes a slope of rubble (RAMPART.breach), with the large pieces of the wall on it (slabs.ts).
import { RAMPART } from '../../config/index.ts';
import { NORTH, angleDiff, clamp, lerp, smoothstep } from '../../core/math.ts';
import { hash2 } from '../../core/noise.ts';
import { sampleGrid } from './ground.ts';

const { r: radius, each } = RAMPART.outer, { back, ahead, blend, slabs: SLABS } = RAMPART.breach, SPAN = 24; // units to either side by which a slab finds its lie

/** Lay the slope through pieces k0 .. k1 of the wall around (mx, my) into a height grid; returns the box that changed. */
export function carveBreach(grid: Grid, mx: number, my: number, k0: number, k1: number) {
  const { x0, y0, cell, cols, rows, data } = grid, from = NORTH + (k0 - 0.5) * each, to = NORTH + (k1 + 0.5) * each, mid = (from + to) / 2, wide = (to - from) / 2;
  const at = (distance: number, angle: number) => {
    const cosine = clamp(Math.round((mx + Math.cos(angle) * distance - x0) / cell), 0, cols - 1), width = clamp(Math.round((my + Math.sin(angle) * distance - y0) / cell), 0, rows - 1);
    return data[width * cols + cosine];
  };
  const reach = radius + ahead + 40, box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, next = [];
  for (let index = 0; index < rows; index++) for (let column = 0; column < cols; column++) {
    const positionX = x0 + column * cell, positionY = y0 + index * cell, dx = positionX - mx, dy = positionY - my, distance = Math.hypot(dx, dy);
    if (dy > 0 || distance > reach || distance < radius - back) continue;
    const angle = Math.atan2(dy, dx), off = (Math.abs(angleDiff(mid, angle)) - wide) * distance;
    if (off > blend || distance > radius + ahead) continue;
    const distanceAlong = (distance - (radius - back)) / (back + ahead), slope = lerp(
      at(radius - back - cell, angle), at(radius + ahead + cell, angle), smoothstep(-0.08, 1.05, distanceAlong)
    ), otherIndex = index * cols + column;
    next.push([otherIndex, lerp(data[otherIndex], slope, 1 - smoothstep(-4, blend, off))]);
    box.x0 = Math.min(box.x0, positionX); box.x1 = Math.max(box.x1, positionX);
    box.y0 = Math.min(box.y0, positionY); box.y1 = Math.max(box.y1, positionY);
  }
  for (const [index, height] of next) data[index] = height;
  return box;
}

/** What lies where piece k around (mx, my) fell, on the slope that is in the grid by now. road: one went through there. The same for a piece every time. */
export function laySlabs(grid: Grid, mx: number, my: number, slot: number, road: boolean): Breach {
  const angle = NORTH + slot * each, cos = Math.cos(angle), sin = Math.sin(angle), places = SLABS.rows.flatMap((row) => SLABS.cols.map((col) => [row, col])), slabs: Breach['slabs'] = [];
  const chance = (index: number, count: number) => hash2(slot * 31 + index, count, 77), between = ([from, to]: readonly number[], offsetX: number) => lerp(from, to, offsetX);
  const paved = ([, col]: number[]) => road && col === 0, gaps = new Set(places.map((_, index) => index).filter((index) => !paved(places[index])).sort((index, otherIndex) => chance(index, 9) - chance(otherIndex, 9)).slice(0, SLABS.gaps));
  places.forEach((place, index) => {
    if (gaps.has(index)) return;
    const [row, col] = place, own = paved(place), offsetX = col + (own ? 0 : (chance(index, 0) * 2 - 1) * SLABS.stray[0]), distance = radius - row + (chance(index, 1) * 2 - 1) * SLABS.stray[1];
    const positionX = mx + cos * distance - sin * offsetX, positionY = my + sin * distance + cos * offsetX, rise = (dx: number, dy: number) => (sampleGrid(grid, positionX + dx, positionY + dy) - sampleGrid(grid, positionX - dx, positionY - dy)) / (2 * SPAN);
    slabs.push({ x: positionX, y: positionY, rot: angle + Math.PI / 2 + (chance(index, 2) * 2 - 1) * SLABS.turn * (own ? 0.6 : 1), hw: own ? SLABS.road[0] : between(SLABS.half[0], chance(index, 3)), hh: own ? SLABS.road[1] : between(SLABS.half[1], chance(index, 4)),
      top: sampleGrid(grid, positionX, positionY) + between(SLABS.proud, chance(index, 5)), east: rise(SPAN, 0) + (chance(index, 6) * 2 - 1) * SLABS.tilt, south: rise(0, SPAN) + (chance(index, 7) * 2 - 1) * SLABS.tilt, paved: own });
  });
  const far = Math.hypot(SLABS.road[0], SLABS.half[0][1]) + SLABS.lip[0], xs = slabs.map((slab) => slab.x), ys = slabs.map((slab) => slab.y);
  return { k: slot, x: mx, y: my, a: angle, slabs, box: { x0: Math.min(...xs) - far, y0: Math.min(...ys) - far, x1: Math.max(...xs) + far, y1: Math.max(...ys) + far } };
}
