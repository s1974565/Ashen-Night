// Destroying obstacles: hit points from OBSTACLE_TUNING, bullets, blasts and crushing feet, rubble and falling towers.
import { OBSTACLE_RULES, OBSTACLE_TUNING } from '../../config/index.js';
import { fading } from '../../core/falloff.js';
import { TAU } from '../../core/math.js';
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

/** Set hp, maxHp, explosive, gnawed and seals from OBSTACLE_TUNING, the one place that says how much a kind takes. */
export function applyTuning(o) {
  const t = obstacleTuning(o);
  o.hp = o.maxHp = t.hp * (1 + (t.perFloor ?? 0) * Math.max(0, (o.floors ?? 1) - 1));
  o.explosive = !!t.explode;
  o.gnawed = !!t.gnawed || !!o.piled;
  o.seals = !!t.seals;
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

/** Is there a blast after it is destroyed? Not after a car that nobody came back to and that has run dry. */
export const goesOff = (o) => !!obstacleTuning(o).explode && o.fuel !== 'dry';

/** Remove a destroyed obstacle from collision and the obstacle list, leave rubble (`swept`: only as an entry, nothing of it lies there), attach blast/topple, bump map.rev. */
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
  else { rubble.hw = o.hw * R.rubbleSpread; rubble.hh = o.hh * (t.spill ?? R.rubbleSpread); }
  if (o.swept) rubble.swept = true;
  (map.rubble ??= []).push(rubble);
  if (goesOff(o)) o.blast = { ...t.explode, ...(o.fuel === 'dregs' && OBSTACLE_RULES.dregs), delay: t.explode.delay * (1 + R.delayJitter * idFrac(o.id)) };
  if (t.topple) {
    const dir = opts.x !== undefined && (opts.x !== o.x || opts.y !== o.y) ? Math.atan2(o.y - opts.y, o.x - opts.x) : opts.dir ?? idFrac(o.id) * TAU;
    o.topple = { dir, len: o.height * R.toppleLen };
  }
  map.rev = (map.rev ?? 0) + 1;
}

/** Harm done to a third of a wall shows there, and half as much beside it. */
function scar(o, share, { x = o.x, y = o.y }) {
  const n = o.scars.length, u = ((x - o.x) * Math.cos(o.rot) + (y - o.y) * Math.sin(o.rot)) / (2 * o.hw) + 0.5, at = Math.max(0, Math.min(n - 1, Math.floor(u * n)));
  for (let i = 0; i < n; i++) o.scars[i] += share * (i === at ? 1.6 : Math.abs(i - at) === 1 ? 0.8 : 0.4);
}

/**
 * Damage one obstacle. `opts.source` 'bullet' (default, x OBSTACLE_TUNING bullet), 'blast' (x blast) or 'raw' (x 1);
 * `opts.own`: a blast of the player's own strike, x `own` on the walls of their side;
 * `o.scars`: for those that show where harm was done, that harm by thirds along their width, as shares of the hull;
 * `opts.x, opts.y` (where the hit came from) or `opts.dir` aim a topple; `opts.by` is recorded on the obstacle.
 * Returns true if it was destroyed (it then carries blast/topple, see destroy).
 */
export function damageObstacle(map, o, amount, opts = {}) {
  if (o.dead || !(o.hp < Infinity)) return false;
  const t = obstacleTuning(o), source = opts.source ?? 'bullet', own = opts.own && t.own !== undefined;
  const dealt = amount * (source === 'raw' ? 1 : source === 'blast' ? (own ? t.own : t.blast) : t.bullet);
  o.hp -= dealt;
  if (o.scars) scar(o, dealt / o.maxHp, opts);
  if (o.hp > 0) return false;
  destroy(map, o, opts);
  return true;
}

/**
 * Explosion damage on every obstacle within r of (x, y): by the distance of the footprint edge nearest the centre (core/falloff.js),
 * times the kind's blast factor. opts: {by, own, source ('blast'), fall (OBSTACLE_RULES.fall), blast (what those take that it does not go off on, thinned out; `amount` when left out), spareFuel (it leaves what would go off)}. Returns destroyed[].
 */
export function damageObstacles(map, x, y, r, amount, opts = {}) {
  const list = nearList(map, x, y, r), destroyed = [], fade = fading(opts.fall ?? OBSTACLE_RULES.fall), o2 = { source: 'blast', ...opts, x, y };
  for (let j = 0; j < list.length; j += 2) {
    const o = list[j], f = fade(list[j + 1], r);
    if (opts.spareFuel && goesOff(o)) continue;
    if (damageObstacle(map, o, list[j + 1] > 0 ? (opts.blast ?? amount) * f : amount, o2)) destroyed.push(o);
  }
  return destroyed;
}

/** Does a walker of crush tier `tier` flatten it? */
export function smashes(o, tier) {
  const { crush: c } = obstacleTuning(o);
  return c > 0 && c <= tier && o.hp < Infinity;
}

/**
 * A walker of crush tier `tier` (OBSTACLE_RULES.crushTier) flattens crushable obstacles its circle overlaps. `spareFuel` leaves
 * what would blow up, `only` is the one kind it takes. Returns destroyed[].
 */
export function crushObstacles(map, x, y, r, tier, by, { spareFuel = false, only = null } = {}) {
  const list = nearList(map, x, y, r), destroyed = [], opts = { by, x, y };
  for (let j = 0; j < list.length; j += 2) {
    const o = list[j];
    if (only && o.kind !== only) continue;
    if (list[j + 1] < r && smashes(o, tier) && !(spareFuel && obstacleTuning(o).explode)) {
      destroy(map, o, opts);
      destroyed.push(o);
    }
  }
  return destroyed;
}
