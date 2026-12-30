import type { Player, World } from './types.ts';
import type { Cache } from './terrain.ts';
// What the player finds by walking around: hidden supply caches and named places.
import { CACHE_REWARDS, ZONE_RULES } from '../config/index.ts';
import { dist2 } from '../core/math.ts';
import { quicken } from './calls.ts';
import { earn } from './salvage.ts';

/** What each cache kind gives; returns the amount for the cache event (salvage, armour, or seconds of cooldown). */
type Reward = Exclude<keyof typeof CACHE_REWARDS, 'reach'>;
const GRANT: { [Kind in Reward]: (world: World, reward: typeof CACHE_REWARDS[Kind]) => number } = {
  salvage(world: World, reward: typeof CACHE_REWARDS.salvage) {
    earn(world, 'caches', reward.salvage);
    return reward.salvage;
  },
  ammo(world: World) {
    world.player.rocketCd = 0;
    return world.rocketCount;
  },
  medkit(world: World, reward: typeof CACHE_REWARDS.medkit) {
    const player = world.player;
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * reward.heal);
    return Math.round(player.hp - before);
  },
  intel: (world: World, reward: typeof CACHE_REWARDS.intel) => quicken(world, reward.cooldownCut),
};

/** Rockets are of no use on foot: a pilot finds bandages among them. */
const grant = <Kind extends Reward>(world: World, kind: Kind) => GRANT[kind](world, CACHE_REWARDS[kind]);
const kindFor = (player: Player, { kind }: Cache) => (kind === 'ammo' && player.mode === 'pilot' ? 'medkit' : kind);

/** The player (mech or pilot) touching a hidden cache takes it, once. */
export function updateCaches(world: World) {
  const player = world.player;
  const caches = world.map.caches;
  if (!caches || player.mode === 'dropping') return;
  const reach = player.radius + CACHE_REWARDS.reach;
  for (const cache of caches) {
    if (cache.taken || dist2(player.x, player.y, cache.x, cache.y) > reach * reach) continue;
    cache.taken = true;
    world.stats.caches++;
    const kind = kindFor(player, cache) as Reward, amount = grant(world, kind);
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
