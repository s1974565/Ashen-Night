import type { World } from './types.ts';
// What the player finds by walking around: hidden supply caches and named places.
import { CACHE_CRATE, CACHE_REWARDS, PLAYER, ZONE_RULES } from '../config/index.ts';
import { dist2 } from '../core/math.ts';
import { earn } from './salvage.ts';
import { heightAt } from './terrain.ts';

const CRATE_HEIGHT = (CACHE_CRATE.bodyHeight + CACHE_CRATE.lidHeight) * CACHE_CRATE.scale;

/** The cache event reports parts or seconds of the refreshed effect. */
type Reward = keyof typeof CACHE_REWARDS;
const GRANT: { [Kind in Reward]: (world: World, reward: typeof CACHE_REWARDS[Kind]) => number } = {
  salvage(world, reward) {
    earn(world, 'caches', reward.salvage);
    return reward.salvage;
  },
  ammo(world, reward) {
    world.player.rocketBoost = reward.seconds;
    return reward.seconds;
  },
  medkit(world, reward) {
    const player = world.player;
    player.hp = player.maxHp;
    player.iframes = Math.max(player.iframes, reward.seconds);
    player.medkitTime = reward.seconds;
    return reward.seconds;
  },
};

const grant = <Kind extends Reward>(world: World, kind: Kind) => GRANT[kind](world, CACHE_REWARDS[kind]);

/** The player (mech or pilot) touching a hidden cache takes it, once. */
export function updateCaches(world: World) {
  const player = world.player;
  const caches = world.map.caches;
  if (!caches || player.mode === 'dropping') return;
  const reach = player.radius + CACHE_CRATE.reach;
  for (const cache of caches) {
    if (cache.taken || dist2(player.x, player.y, cache.x, cache.y) > reach * reach) continue;
    const feet = heightAt(world.map, player.x, player.y) + player.z;
    const base = heightAt(world.map, cache.x, cache.y);
    if (feet > base + CRATE_HEIGHT || feet + PLAYER.eye[player.mode] < base) continue;
    cache.taken = true;
    world.stats.caches++;
    const kind = cache.kind, amount = grant(world, kind);
    world.events.emit('cache', { id: cache.id, kind, x: cache.x, y: cache.y, amount });
  }
}

/** Announce the smallest zone the player walks into (each zone at most once per ZONE_RULES.repeat). */
export function updateZones(world: World, dt: number) {
  const zone = world.zone;
  const zones = world.map.zones;
  zone.t -= dt;
  if (!zones || zone.t > 0) return;
  zone.t = ZONE_RULES.check;
  const player = world.player;
  let best = null;
  for (const zone of zones) {
    if (dist2(player.x, player.y, zone.x, zone.y) < zone.r * zone.r && (!best || zone.r < best.r)) best = zone;
  }
  if (best === zone.current) return;
  zone.current = best;
  if (!best) return;
  const last = zone.seen.get(best);
  if (last !== undefined && world.time - last < ZONE_RULES.repeat) return;
  zone.seen.set(best, world.time);
  world.events.emit('zoneEnter', { kind: best.kind, place: best.place, x: best.x, y: best.y, r: best.r });
}
