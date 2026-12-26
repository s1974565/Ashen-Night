// What the player finds by walking around: hidden supply caches and named places.
import { CACHE_REWARDS, STRIKE_RULES, ZONE_RULES } from '../config/index.js';
import { dist2 } from '../core/math.js';
import { quicken } from './calls.js';
import { earn } from './salvage.js';

/** What each cache kind gives; returns the amount for the cache event (salvage, armour, or seconds of cooldown). */
const GRANT = {
  salvage(world, r) {
    earn(world, 'caches', r.salvage);
    return r.salvage;
  },
  ammo(world, r) {
    const p = world.player;
    if (p.mode === 'mech' && !world.abilities.has('rockets')) return (p.overcharge = STRIKE_RULES.station.afterglow);
    if (p.mode === 'mech') {
      p.rocketCd = 0;
      return world.rocketCount;
    }
    p.recall = Math.min(1, p.recall + r.recall);
    return r.recall;
  },
  medkit(world, r) {
    const p = world.player;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * r.heal);
    return Math.round(p.hp - before);
  },
  intel: (world, r) => quicken(world, r.cooldownCut),
};

/** The player (mech or pilot) touching a hidden cache takes it, once. */
export function updateCaches(world) {
  const p = world.player;
  const caches = world.map.caches;
  if (!caches || p.mode === 'dropping') return;
  const reach = p.radius + CACHE_REWARDS.reach;
  for (const c of caches) {
    if (c.taken || dist2(p.x, p.y, c.x, c.y) > reach * reach) continue;
    c.taken = true;
    world.stats.caches++;
    const amount = GRANT[c.kind](world, CACHE_REWARDS[c.kind]);
    world.events.emit('cache', { id: c.id, kind: c.kind, x: c.x, y: c.y, amount });
  }
}

/** Announce the smallest named zone the player walks into (each zone at most once per ZONE_RULES.repeat). */
export function updateZones(world, dt) {
  const z = world.zone;
  const zones = world.map.zones;
  z.t -= dt;
  if (!zones || z.t > 0) return;
  z.t = ZONE_RULES.check;
  const p = world.player;
  let best = null;
  for (const zone of zones) {
    if (dist2(p.x, p.y, zone.x, zone.y) < zone.r * zone.r && (!best || zone.r < best.r)) best = zone;
  }
  if (best === z.current) return;
  z.current = best;
  if (!best) return;
  const last = z.seen.get(best);
  if (last !== undefined && world.time - last < ZONE_RULES.repeat) return;
  z.seen.set(best, world.time);
  world.events.emit('zoneEnter', { name: best.name, kind: best.kind, x: best.x, y: best.y, r: best.r });
}
