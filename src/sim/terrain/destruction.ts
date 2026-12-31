import type { Blast, GameMap, GeneratedMap, Obstacle, Placed, Prop } from './types.ts';
// Destroying obstacles: hit points from OBSTACLE_TUNING, bullets, blasts and crushing feet, rubble and falling towers.
import { OBSTACLE_RULES, OBSTACLE_TUNING } from '../../config/index.ts';
import { fading, verticalGap } from '../../core/battle/falloff.ts';
import { heightAt } from './ground.ts';
import { TAU } from '../../core/math.ts';
import { obstaclesNear, reindex, unindex } from './obstacles.ts';

interface Damage { source?: string; by?: string; x?: number; y?: number; dir?: number; own?: boolean; spareFuel?: boolean; blast?: number; airburstZ?: number; fall?: { full: number; edge: number } }
interface Tuning {
  hp: number; bullet: number; blast: number; crush: number; rubble: number; perFloor?: number; own?: number;
  explode?: Blast | null; spill?: number; topple?: boolean; gnawed?: boolean; seals?: boolean; styles?: Record<string, Partial<Tuning>>;
}
const tuning: Record<string, Tuning> = OBSTACLE_TUNING;
const tuningCache = new Map<string, Tuning>();
const FALLBACK_TUNING: Tuning = { hp: Infinity, bullet: 0, blast: 0, crush: 0, rubble: 1 };

/** OBSTACLE_TUNING row for an obstacle with its style overrides merged (cached per kind and style). */
function obstacleTuning(placed: Placed) {
  const key = placed.style ? `${placed.kind}:${placed.style}` : placed.kind;
  let rules = tuningCache.get(key);
  if (!rules) {
    const base = tuning[placed.kind] ?? FALLBACK_TUNING;
    rules = { ...base, ...(placed.style && base.styles?.[placed.style]) };
    tuningCache.set(key, rules);
  }
  return rules;
}

/** Set hp, maxHp, explosive, gnawed and seals from OBSTACLE_TUNING, the one place that says how much a kind takes. */
export function applyTuning(map: GeneratedMap): asserts map is Omit<GameMap, 'index'> {
  for (const obstacle of map.obstacles) {
    const rules = obstacleTuning(obstacle);
    const hp = rules.hp * (1 + (rules.perFloor ?? 0) * Math.max(0, (obstacle.floors ?? 1) - 1));
    Object.assign(obstacle, {
      maxHp: hp, hp, explosive: !!rules.explode, gnawed: !!rules.gnawed || !!obstacle.piled, seals: !!rules.seals,
    });
    obstacle.rot ??= 0;
  }
}

function slotOf(map: GameMap, obstacle: Obstacle) {
  const slot = map.index.slotOf.get(obstacle.id);
  if (slot === undefined) throw new Error(`Obstacle ${obstacle.id} is missing from the map index`);
  return slot;
}

/**
 * What a camp is to be given later (`camp` on the obstacle, from worldgen) is taken off the ground until then: map.stowed has it, and
 * raiseCamp sets up what belongs to camp `id` and returns it.
 */
export function stowCamps(map: GameMap) {
  map.stowed = map.obstacles.filter((obstacle) => obstacle.camp !== undefined);
  map.obstacles = map.obstacles.filter((obstacle) => obstacle.camp === undefined);
  for (const obstacle of map.stowed) unindex(map.index, slotOf(map, obstacle));
  map.rev = (map.rev ?? 0) + 1;
}

export function raiseCamp(map: GameMap, id: number | string) {
  const { stowed } = map;
  if (!stowed) throw new Error('Camp obstacles were not stowed');
  const up = stowed.filter((obstacle) => obstacle.camp === id);
  map.stowed = stowed.filter((obstacle) => obstacle.camp !== id);
  for (const obstacle of up) {
    reindex(map.index, slotOf(map, obstacle));
    map.obstacles.push(obstacle);
  }
  map.rev = (map.rev ?? 0) + 1;
  return up;
}

/** Deterministic 0..1 value per obstacle id (fuse jitter, topple direction without a known cause). */
const idFrac = (id: number) => (id * 0.6180339887) % 1;

/** Is there a blast after it is destroyed? Not after a car that nobody came back to and that has run dry. */
export const goesOff = (obstacle: Obstacle) => !!obstacleTuning(obstacle).explode && obstacle.fuel !== 'dry';

/** Remove a destroyed obstacle from collision and the obstacle list, leave rubble (`swept`: only as an entry, nothing of it lies there), attach blast/topple, bump map.rev. */
function destroy(map: GameMap, obstacle: Obstacle, opts: Damage) {
  const obstacleIndex = map.index, slot = slotOf(map, obstacle), rules = obstacleTuning(obstacle);
  unindex(obstacleIndex, slot);
  const at = map.obstacles.indexOf(obstacle);
  if (at >= 0) map.obstacles.splice(at, 1);
  obstacle.hp = 0;
  obstacle.dead = true;
  obstacle.by = opts.by;
  const rubble: Prop = { kind: obstacle.kind, style: obstacle.style, x: obstacle.x, y: obstacle.y, rot: obstacle.rot, height: obstacle.height * rules.rubble };
  if (obstacle.shape === 'circle') rubble.r = obstacle.r * OBSTACLE_RULES.rubbleSpread;
  else { rubble.hw = obstacle.hw * OBSTACLE_RULES.rubbleSpread; rubble.hh = obstacle.hh * (rules.spill ?? OBSTACLE_RULES.rubbleSpread); }
  if (obstacle.swept) rubble.swept = true;
  (map.rubble ??= []).push(rubble);
  if (rules.explode && obstacle.fuel !== 'dry') obstacle.blast = {
    ...rules.explode, ...(obstacle.fuel === 'dregs' && OBSTACLE_RULES.dregs),
    delay: rules.explode.delay * (1 + OBSTACLE_RULES.delayJitter * idFrac(obstacle.id))
  };
  if (rules.topple) {
    const { x, y } = opts;
    const dir = x !== undefined && y !== undefined && (x !== obstacle.x || y !== obstacle.y)
      ? Math.atan2(obstacle.y - y, obstacle.x - x)
      : opts.dir ?? idFrac(obstacle.id) * TAU;
    obstacle.topple = { dir, len: obstacle.height * OBSTACLE_RULES.toppleLen };
  }
  map.rev = (map.rev ?? 0) + 1;
}

/** Harm done to a third of a wall shows there, and half as much beside it. */
function scar(obstacle: Obstacle, share: number, { x: positionX = obstacle.x, y: positionY = obstacle.y }: Damage) {
  const { scars } = obstacle;
  if (!scars || obstacle.shape !== 'box') return;
  const count = scars.length;
  const along = (positionX - obstacle.x) * Math.cos(obstacle.rot) + (positionY - obstacle.y) * Math.sin(obstacle.rot);
  const offsetX = along / (2 * obstacle.hw) + 0.5;
  const at = Math.max(0, Math.min(count - 1, Math.floor(offsetX * count)));
  for (let index = 0; index < count; index++) scars[index] += share * (index === at ? 1.6 : Math.abs(index - at) === 1 ? 0.8 : 0.4);
}

/**
 * Damage one obstacle. `opts.source` 'bullet' (default, x OBSTACLE_TUNING bullet), 'blast' (x blast) or 'raw' (x 1);
 * `opts.own`: a blast of the player's own strike, x `own` on the walls of their side;
 * `o.scars`: for those that show where harm was done, that harm by thirds along their width, as shares of the hull;
 * `opts.x, opts.y` (where the hit came from) or `opts.dir` aim a topple; `opts.by` is recorded on the obstacle.
 * Returns true if it was destroyed (it then carries blast/topple, see destroy).
 */
export function damageObstacle(map: GameMap, obstacle: Obstacle, amount: number, opts: Damage = {}) {
  if (obstacle.dead || !(obstacle.hp < Infinity)) return false;
  const rules = obstacleTuning(obstacle), source = opts.source ?? 'bullet';
  const blast = opts.own && rules.own !== undefined ? rules.own : rules.blast;
  const dealt = amount * (source === 'raw' ? 1 : source === 'blast' ? blast : rules.bullet);
  obstacle.hp -= dealt;
  if (obstacle.scars) scar(obstacle, dealt / obstacle.maxHp, opts);
  if (obstacle.hp > 0) return false;
  destroy(map, obstacle, opts);
  return true;
}

/**
 * Explosion damage on every obstacle within r of (x, y): by the distance of the footprint edge nearest the centre (core/battle/falloff.ts),
 * times the kind's blast factor. opts: {by, own, source ('blast'), fall (OBSTACLE_RULES.fall), blast (what those take that it does not go off on, thinned out; `amount` when left out), spareFuel (it leaves what would go off)}. Returns destroyed[].
 */
export function damageObstacles(map: GameMap, positionX: number, positionY: number, radius: number, amount: number, opts: Damage = {}) {
  const destroyed: Obstacle[] = [];
  const fade = fading(opts.fall ?? OBSTACLE_RULES.fall);
  const hit = { source: 'blast', ...opts, x: positionX, y: positionY };
  obstaclesNear(map, positionX, positionY, radius, (obstacle, distance) => {
    if (opts.spareFuel && goesOff(obstacle)) return;
    if (opts.airburstZ !== undefined) {
      const base = heightAt(map, obstacle.x, obstacle.y);
      distance = Math.hypot(Math.max(0, distance), verticalGap(opts.airburstZ, base, obstacle.height));
      if (distance > radius) return;
    }
    const damage = distance > 0 ? (opts.blast ?? amount) * fade(distance, radius) : amount;
    if (damageObstacle(map, obstacle, damage, hit)) destroyed.push(obstacle);
  });
  return destroyed;
}

/** Does a walker of crush tier `tier` flatten it? */
export function smashes(obstacle: Obstacle, tier: number) {
  const { crush: column } = obstacleTuning(obstacle);
  return column > 0 && column <= tier && obstacle.hp < Infinity;
}

/**
 * A walker of crush tier `tier` (OBSTACLE_RULES.crushTier) flattens crushable obstacles its circle overlaps. `spareFuel` leaves
 * what would blow up, `only` is the one kind it takes. Returns destroyed[].
 */
export function crushObstacles(
  map: GameMap, positionX: number, positionY: number, radius: number, tier: number, by: string,
  { spareFuel = false, only = null }: { spareFuel?: boolean, only?: string | null } = {}
) {
  const destroyed: Obstacle[] = [];
  const opts = { by, x: positionX, y: positionY };
  obstaclesNear(map, positionX, positionY, radius, (obstacle, distance) => {
    if (only && obstacle.kind !== only) return;
    if (distance < radius && smashes(obstacle, tier) && !(spareFuel && obstacleTuning(obstacle).explode)) {
      destroy(map, obstacle, opts);
      destroyed.push(obstacle);
    }
  });
  return destroyed;
}
