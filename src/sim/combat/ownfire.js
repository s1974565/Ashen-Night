// The player's own strikes and shoulder rockets against their own side (OWN_FIRE): whatever they fall on is hurt in full, nobody is spared. What each called strike struck is told once it is over.
// world.ownFire: {me (what the player has taken), allies, turrets, sites (Sets of those hit since it was told last), fallen (how many of them are gone), x, y (the last hit), from, t (world.time of the first and the last),
// site (the last building or carrier that fell did so to it), lostMech (when the last mech did)}.
// Event: ownFire {x, y, me (whether the player was hit), allies, turrets (how many of each), sites (those that were hit), fallen (how many of all these are gone)}.
import { EXPLOSION as X, OWN_FIRE as F } from '../../config/index.js';
import { nearestOn } from '../../core/gate.js';
import { norm } from '../../core/math.js';
import { underWay } from '../sites.js';
import { heightAt } from '../terrain.js';
import { onTheLine } from './trains.js';
import { damageAlly, damageSentry, damageStructure, hurtPlayer } from './damage.js';

export const createOwnFire = () => ({ me: 0, allies: new Set(), turrets: new Set(), sites: new Set(), fallen: 0, x: 0, y: 0, from: 0, t: -Infinity, site: false, lostMech: -Infinity });

/** Buildings and gates that stand, carriers under way (the turrets on their roofs fall with them) and trains that are there. */
export const sitesOf = (world) => [...world.structures.filter((s) => s.hp > 0), ...world.trucks.filter(underWay), ...world.trains.filter(onTheLine)];
const gone = { allies: (a) => a.dead, turrets: (s) => s.dead, sites: (s) => s.hp <= 0 };

const quiet = (f) => !f.me && !f.allies.size && !f.turrets.size && !f.sites.size;

function note(world, kind, one) {
  const f = world.ownFire;
  if (quiet(f)) f.from = world.time;
  if (kind) f[kind].add(one);
  Object.assign(f, { t: world.time, x: one.x, y: one.y });
}

/** Height of the feet of one of ours: a turret on a wall, a mech in the air. */
const feetOf = ({ map }, one) => heightAt(map, one.x, one.y) + (one.up ?? one.z ?? 0);

/**
 * How far it is from the nearest of `places` [x, y, height of the burst] to the edge of one of ours, 0 inside it. Whoever stands high above it or far below, on a wall and at the foot of it, is as much farther off (`level`: so much is no
 * matter); feet: null for what reaches from the ground to well above.
 */
function apart(places, one, own, feet = null) {
  let least = Infinity;
  for (const [x, y, z] of places) {
    const at = nearestOn(one, x, y), rise = feet === null ? 0 : Math.max(0, Math.abs(feet - z) - F.level);
    least = Math.min(least, Math.hypot(at.x - x, at.y - y, rise));
  }
  return Math.max(0, least - own);
}

/** Everything of ours but the player within `radius` of one of `places` takes share(how far it is off, whether it was hit itself), allies from `reach` farther out too and thrown back by `knock`. */
function hurtSide(world, places, radius, share, reach = 0, knock = 0) {
  const [[x, y]] = places;
  for (const a of world.allies) {
    const d = a.dead ? Infinity : apart(places, a, 0, feetOf(world, a));
    if (d >= radius + reach) continue;
    const [nx, ny] = norm(a.x - x, a.y - y);
    damageAlly(world, a, share(d, d <= a.radius), { own: true, kx: nx * knock, ky: ny * knock });
    note(world, 'allies', a);
  }
  for (const s of world.sentries) {
    const d = s.dead || s.mount ? Infinity : apart(places, s, s.radius, feetOf(world, s));
    if (d >= radius) continue;
    damageSentry(world, s, share(d, d === 0), true, { x, y });
    note(world, 'turrets', s);
  }
  for (const s of sitesOf(world)) {
    const d = apart(places, s, s.radius), before = s.hp;
    if (d >= radius) continue;
    damageStructure(world, s, share(d, d === 0), true, true);
    if (s.hp < before) note(world, 'sites', s);
  }
}

function hurtMe(world, damage, push) {
  const dealt = hurtPlayer(world, damage, { ...push, own: true });
  if (!dealt) return;
  note(world, null, world.player);
  world.ownFire.me += dealt;
}

/** One blast of the player's own around (x, y), `lift` over the ground there, as hard as it meets the swarm (harm(how far off, whether it went off on that body itself): explode). noSelf: it spares the player (their rockets). */
export function blastOurs(world, x, y, radius, harm, { lift = 0, noSelf = false }) {
  const p = world.player, body = p.radius * X.body, places = [[x, y, heightAt(world.map, x, y) + lift]], d = apart(places, p, 0, feetOf(world, p));
  if (!noSelf && d < radius + body) {
    const [nx, ny] = norm(p.x - x, p.y - y);
    hurtMe(world, harm(d - body, d <= p.radius), { kx: nx * X.player.knock, ky: ny * X.player.knock });
  }
  hurtSide(world, places, radius, harm, X.ally.reach, X.ally.knock);
}

/** So much from a fire that burns, or a beam that stands, `radius` wide on each of `spots` [x, y]: where two meet it is no hotter. */
export function burnOurs(world, spots, radius, damage) {
  if (!spots.length) return;
  const p = world.player, places = spots.map(([x, y]) => [x, y, heightAt(world.map, x, y)]);
  if (apart(places, p, p.radius, feetOf(world, p)) < radius) hurtMe(world, damage);
  hurtSide(world, places, radius, () => damage);
}

/** Once it is quiet again the player hears whom it struck. */
export function tellOwnFire(world) {
  const f = world.ownFire, { allies, turrets, sites } = f;
  if (quiet(f)) return;
  if (world.time - f.t < F.settle && world.time - f.from < F.most) return;
  let fallen = 0;
  for (const kind in gone) for (const one of f[kind]) if (gone[kind](one)) fallen++;
  world.events.emit('ownFire', { x: f.x, y: f.y, me: f.me > 0, allies: allies.size, turrets: turrets.size, sites: [...sites], fallen });
  for (const kind in gone) f[kind].clear();
  f.me = 0;
}
