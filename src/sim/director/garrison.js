// What the swarm digs in around something it holds (world.garrisons): a nest, the core of a base, a gate. Furnaces, mortars and thorn towers
// spread evenly, mines strewn around them. It lives off what it guards and dies with it.
import { BASES, ENEMIES, GARRISON, GARRISON_FALL } from '../../config/index.js';
import { TAU, dist2 } from '../../core/math.js';
import { killEnemy } from '../combat.js';
import { spawnEnemy } from '../enemies.js';
import { findSpot } from '../spawn.js';
import { openGround } from '../terrain.js';

const TRIES = 6; // spots looked at for a mine with room around it
const LOOSE = [0, 40]; // how far a mine lies from the spot looked at

/**
 * Dig `force` (GARRISON) in around `core` {x, y, dead}; what has an `arc` faces the angle `face`. post: the base they all wait for.
 * Returns the machines.
 */
export function digIn(world, core, force, { face = 0, post = null } = {}) {
  const members = [], turn = world.rng.next() * TAU;
  Object.entries(force).forEach(([type, wish], k) => {
    const def = { ...GARRISON[type], ...wish }, { n, arc, away } = def, middle = face + (away ? Math.PI : 0);
    for (let i = 0; i < n; i++) {
      const a = arc ? middle + ((i + 0.5) / n - 0.5) * arc : turn + ((i + k / 2) / n) * TAU;
      const spot = def.gap ? apart(world, core, members, def, middle, ENEMIES[type].radius) : clearOf(world, onRing(world, core, def.ring, a), ENEMIES[type].radius, def.room);
      if (spot) members.push(spawnEnemy(world, type, ...spot, { post }));
    }
  });
  world.garrisons.push({ core, members });
  return members;
}

/** What has a `room` {step, reach} stands on open ground: there, or at the nearest place that has any. */
const clearOf = (world, at, radius, room) => (room ? openGround(world.map, ...at, radius, room) : at);

function onRing(world, { x, y }, ring, a) {
  const r = world.rng.range(...ring);
  return [x + Math.cos(a) * r, y + Math.sin(a) * r];
}

/** A clear spot somewhere on the ring, or on its arc around angle `middle`, with `gap` to everything dug in so far, or null. */
function apart(world, core, members, { ring, gap, arc = TAU }, middle, radius) {
  for (let i = 0; i < TRIES; i++) {
    const [x, y] = onRing(world, core, ring, middle + (world.rng.next() - 0.5) * arc);
    const spot = findSpot(world, x, y, LOOSE, radius, 20, 2);
    if (spot && members.every((m) => dist2(m.x, m.y, ...spot) > gap * gap)) return spot;
  }
  return null;
}

/** Who sleeps around a base; no longer asleep if it is awake. */
export function postGuards(world, base) {
  const { x, y, def: { r, guard } } = base, ring = BASES.guardRing.map((share) => share * r), post = base.state === 'quiet' ? base : null;
  for (const type in guard) {
    for (let i = Math.round(guard[type] * world.diff.count * world.swarm); i > 0; i--) {
      const [gx, gy] = findSpot(world, x, y, ring, ENEMIES[type].radius) ?? [x, y + ring[0]];
      spawnEnemy(world, type, gx, gy, { post });
    }
  }
}

/** Garrisons whose nest, base or gate has fallen go with it, a few machines a step (GARRISON_FALL): one after another, and never all in one frame. */
export function bookGarrisons(world) {
  world.garrisons = world.garrisons.filter(({ core, members }) => {
    if (!core.dead) return true;
    for (const e of members.splice(-GARRISON_FALL)) killEnemy(world, e, 'env');
    return members.length > 0;
  });
}
