// Destroying obstacles: hit points from OBSTACLE_TUNING, bullets, blasts and crushing feet, rubble and falling towers.
import { OBSTACLE_RULES, OBSTACLE_TUNING } from '../../config/index.js';
import { lerp, TAU } from '../../core/math.js';
import { nearList, reindex, unindex } from './obstacles.js';

const tuningCache = new Map();
const FALLBACK_TUNING = { hp: Infinity, bullet: 0, blast: 0, crush: 0, rubble: 1 };

/** OBSTACLE_TUNING row for an obstacle with its style overrides merged (cached per kind and style). */
function obstacleTuning(o) {
  const key = o.style ? `${o.kind}:${o.style}` : o.kind;
  let t = tuningCache.get(key);
  if (!t) {
    const base = OBSTACLE_TUNING[o.kind] ?? FALLBACK_TUNING;
    t = { ...base, ...(o.style && base.styles?.[o.style]) };
    tuningCache.set(key, t);
  }
  return t;
}

/** Set hp, maxHp, explosive and gnawed from OBSTACLE_TUNING, the one place that says how much a kind takes. */
export function applyTuning(o) {
  const t = obstacleTuning(o);
  o.hp = o.maxHp = t.hp * (1 + (t.perFloor ?? 0) * Math.max(0, (o.floors ?? 1) - 1));
  o.explosive = !!t.explode;
  o.gnawed = !!t.gnawed;
  o.rot ??= 0;
}

/**
 * What a camp is to be given later (`camp` on the obstacle, from worldgen) is taken off the ground until then: map.stowed has it, and
 * raiseCamp sets up what belongs to camp `id` and returns it.
 */
export function stowCamps(map) {
  map.stowed = map.obstacles.filter((o) => o.camp !== undefined);
  map.obstacles = map.obstacles.filter((o) => o.camp === undefined);
  for (const o of map.stowed) unindex(map.index, map.index.slotOf.get(o.id));
  map.rev = (map.rev ?? 0) + 1;
}

export function raiseCamp(map, id) {
  const up = map.stowed.filter((o) => o.camp === id);
  map.stowed = map.stowed.filter((o) => o.camp !== id);
  for (const o of up) {
    reindex(map.index, map.index.slotOf.get(o.id));
    map.obstacles.push(o);
  }
  map.rev = (map.rev ?? 0) + 1;
  return up;
}

/** Deterministic 0..1 value per obstacle id (fuse jitter, topple direction without a known cause). */
const idFrac = (id) => (id * 0.6180339887) % 1;

/** Remove a destroyed obstacle from collision and the obstacle list, leave rubble, attach blast/topple, bump map.rev. */
function destroy(map, o, opts) {
  const ix = map.index, slot = ix.slotOf.get(o.id), t = obstacleTuning(o), R = OBSTACLE_RULES;
  unindex(ix, slot);
  const at = map.obstacles.indexOf(o);
  if (at >= 0) map.obstacles.splice(at, 1);
  o.hp = 0;
  o.dead = true;
  o.by = opts.by;
  const rubble = { kind: o.kind, style: o.style, x: o.x, y: o.y, rot: o.rot, height: o.height * t.rubble };
  if (o.shape === 'circle') rubble.r = o.r * R.rubbleSpread;
  else { rubble.hw = o.hw * R.rubbleSpread; rubble.hh = o.hh * R.rubbleSpread; }
  (map.rubble ??= []).push(rubble);
  if (t.explode) o.blast = { ...t.explode, delay: t.explode.delay * (1 + R.delayJitter * idFrac(o.id)) };
  if (t.topple) {
    const dir = opts.x !== undefined && (opts.x !== o.x || opts.y !== o.y) ? Math.atan2(o.y - opts.y, o.x - opts.x) : opts.dir ?? idFrac(o.id) * TAU;
    o.topple = { dir, len: o.height * R.toppleLen };
  }
  map.rev = (map.rev ?? 0) + 1;
}

/**
 * Damage one obstacle. `opts.source` 'bullet' (default, x OBSTACLE_TUNING bullet), 'blast' (x blast) or 'raw' (x 1);
 * `opts.x, opts.y` (where the hit came from) or `opts.dir` aim a topple; `opts.by` is recorded on the obstacle.
 * Returns true if it was destroyed (it then carries blast/topple, see destroy).
 */
export function damageObstacle(map, o, amount, opts = {}) {
  if (o.dead || !(o.hp < Infinity)) return false;
  const t = obstacleTuning(o), source = opts.source ?? 'bullet';
  o.hp -= amount * (source === 'raw' ? 1 : source === 'blast' ? t.blast : t.bullet);
  if (o.hp > 0) return false;
  destroy(map, o, opts);
  return true;
}

/**
 * Explosion damage on every obstacle within r of (x, y): full at the footprint edge nearest the centre, falling linearly to
 * OBSTACLE_RULES.blastEdge at distance r, times the kind's blast factor. opts: {by, source ('blast')}. Returns destroyed[].
 */
export function damageObstacles(map, x, y, r, amount, opts = {}) {
  const list = nearList(map, x, y, r), destroyed = [], o2 = { source: 'blast', ...opts, x, y };
  for (let j = 0; j < list.length; j += 2) {
    const o = list[j], f = lerp(1, OBSTACLE_RULES.blastEdge, r > 0 ? list[j + 1] / r : 0);
    if (damageObstacle(map, o, amount * f, o2)) destroyed.push(o);
  }
  return destroyed;
}

/**
 * A walker of crush tier `tier` (OBSTACLE_RULES.crushTier) flattens crushable obstacles its circle overlaps. `spareFuel` leaves
 * what would blow up. Returns destroyed[].
 */
export function crushObstacles(map, x, y, r, tier, by, { spareFuel = false } = {}) {
  const list = nearList(map, x, y, r), destroyed = [], opts = { by, x, y };
  for (let j = 0; j < list.length; j += 2) {
    const o = list[j], { crush: c, explode } = obstacleTuning(o);
    if (c > 0 && c <= tier && list[j + 1] < r && o.hp < Infinity && !(spareFuel && explode)) {
      destroy(map, o, opts);
      destroyed.push(o);
    }
  }
  return destroyed;
}
