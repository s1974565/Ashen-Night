// How the swarm's roof breaks: a lattice of points cut into pieces with ragged outlines, a few large ones and many small ones between them. No gaps: every triangle belongs to one.
import { valueNoise } from '../../core/noise.js';

/** Middles for the pieces over [x0, x1] x [y0, y1], the largest first: {x, y, r}. sizes: [{r, share: of the ground that its kind is to cover}]. */
function middles(rng, [x0, x1, y0, y1], sizes) {
  const all = [];
  for (const { r, share } of sizes) {
    for (let left = Math.ceil(((x1 - x0) * (y1 - y0) * share) / (Math.PI * r * r)); left > 0; left--) {
      const x = rng.range(x0, x1), y = rng.range(y0, y1);
      if (all.every((m) => Math.hypot(m.x - x, m.y - y) > (m.r + r) * 0.8)) all.push({ x, y, r });
    }
  }
  return all;
}

/** The outlines of a set of triangles that all turn the same way, as closed loops of points; what they enclose lies to the same side all along. */
export function outlines(triangles) {
  const key = (a, b) => `${a},${b}`, edges = new Map(), next = new Map();
  for (const [a, b, c] of triangles) for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.set(key(p, q), [p, q]);
  for (const [p, q] of edges.values()) if (!edges.has(key(q, p))) next.set(p, [...next.get(p) ?? [], q]);
  const loops = [];
  for (const first of next.keys()) while (next.get(first).length) {
    const loop = [];
    let at = first;
    do { loop.push(at); at = next.get(at).pop(); } while (at !== first);
    loops.push(loop);
  }
  return loops;
}

/**
 * Step generator: cuts a lattice of nx x ny cells, whose point (j, i) lies at at(j, i) = [x, y], into pieces: [{r, triangles [[a, b, c]], loops [[a, ...]]}] of point numbers j * (nx + 1) + i.
 * Seen from above with y to the south the triangles run counterclockwise where j counts to the north. ragged: how far an outline strays.
 */
export function* cutUp(rng, nx, ny, at, { sizes, ragged }) {
  const corners = [at(0, 0), at(0, nx), at(ny, 0), at(ny, nx)], xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  const all = middles(rng, [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], sizes), pieces = all.map(({ r }) => ({ r, triangles: [], loops: [] }));
  const give = (points) => {
    const [x, y] = [0, 1].map((k) => points.reduce((sum, [j, i]) => sum + at(j, i)[k], 0) / 3), stray = (valueNoise(x / 60, y / 60, 81) - 0.5) * ragged, bend = (valueNoise(x / 60, y / 60, 83) - 0.5) * ragged;
    let best = 0, least = Infinity;
    all.forEach((m, k) => { const d = Math.hypot(m.x - x - stray, m.y - y - bend) - m.r; if (d < least) { least = d; best = k; } });
    pieces[best].triangles.push(points.map(([j, i]) => j * (nx + 1) + i));
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = [j, i], b = [j, i + 1], c = [j + 1, i], d = [j + 1, i + 1];
      if (rng.chance(0.5)) { give([a, b, c]); give([b, d, c]); } else { give([a, b, d]); give([a, d, c]); }
    }
    yield;
  }
  const real = pieces.filter((p) => p.triangles.length);
  for (const p of real) p.loops = outlines(p.triangles);
  return real;
}
