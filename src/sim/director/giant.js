// The rare giant: when it comes (the campaign's seed picks at most one night, free play rolls for it) and how it is announced.
import { GIANT } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { createRng } from '../../core/rng.js';
import { borderPoint } from '../spawn.js';
import { bringBoss } from './ambush.js';

const SEED_SALT = 0x6a17;

/** Is this the campaign's giant night? */
function pickedNight(night, seed) {
  if (seed === undefined || !GIANT.nights[night]) return false;
  let r = createRng(seed ^ SEED_SALT).next();
  for (const id in GIANT.nights) {
    r -= GIANT.nights[id];
    if (r < 0) return id === String(night);
  }
  return false;
}

/**
 * world.giant: {state 'waiting'|'warned'|'here'|'gone', t: when its state ends, x, y: where it walks in} or null. forced: true / false
 * decides for the seed.
 */
export function setupGiant(world, seed, forced) {
  const free = !!world.endless;
  if (!free && !(forced ?? pickedNight(world.missionId, seed))) return;
  if (free && forced === false) return;
  world.giant = { state: 'waiting', t: free && !forced ? GIANT.free.first : world.rng.range(...GIANT.at), chance: GIANT.free.chance, x: 0, y: 0 };
}

/** A boss is on the field, or the giant is about to walk in: no room for another. */
export const bossAround = (world) => (!!world.boss && !world.boss.dead) || world.giant?.state === 'warned';

/** Free play: does it come now? Each no makes the next one likelier. */
function rollFree(world, g) {
  if (world.rng.chance(g.chance)) return true;
  g.chance += GIANT.free.step;
  g.t = world.time + GIANT.free.every;
  return false;
}

function warn(world, g) {
  const p = world.player;
  let spot = borderPoint(world);
  for (let i = 0; i < 20 && dist2(...spot, p.x, p.y) < GIANT.minDist ** 2; i++) spot = borderPoint(world);
  [g.x, g.y] = spot;
  g.state = 'warned';
  g.t = world.time + GIANT.warn;
  world.events.emit('titanWarn', { x: g.x, y: g.y, a: Math.atan2(g.y - p.y, g.x - p.x), t: GIANT.warn });
}

export function updateGiant(world) {
  const g = world.giant;
  if (!g || world.time < g.t) return;
  if (g.state === 'waiting') {
    if (bossAround(world) || world.horde) g.t = world.time + GIANT.free.every; // one big thing at a time
    else if (!world.endless || rollFree(world, g)) warn(world, g);
  } else if (g.state === 'warned') {
    g.enemy = bringBoss(world, GIANT.enemy, [g.x, g.y]);
    g.state = 'here';
  } else if (g.state === 'here' && g.enemy.dead) {
    g.state = world.endless ? 'waiting' : 'gone';
    g.chance = GIANT.free.chance;
    g.t = world.time + GIANT.free.rest;
  }
}
