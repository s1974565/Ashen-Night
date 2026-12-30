// What stands between a giant and whoever it strikes at: the ground, a flood door under its bridge, rock, the walls of a fortress and whatever is built large enough. What is small, thin or low is none.
import { ENEMY_AI } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { heightAt } from './ground.js';
import { bucket, G, segSpan } from './obstacles.js';

const C = ENEMY_AI.cover, WALLS = new Set(C.walls), HALVINGS = 5;

const isCover = (o) => (WALLS.has(o.style) || (o.blocksShots && o.height >= C.height && Math.min(o.r ?? Infinity, o.hw ?? Infinity, o.hh ?? Infinity) >= C.half));

/** The share of the way from a to b, both [x, y, height], at which the ground rises over it before `end`, or 1. */
function groundOn(map, a, b, len, end) {
  const over = (u) => heightAt(map, lerp(a[0], b[0], u), lerp(a[1], b[1], u)) > lerp(a[2], b[2], u);
  for (let d = C.step; d < end; d += C.step) {
    if (!over(d / len)) continue;
    let lo = (d - C.step) / len, hi = d / len;
    for (let i = 0; i < HALVINGS; i++) { const mid = (lo + hi) / 2; if (over(mid)) hi = mid; else lo = mid; }
    return hi;
  }
  return 1;
}

/** The same for what stands on it, but for `but`. */
function builtOn(map, a, b, len, end, but) {
  const ix = map.index, tick = ++ix.tick, n = Math.max(1, Math.ceil(len / (ix.cell / 2))), most = end / len;
  let first = 1;
  for (let s = 0; s <= n && (s - 1) / n < Math.min(first, most); s++) {
    const k = bucket(ix, lerp(a[0], b[0], s / n), lerp(a[1], b[1], s / n));
    if (k < 0) continue;
    for (let j = ix.start[k], e = j + ix.count[k]; j < e; j++) {
      const slot = ix.items[j], o = ix.objs[slot];
      if (ix.stamp[slot] === tick) continue;
      ix.stamp[slot] = tick;
      if (o === but || !isCover(o)) continue;
      const span = segSpan(ix.geo, slot * G, a[0], a[1], b[0], b[1]);
      if (!span) continue;
      const top = (o.base ?? heightAt(map, o.x, o.y)) + o.height, [from, to] = span, fall = b[2] - a[2];
      const u = a[2] + fall * from < top ? from : fall < 0 ? (top - a[2]) / fall : 1; // it comes in over the top and goes down into it
      if (u <= to && u < most) first = Math.min(first, u);
    }
  }
  return first;
}

/** The share of the straight way from a to b, both [x, y, height], at which something stops it; 1 for nothing. spare: so near to b nothing counts any more (whoever stands there may lean on it); but: an obstacle that is no cover, the one it is for. */
export function coverOn(map, a, b, { spare = 0, but = null } = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), end = len - spare;
  if (end <= 0) return 1;
  return Math.min(groundOn(map, a, b, len, end), builtOn(map, a, b, len, end, but));
}

/** Where what flies in a high arc from (x0, y0) to (x, y) comes down: there, or on the first ridge or roof in the last of its way (ENEMY_AI.cover.lob). [x, y] */
export function landsAt(map, x0, y0, x, y) {
  const { back, steep } = C.lob, d = Math.hypot(x - x0, y - y0), n = Math.min(back, d) / (d || 1), z = heightAt(map, x, y), from = [lerp(x, x0, n), lerp(y, y0, n), z + n * d * steep];
  const u = coverOn(map, from, [x, y, z], { spare: C.step });
  return u < 1 ? [lerp(from[0], x, u), lerp(from[1], y, u)] : [x, y];
}
