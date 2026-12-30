import type { Pair, OwnFire, World, HitOptions } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The player's own strikes and shoulder rockets against their own side (OWN_FIRE): whatever they fall on is hurt in full, nobody is spared. What each called strike struck is told once it is over.
// world.ownFire: {me (what the player has taken), allies, turrets, sites (Sets of those hit since it was told last), fallen (how many of them are gone), x, y (the last hit), from, t (world.time of the first and the last),
// site (the last building or carrier that fell did so to it), lostMech (when the last mech did)}.
// Event: ownFire {x, y, me (whether the player was hit), allies, turrets (how many of each), sites (those that were hit), fallen (how many of all these are gone)}.
import { EXPLOSION, OWN_FIRE } from '../../config/index.ts';
import { nearestOn } from '../../core/world/gate.ts';
import { norm } from '../../core/math.ts';
import { underWay } from '../sites.ts';
import { heightAt } from '../terrain.ts';
import { onTheLine } from './trains.ts';
import { damageAlly, damageSentry, damageStructure, hurtPlayer } from './damage.ts';

export const createOwnFire = (): OwnFire => ({
  me: 0, allies: new Set(), turrets: new Set(), sites: new Set(), fallen: 0, x: 0, y: 0, from: 0, t: -Infinity,
  site: false, lostMech: -Infinity
});

/** Buildings and gates that stand, carriers under way (the turrets on their roofs fall with them) and trains that are there. */
export const sitesOf = (world: World) => [...world.structures.filter((structure) => structure.hp > 0), ...world.trucks.filter(underWay), ...world.trains.filter(onTheLine)];

const quiet = (fire: OwnFire) => !fire.me && !fire.allies.size && !fire.turrets.size && !fire.sites.size;

function note<Target extends Point>(world: World, one: Target, hit?: Set<Target>) {
  const fire = world.ownFire;
  if (quiet(fire)) fire.from = world.time;
  hit?.add(one);
  fire.t = world.time;
  fire.x = one.x;
  fire.y = one.y;
}

/** Height of the feet of one of ours: a turret on a wall, a mech in the air. */
const feetOf = ({ map }: World, one: Point & { up?: number; z?: number }) => heightAt(map, one.x, one.y) + (one.up ?? one.z ?? 0);

/**
 * How far it is from the nearest of `places` [x, y, height of the burst] to the edge of one of ours, 0 inside it. Whoever stands high above it or far below, on a wall and at the foot of it, is as much farther off (`level`: so much is no
 * matter); feet: null for what reaches from the ground to well above.
 */
function apart(places: number[][], one: Point, own: number, feet: number | null = null) {
  let least = Infinity;
  for (const [worldX, worldY, height] of places) {
    const at = nearestOn(one, worldX, worldY), rise = feet === null ? 0 : Math.max(0, Math.abs(feet - height) - OWN_FIRE.level);
    least = Math.min(least, Math.hypot(at.x - worldX, at.y - worldY, rise));
  }
  return Math.max(0, least - own);
}

/** Everything of ours but the player within `radius` of one of `places` takes share(how far it is off, whether it was hit itself), allies from `reach` farther out too and thrown back by `knock`. */
function hurtSide(world: World, places: number[][], radius: number, share: (distance: number, direct: boolean) => number, reach = 0, knock = 0) {
  const [[worldX, worldY]] = places;
  for (const ally of world.allies) {
    const distance = ally.dead ? Infinity : apart(places, ally, 0, feetOf(world, ally));
    if (distance >= radius + reach) continue;
    const [nx, ny] = norm(ally.x - worldX, ally.y - worldY);
    damageAlly(world, ally, share(distance, distance <= ally.radius), { own: true, kx: nx * knock, ky: ny * knock });
    note(world, ally, world.ownFire.allies);
  }
  for (const sentry of world.sentries) {
    const distance = sentry.dead || sentry.mount ? Infinity : apart(places, sentry, sentry.radius, feetOf(world, sentry));
    if (distance >= radius) continue;
    damageSentry(world, sentry, share(distance, distance === 0), true, { x: worldX, y: worldY });
    note(world, sentry, world.ownFire.turrets);
  }
  for (const site of sitesOf(world)) {
    const distance = apart(places, site, site.radius), before = site.hp;
    if (distance >= radius) continue;
    damageStructure(world, site, share(distance, distance === 0), true, true);
    if (site.hp < before) note(world, site, world.ownFire.sites);
  }
}

function hurtMe(world: World, damage: number, push?: HitOptions) {
  const dealt = hurtPlayer(world, damage, { ...push, own: true });
  if (!dealt) return;
  note(world, world.player);
  world.ownFire.me += dealt;
}

/** One blast of the player's own around (x, y), `lift` over the ground there, as hard as it meets the swarm (harm(how far off, whether it went off on that body itself): explode). noSelf: it spares the player (their rockets). */
export function blastOurs(world: World, worldX: number, worldY: number, radius: number, harm: (distance: number, direct: boolean) => number, { lift = 0, noSelf = false }) {
  const player = world.player, body = player.radius * EXPLOSION.body, places = [[worldX, worldY, heightAt(world.map, worldX, worldY) + lift]], distance = apart(places, player, 0, feetOf(world, player));
  if (!noSelf && distance < radius + body) {
    const [nx, ny] = norm(player.x - worldX, player.y - worldY);
    hurtMe(world, harm(distance - body, distance <= player.radius), { kx: nx * EXPLOSION.player.knock, ky: ny * EXPLOSION.player.knock });
  }
  hurtSide(world, places, radius, harm, EXPLOSION.ally.reach, EXPLOSION.ally.knock);
}

/** So much from a fire that burns, or a beam that stands, `radius` wide on each of `spots` [x, y]: where two meet it is no hotter. */
export function burnOurs(world: World, spots: Pair[], radius: number, damage: number) {
  if (!spots.length) return;
  const player = world.player, places = spots.map(([worldX, worldY]) => [worldX, worldY, heightAt(world.map, worldX, worldY)]);
  if (apart(places, player, player.radius, feetOf(world, player)) < radius) hurtMe(world, damage);
  hurtSide(world, places, radius, () => damage);
}

/** Once it is quiet again the player hears whom it struck. */
export function tellOwnFire(world: World) {
  const fire = world.ownFire, { allies, turrets, sites } = fire;
  if (quiet(fire)) return;
  if (world.time - fire.t < OWN_FIRE.settle && world.time - fire.from < OWN_FIRE.most) return;
  let fallen = 0;
  for (const ally of allies) if (ally.dead) fallen++;
  for (const turret of turrets) if (turret.dead) fallen++;
  for (const site of sites) if (site.hp <= 0) fallen++;
  world.events.emit('ownFire', { x: fire.x, y: fire.y, me: fire.me > 0, allies: allies.size, turrets: turrets.size, sites: [...sites], fallen });
  allies.clear(); turrets.clear(); sites.clear();
  fire.me = 0;
}
