import type { Point } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
// How the swarm's roof breaks: a lattice of points cut into pieces with ragged outlines, a few large ones and many small ones between them. No gaps: every triangle belongs to one.
import { valueNoise } from '../../core/noise.ts';

type Sizes = readonly { r: number; share: number }[];
export interface Piece { r: number; triangles: number[][]; loops: number[][] }

/** Middles for the pieces over [x0, x1] x [y0, y1], the largest first: {x, y, r}. sizes: [{r, share: of the ground that its kind is to cover}]. */
function middles(rng: Rng, [x0, x1, y0, y1]: readonly number[], sizes: Sizes) {
  const all: (Point & { r: number })[] = [];
  for (const { r: radius, share } of sizes) {
    for (let left = Math.ceil(((x1 - x0) * (y1 - y0) * share) / (Math.PI * radius * radius)); left > 0; left--) {
      const posX = rng.range(x0, x1), posY = rng.range(y0, y1);
      if (all.every((middle) => Math.hypot(middle.x - posX, middle.y - posY) > (middle.r + radius) * 0.8)) all.push({ x: posX, y: posY, r: radius });
    }
  }
  return all;
}

/** The outlines of a set of triangles that all turn the same way, as closed loops of points; what they enclose lies to the same side all along. */
export function outlines(triangles: number[][]) {
  const key = (angle: number, second: number) => `${angle},${second}`, edges = new Map<string, number[]>(), next = new Map<number, number[]>();
  for (const [angle, second, color] of triangles) for (const [point, nextPoint] of [[angle, second], [second, color], [color, angle]]) edges.set(key(point, nextPoint), [point, nextPoint]);
  for (const [point, nextPoint] of edges.values()) if (!edges.has(key(nextPoint, point))) next.set(point, [...next.get(point) ?? [], nextPoint]);
  const loops = [];
  for (const first of next.keys()) while (next.get(first)!.length) {
    const loop = [];
    let at = first;
    do { loop.push(at); at = next.get(at)!.pop()!; } while (at !== first);
    loops.push(loop);
  }
  return loops;
}

/**
 * Step generator: cuts a lattice of nx x ny cells, whose point (j, i) lies at at(j, i) = [x, y], into pieces: [{r, triangles [[a, b, c]], loops [[a, ...]]}] of point numbers j * (nx + 1) + i.
 * Seen from above with y to the south the triangles run counterclockwise where j counts to the north. ragged: how far an outline strays.
 */
export function* cutUp(rng: Rng, nx: number, ny: number, at: (row: number, column: number) => number[], { sizes, ragged }: { sizes: Sizes; ragged: number }) {
  const corners = [at(0, 0), at(0, nx), at(ny, 0), at(ny, nx)], xs = corners.map((color) => color[0]), ys = corners.map((color) => color[1]);
  const all = middles(rng, [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], sizes), pieces: Piece[] = all.map(({ r: radius }) => ({ r: radius, triangles: [], loops: [] }));
  const give = (points: number[][]) => {
    const [posX, posY] = [0, 1].map((offset) => points.reduce((sum, [step, index]) => sum + at(step, index)[offset], 0) / 3), stray = (valueNoise(posX / 60, posY / 60, 81) - 0.5) * ragged, bend = (valueNoise(posX / 60, posY / 60, 83) - 0.5) * ragged;
    let best = 0, least = Infinity;
    all.forEach((middle, offset) => { const distance = Math.hypot(middle.x - posX - stray, middle.y - posY - bend) - middle.r; if (distance < least) { least = distance; best = offset; } });
    pieces[best].triangles.push(points.map(([component, index]) => component * (nx + 1) + index));
  };
  for (let row = 0; row < ny; row++) {
    for (let index = 0; index < nx; index++) {
      const start = [row, index], second = [row, index + 1], center = [row + 1, index], depth = [row + 1, index + 1];
      if (rng.chance(0.5)) { give([start, second, center]); give([second, depth, center]); } else { give([start, second, depth]); give([start, depth, center]); }
    }
    yield;
  }
  const real = pieces.filter((point) => point.triangles.length);
  for (const point of real) point.loops = outlines(point.triangles);
  return real;
}
