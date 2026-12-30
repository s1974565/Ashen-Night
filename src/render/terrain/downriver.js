// The land around a valley whose river runs out of the field (map.outflow): its mountains come down into foothills, the valley opens like a funnel, and all of it falls gently away with the river
// in its lowest line, down to the plain that the sky draws from there on (sky/capital.js). To the south it climbs to the lake behind the dam (map.reservoir).
import { RENDER } from '../../config/index.js';
import { gapAt } from '../../core/capital.js';
import { chaikin } from '../../core/curve.js';
import { taperDist } from '../../core/geom.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { crests, fbm, ridged } from '../../core/noise.js';
import { gridBounds } from '../../core/valley.js';

const F = RENDER.terrain.far, D = F.downriver, L = F.highland;

/** How far the land has fallen `d` units outside the field. */
export const fallAt = (d) => (D.fall.slope * d * d) / (d + D.fall.ease);

/** Height of the plain in the end; 0 on maps without such a river. */
export const lowOf = ({ outflow }) => (outflow ? -fallAt(F.reach) : 0);

/** How much of their height the ridges on the horizon have in the direction `az` (rad): where the river goes they are low. */
export const ridgesAt = ({ outflow, arena }, az) => (outflow ? gapAt({ az: Math.atan2(outflow[1][1] - arena.h / 2, outflow[1][0] - arena.w / 2), half: D.ridges.half }, az, D.ridges.left) : 1);

/** The course of the river out there, in 4 × as many points as the map tells. */
export const courseOf = ({ outflow }) => chaikin(outflow, 2);

/** How far (x, y) lies beside a course of points [x, y, half its width]: less than 0 within it. */
function besideCourse(course, x, y) {
  let least = Infinity;
  for (let i = 1; i < course.length; i++) least = Math.min(least, taperDist(x, y, course[i - 1], course[i]));
  return least;
}

/**
 * Height along the border of the grid, (x, y on it, over) -> its mean over so many units to both sides: with the distance it forgets the single peaks, which would else run on outward as furrows.
 */
function borderOf(grid, hAt) {
  const { x0, y0, x1, y1 } = gridBounds(grid), w = x1 - x0, h = y1 - y0, n = Math.round((2 * (w + h)) / grid.cell), step = (2 * (w + h)) / n;
  const at = (s) => (s < w ? [x0 + s, y0] : s < w + h ? [x1, y0 + s - w] : s < 2 * w + h ? [x1 - (s - w - h), y1] : [x0, y1 - (s - 2 * w - h)]);
  const sum = new Float64Array(3 * n + 1); // three times around, so that no window runs out of it
  for (let i = 0; i < 3 * n; i++) sum[i + 1] = sum[i] + hAt(...at((i % n) * step));
  const upTo = (s) => { const i = Math.floor(s); return lerp(sum[i], sum[i + 1], s - i); };
  return (x, y, over) => {
    const s = (y <= y0 ? x - x0 : x >= x1 ? w + y - y0 : y >= y1 ? w + h + x1 - x : 2 * w + h + y1 - y) / step, half = Math.min(over, w + h) / step;
    return half < 1 ? hAt(x, y) : (upTo(n + s + half) - upTo(n + s - half)) / (2 * half);
  };
}

/** Height of the land at (x, y), the grid itself included; its `wet(x, y)` says where the river's bed and its bare banks are (0..1). */
export function downriverHeightFn(grid, hAt, map) {
  const { x0, y0, x1, y1 } = gridBounds(grid), course = courseOf(map).filter(([, y], i, all) => i < 2 || all[i - 1][1] > y0 - F.reach), border = borderOf(grid, hAt), { reservoir } = map, { valley: V, hills: H, roll: R, stream: S } = D;
  const heightAt = (x, y) => {
    const bx = clamp(x, x0, x1), by = clamp(y, y0, y1), d = Math.hypot(x - bx, y - by);
    if (d <= 0) return hAt(bx, by);
    const off = besideCourse(course, x, y), beside = smoothstep(V.half[0] + V.half[1] * d, V.side[0] + V.side[1] * d, off);
    const hills = H.amp * lerp(H.base, 1, Math.pow(crests(x / H.scale, y / H.scale, 45, 5), H.sharp)) * (1 - smoothstep(H.out[0], H.out[1], d)) * beside;
    const land = hills - fallAt(d) + (fbm(x / R.scale, y / R.scale, 47, 3) - 0.5) * 2 * R.amp * smoothstep(...R.beside, off);
    const height = lerp(border(bx, by, d * D.forget), land, lerp(smoothstep(0, D.blend[0], d), smoothstep(0, D.blend[1], d), beside)) - S.deep * (1 - smoothstep(...S.bank, off)) * smoothstep(0, 60, d);
    return reservoir ? highland(reservoir, x, y, d, height) : height;
  };
  heightAt.wet = (x, y) => 1 - smoothstep(...S.bare, besideCourse(course, x, y));
  return heightAt;
}

/** The lake behind the dam lies up among mountains. */
function highland({ level, line }, x, y, d, height) {
  const up = smoothstep(...L.from, y) * smoothstep(0, L.blend, d);
  if (!up) return height;
  const off = besideCourse(line, x, y), shore = level + L.shore * smoothstep(...L.climb, off) - L.deep * (1 - smoothstep(...L.bed, off));
  const peaks = shore + L.peaks * Math.pow(ridged(x / L.scale, y / L.scale, 43, 4), 1.5) * smoothstep(...L.stand, off);
  return lerp(height, lerp(height, peaks, 1 - smoothstep(...L.out, off)), up);
}

/** The rings of its mesh, every second one where the quality asks for few. */
export const downriverRings = (most) => (most <= D.few ? D.rings.filter((_, i) => i % 2 || !i) : D.rings);
