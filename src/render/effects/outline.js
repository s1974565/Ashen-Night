// Dashed lines that hug the ground: the edge of a strike's area and of a supply station, drawn into the per-frame streaks.
import { FX } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';

const O = FX.outline;

/** Returns {ring(...), lane(...), cross(...), box(...)}: dashed outlines that follow the terrain under them. */
export function createOutline(streaks, ground) {
  const dash = (ax, az, bx, bz, width, c, k) => streaks.add(ax, ground(ax, az) + O.lift, az, bx, ground(bx, bz) + O.lift, bz, width, c, k, 1);

  /**
   * Ring of radius r at sim (x, z), colour c × k. arc: share of it that is lit (the rest stays faint); turn: slow rotation of the
   * dashes (radians); posts: light posts this high stand along it, so that it shows over dips and through a crowd; width: half width.
   */
  function ring(x, z, r, c, k, arc = 1, turn = 0, posts = 0, width = O.width) {
    const n = clamp(Math.round((TAU * r) / O.segment), O.min, O.max), step = TAU / n;
    for (let i = 0; i < n; i++) {
      const a = turn + i * step, b = a + step * O.dash;
      const lit = (i + 0.5) / n <= arc ? 1 : O.rest;
      const ax = x + Math.cos(a) * r, az = z + Math.sin(a) * r;
      dash(ax, az, x + Math.cos(b) * r, z + Math.sin(b) * r, width, c, k * lit);
      if (!posts || i % O.postEvery) continue;
      const ay = ground(ax, az) + O.lift;
      streaks.add(ax, ay + posts, az, ax, ay, az, width * O.post, c, k * lit * O.postGain, 0);
    }
  }

  /** Dashes from (x, z) along the unit vector (ux, uz) for `length`, moved on by the share `slide` of a step. */
  function line(x, z, ux, uz, length, c, k, slide) {
    const n = Math.max(1, Math.round(length / O.stride)), step = length / n;
    for (let i = 0; i < n; i++) {
      const from = (i + slide) * step, to = Math.min(length, from + step * O.dash);
      dash(x + ux * from, z + uz * from, x + ux * to, z + uz * to, O.width, c, k);
    }
  }

  /** An arrowhead across a lane, `half` wide to either side and `back` deep, with its tip at (x, z). */
  function chevron(x, z, ux, uz, half, back, c, k) {
    for (let side = -1; side <= 1; side += 2) dash(x - ux * back - uz * half * side, z - uz * back + ux * half * side, x, z, O.width, c, k);
  }

  /**
   * Lane that runs `length` from (x, z) along the unit vector (ux, uz), `half` wide to either side, to a point. Its edges and its
   * arrowheads move the same way, `moved` units by now: a file of arrowheads down the middle, or with `files` one along each of n, `gap` apart.
   */
  function lane(x, z, ux, uz, length, half, c, k, moved, files) {
    for (let side = -1; side <= 1; side += 2) line(x - uz * half * side, z + ux * half * side, ux, uz, length, c, k, (moved / O.stride) % 1);
    line(x + uz * half, z - ux * half, -uz, ux, half * 2, c, k, 0);
    const { arrows: A } = O, n = files?.n ?? 1, wide = (files ? files.gap / 2 : half) * A.half, back = files ? wide * 2 : half * A.depth;
    const tip = length + half * O.point, end = files ? length : tip;
    chevron(x + ux * tip, z + uz * tip, ux, uz, half, half * O.point, c, k);
    for (let s = back + (moved % A.every); s < end; s += A.every) {
      const fade = Math.min(1, (s - back) / A.every, (end - s) / A.every); // neither end pops
      for (let i = 0; i < n; i++) {
        const side = files ? (i - (n - 1) / 2) * files.gap : 0;
        chevron(x + ux * s - uz * side, z + uz * s + ux * side, ux, uz, wide, back, c, k * A.gain * fade);
      }
    }
  }

  /** An X over (x, z), `half` long to each side: nothing called here gets through. */
  function cross(x, z, half, c, k) {
    for (let side = -1; side <= 1; side += 2) dash(x - half, z - half * side, x + half, z + half * side, O.width, c, k);
  }

  /** Around a wall at (x, z) that runs `half` to either side along `rot`, `deep` off its middle, with posts at its corners. */
  function box(x, z, rot, half, deep, c, k, post, width = O.width) {
    const ux = Math.cos(rot), uz = Math.sin(rot), at = (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v];
    const corners = [at(-half, -deep), at(half, -deep), at(half, deep), at(-half, deep)];
    corners.forEach(([ax, az], i) => {
      const [bx, bz] = corners[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / O.stride)), y = ground(ax, az) + O.lift;
      for (let j = 0; j < n; j++) {
        const s = j / n, e = (j + O.dash) / n;
        dash(ax + (bx - ax) * s, az + (bz - az) * s, ax + (bx - ax) * e, az + (bz - az) * e, width, c, k);
      }
      streaks.add(ax, y + post, az, ax, y, az, width * O.post, c, k * O.postGain, 0);
    });
  }

  return { ring, lane, cross, box };
}
