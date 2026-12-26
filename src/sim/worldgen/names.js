// Korean place names (root + suffix per zone kind) and named zones: settlements, lakes, rivers, forests, fields,
// the canyon, a hill and the open wastes.
import { NAMES, ZONES } from '../../config/worldgen.js';
import { SLICE } from '../../config/game.js';
import { polyDist } from './grid.js';
import { inArena, perArea } from './context.js';

/** A fresh Korean name for a zone kind (one-syllable suffixes join, longer ones follow a space). */
export function placeName(ctx, kind, suffix) {
  const rng = ctx.rng, used = (ctx.usedNames ??= new Set()), list = NAMES.suffix[kind] || NAMES.suffix.village;
  for (let t = 0; t < 40; t++) {
    const root = rng.pick(NAMES.roots), suf = suffix ?? rng.pick(list), name = suf.length === 1 ? root + suf : `${root} ${suf}`;
    if (used.has(name) || used.has(root)) continue;
    used.add(name);
    used.add(root);
    return name;
  }
  return `${rng.pick(NAMES.roots)}${list[0]}`;
}

/** Greedy clusters of points: up to `max` centres with at least `min` points within `r`, `sep` apart. */
function* clusters(points, r, min, sep, max) {
  const out = [], left = points.slice();
  while (out.length < max && left.length) {
    yield;
    let best = null, bn = 0;
    for (let i = 0, k = 0; i < left.length; i += Math.max(1, Math.floor(left.length / 200)), k++) {
      if (k % SLICE.obstacles === 0) yield;
      const [x, y] = left[i], n = left.reduce((c, [px, py]) => c + ((px - x) ** 2 + (py - y) ** 2 < r * r), 0);
      if (n > bn) { bn = n; best = [x, y]; }
    }
    if (!best || bn < min) break;
    const near = left.filter(([px, py]) => (px - best[0]) ** 2 + (py - best[1]) ** 2 < r * r);
    const cx = near.reduce((s, p) => s + p[0], 0) / near.length, cy = near.reduce((s, p) => s + p[1], 0) / near.length;
    out.push([cx, cy]);
    for (let i = left.length - 1; i >= 0; i--) if ((left[i][0] - cx) ** 2 + (left[i][1] - cy) ** 2 < sep * sep) left.splice(i, 1);
  }
  return out;
}

/** Build map.zones and name the settlements (site.name). */
export function* buildZones(ctx) {
  const Z = ZONES, zones = [];
  const add = (kind, x, y, r, name) => zones.push({
    kind, name: name ?? placeName(ctx, kind), x: Math.round(x), y: Math.round(y), r: Math.round(r),
  });
  for (const s of ctx.sites) {
    s.name = placeName(ctx, s.type, s.type === 'outpost' && ctx.biomeId === 'frost' ? NAMES.research : undefined);
    add(s.type, s.x, s.y, s.type === 'city' && s.metro ? Math.min(ctx.w, ctx.h) / 2 : s.r, s.name);
  }
  for (const l of ctx.lakes) add('lake', l.x, l.y, l.r);
  for (const rv of ctx.rivers) {
    const inside = rv.pts.filter(([x, y]) => inArena(ctx, x, y, 200));
    if (!inside.length) continue;
    const [x, y] = inside.reduce((m, p) => (Math.hypot(p[0] - ctx.w / 2, p[1] - ctx.h / 2) < Math.hypot(m[0] - ctx.w / 2, m[1] - ctx.h / 2) ? p : m));
    add('river', x, y, Z.river);
  }
  const trees = ctx.forests.map((o) => [o.x, o.y]);
  for (const [x, y] of yield* clusters(trees, Z.forest.r, Z.forest.min, Z.forest.sep, perArea(ctx, Z.forest.max))) add('forest', x, y, Z.forest.r);
  const fields = ctx.fields.filter((f) => inArena(ctx, f.x, f.y)).map((f) => [f.x, f.y]);
  for (const [x, y] of yield* clusters(fields, Z.field.r, Z.field.min, Z.field.sep, perArea(ctx, Z.field.max))) add('field', x, y, Z.field.r);
  if (ctx.recipe.special?.canyon || ctx.biomeId === 'badlands') add('canyon', ctx.w / 2, ctx.h / 2, Math.min(ctx.w, ctx.h) * 0.45);
  const hill = ctx.hills.reduce((m, h) => (!m || h.h > m.h ? h : m), null);
  if (hill && !ctx.sites.some((s) => Math.hypot(s.x - hill.x, s.y - hill.y) < s.r)) add('hill', hill.x, hill.y, hill.r);
  if (['ashplain', 'badlands', 'frost'].includes(ctx.biomeId)) {
    for (let t = 0; t < 30; t++) {
      const x = ctx.rng.range(0.2, 0.8) * ctx.w, y = ctx.rng.range(0.2, 0.8) * ctx.h;
      if (zones.every((z) => Math.hypot(z.x - x, z.y - y) > z.r + Z.waste * 0.6) && ctx.rivers.every((rv) => polyDist(rv.pts, x, y) > Z.waste)) {
        add('wasteland', x, y, Z.waste);
        break;
      }
    }
  }
  return zones;
}
