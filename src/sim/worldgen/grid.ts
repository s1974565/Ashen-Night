import type { Pair } from '../types.ts';
import type { Layout } from '../terrain.ts';
import type { Shape } from './types.ts';
// Grid helpers for world generation: cell ranges, rectangle/segment/oriented-box stamping over {x0, y0, cell, cols, rows}.
// Generators here and in the pipeline steps are step generators (core/tasks.ts): they yield where the page may take a turn.
import { SLICE } from '../../config/game.ts';
import { clamp } from '../../core/math.ts';
import { alongPoly, closestOnSeg, polyLength, shapeDist } from '../../core/geom.ts';

export { alongPoly, polyLength };

/** Places and sizes in a finished map are kept to a tenth of a unit. */
export const round1 = (value: number) => Math.round(value * 10) / 10;

/** Clamped cell index range [c0, r0, c1, r1] covering the world rectangle. */
function cellRange(layout: Layout, x0: number, y0: number, x1: number, y1: number) {
  return [
    clamp(Math.ceil((x0 - layout.x0) / layout.cell), 0, layout.cols - 1), clamp(Math.ceil((y0 - layout.y0) / layout.cell), 0, layout.rows - 1),
    clamp(Math.floor((x1 - layout.x0) / layout.cell), 0, layout.cols - 1), clamp(Math.floor((y1 - layout.y0) / layout.cell), 0, layout.rows - 1),
  ];
}

/** Call fn(i, x, y) for the cell centres c0 .. c1 of row r. */
function eachInRow(layout: Layout, row: number, c0: number, c1: number, fn: (index: number, positionX: number, positionY: number) => void) {
  const positionY = layout.y0 + row * layout.cell;
  for (let column = c0, cellIndex = row * layout.cols + c0; column <= c1; column++, cellIndex++) fn(cellIndex, layout.x0 + column * layout.cell, positionY);
}

/** Call fn(i, x, y) for every cell centre inside the world rectangle. */
function eachCell(layout: Layout, x0: number, y0: number, x1: number, y1: number, fn: (index: number, positionX: number, positionY: number) => void) {
  const [c0, r0, c1, r1] = cellRange(layout, x0, y0, x1, y1);
  for (let row = r0; row <= r1; row++) eachInRow(layout, row, c0, c1, fn);
}

/** eachCell as a step generator (pauses every few rows). */
export function* eachCellSteps(layout: Layout, x0: number, y0: number, x1: number, y1: number, fn: (index: number, positionX: number, positionY: number) => void) {
  const [c0, r0, c1, r1] = cellRange(layout, x0, y0, x1, y1);
  for (let row = r0; row <= r1; row++) {
    eachInRow(layout, row, c0, c1, fn);
    if (row % SLICE.rows === 0) yield;
  }
}

/** eachCellSteps over the whole grid. */
export const everyCell = (layout: Layout, fn: (index: number, positionX: number, positionY: number) => void) => eachCellSteps(layout, layout.x0, layout.y0, Infinity, Infinity, fn);

/** Call fn(i, d, qx, qy, t) for cells within r of segment a-b (d distance, q closest point, t along 0..1). */
export function stampSegment(
  layout: Layout, ax: number, ay: number, bx: number, by: number, radius: number,
  fn: (index: number, distance: number, positionX: number, positionY: number, progress: number) => void
) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, r2 = radius * radius;
  const [c0, r0, c1, r1] = cellRange(layout, Math.min(ax, bx) - radius, Math.min(ay, by) - radius, Math.max(ax, bx) + radius, Math.max(ay, by) + radius);
  for (let row = r0; row <= r1; row++) {
    const positionY = layout.y0 + row * layout.cell;
    for (let column = c0, cellIndex = row * layout.cols + c0; column <= c1; column++, cellIndex++) {
      const positionX = layout.x0 + column * layout.cell;
      let progress = l2 > 0 ? ((positionX - ax) * dx + (positionY - ay) * dy) / l2 : 0;
      progress = progress < 0 ? 0 : progress > 1 ? 1 : progress;
      const qx = ax + dx * progress, qy = ay + dy * progress, d2 = (positionX - qx) * (positionX - qx) + (positionY - qy) * (positionY - qy);
      if (d2 <= r2) fn(cellIndex, Math.sqrt(d2), qx, qy, progress);
    }
  }
}

/** Call fn(i, sd) for cells whose signed distance sd to the oriented box or circle is <= margin. */
export function stampShape(
  layout: Layout, positionX: number, positionY: number, rot: number, hw: number, hh: number, radius: number,
  margin: number, fn: (index: number, distance: number) => void
) {
  const cosine = Math.cos(rot), sine = Math.sin(rot);
  const ex = radius > 0 ? radius : Math.abs(cosine) * hw + Math.abs(sine) * hh, ey = radius > 0 ? radius : Math.abs(sine) * hw + Math.abs(cosine) * hh;
  eachCell(layout, positionX - ex - margin, positionY - ey - margin, positionX + ex + margin, positionY + ey + margin, (cellIndex, px, py) => {
    const sd = shapeDist(positionX, positionY, cosine, sine, hw, hh, radius, px, py);
    if (sd <= margin) fn(cellIndex, sd);
  });
}

/** Call fn(i, sd) for cells near an obstacle-like object {shape, x, y, rot, r | hw, hh}. */
export function stampObject(layout: Layout, shape: Shape, margin: number, fn: (index: number, distance: number) => void) {
  if (shape.shape === 'circle') stampShape(layout, shape.x, shape.y, 0, 0, 0, shape.r, margin, fn);
  else stampShape(layout, shape.x, shape.y, shape.rot || 0, shape.hw, shape.hh, 0, margin, fn);
}

/** Distance from (x, y) to a polyline. */
export function polyDist(pts: readonly (readonly number[])[], positionX: number, positionY: number) {
  let middle = Infinity;
  for (let cellIndex = 1; cellIndex < pts.length; cellIndex++) {
    const [qx, qy] = closestOnSeg(positionX, positionY, pts[cellIndex - 1][0], pts[cellIndex - 1][1], pts[cellIndex][0], pts[cellIndex][1]);
    middle = Math.min(middle, Math.hypot(positionX - qx, positionY - qy));
  }
  return middle;
}

/** Resample a polyline every `step` units (keeps both ends). */
export function resample(pts: readonly (readonly number[])[], step: number): Pair[] {
  const cum = polyLength(pts), total = cum[cum.length - 1], count = Math.max(1, Math.round(total / step)), out: Pair[] = [];
  for (let slot = 0; slot <= count; slot++) {
    const point = alongPoly(pts, cum, (slot / count) * total);
    out.push([point.x, point.y]);
  }
  return out;
}
