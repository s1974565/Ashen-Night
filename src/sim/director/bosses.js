// The bosses on the field, as many as come: which of them the game follows (world.boss), which one the player fights, and where they walk in. They are told of once the player has one of them in view (sight.js), and not while a hill or a wall stands between.
import { BOSS_FOE, BOSS_GROUP, ENEMIES, GIANT, SIGHT, TIDE } from '../../config/index.js';
import { TAU, dist, dist2 } from '../../core/math.js';
import { breakOut, spawnEnemy } from '../enemies.js';
import { inView } from '../sight.js';
import { crowdSpot, spawnPoint } from '../spawn.js';
import { isIn, wayIn } from '../tide.js';
import { partyOf, strideIn } from './ways.js';

/** Every boss that lives, those still on their way in from beyond the border or out of the ground too. */
export const walking = (world) => [...world.bigEnemies, ...world.rising].filter((e) => !e.dead && ENEMIES[e.type].boss);
/** Every boss that stands on the field and has seen somebody (e.prowl: not yet). */
export const bosses = (world) => walking(world).filter((e) => !e.abroad && !e.prowl);
/** Those the player has to do with: all of these, and whoever else they have hit, however far out it still is. */
export const foes = (world) => walking(world).filter((e) => (!e.abroad && !e.prowl) || e.foughtAt > -Infinity);

/** The music and the camera of the whole game follow world.boss: a giant before any other, and the next one when it falls. */
function follow(world) {
  const all = bosses(world), kept = world.boss && !world.boss.dead ? world.boss : null;
  world.boss = all.find((e) => e.type === GIANT.enemy) ?? kept ?? all[0] ?? world.boss; // the last one stays there when it has fallen
}

const best = (list, by) => list.reduce((a, b) => (by(b) > by(a) ? b : a));

/** The boss the player fights: the one they hit last (BOSS_FOE), before any hit the nearest, null without one. shown: the answer before this one. */
export function foeOf(world, shown) {
  const all = foes(world), p = world.player;
  if (!all.length) return null;
  const last = best(all, (e) => e.foughtAt);
  if (last.foughtAt === -Infinity) return best(all, (e) => -dist2(e.x, e.y, p.x, p.y));
  return all.includes(shown) && last.foughtAt - shown.foughtAt <= BOSS_FOE.hold ? shown : last;
}

/** One at each of world.heads, the first at any; where there are fewer of these, side by side with room between them. */
function headPlaces(world, count) {
  const { heads } = world, first = world.rng.int(0, heads.length - 1), aside = heads.length < count ? BOSS_GROUP.apart : 0;
  return Array.from({ length: count }, (_, k) => {
    const [x, y] = heads[(first + k) % heads.length];
    return crowdSpot(world, x + (k - (count - 1) / 2) * aside, y, BOSS_GROUP.headSpread);
  });
}

/** Places for `count` of them: at world.heads, or on every side of the player, the first where the map has one for a boss, unless the player is there. */
function places(world, count) {
  if (world.heads) return headPlaces(world, count);
  const p = world.player, spot = spawnPoint(world, 'bossSpawn'), a = Math.atan2(spot[1] - p.y, spot[0] - p.x);
  const clear = dist(...spot, p.x, p.y) > BOSS_GROUP.line.dist[0];
  return Array.from({ length: count }, (_, k) => (k === 0 && clear ? spot : spawnPoint(world, 'front', BOSS_GROUP, a + (k / count) * TAU)));
}

/** One sets off over the plain from its place among those of wayIn(): it is there already, but the largest break out of the ground (GIANT.way.rises), for nothing out there hides them. */
export function setOff(world, type, { x, y, facing, gait }, more) {
  if (type !== GIANT.enemy) return Object.assign(spawnEnemy(world, type, x, y, { abroad: true, walked: true }), { facing, gait }, more);
  const { rises, pace } = GIANT.way, way = ENEMIES[type].speed * pace * gait * rises;
  return breakOut(world, type, { x: x + Math.cos(facing) * way, y: y + Math.sin(facing) * way, abroad: true }, rises, { facing, gait, ...more });
}

/** On a night of the tide they come from the horizon like everybody else: their horn is heard at once (onHorizon), but of those that go on coming under the guns of the fleet (`untold`) nothing is said. */
export function walkIn(world, type, spots, as) {
  const [{ x, y }] = spots, { untold } = TIDE.giants[as], party = untold ? { ...partyOf(), told: true } : partyOf({ enemy: type, n: spots.length, as });
  if (!untold) world.events.emit('onHorizon', { ...party.far, x, y });
  for (const spot of spots) setOff(world, type, spot, { party });
}

/** `count` of them walk in at once. */
export function bringBosses(world, type, count = 1, as = 'herd') {
  if (world.tide) return walkIn(world, type, wayIn(world, count, as), as);
  if (world.defence) return strideIn(world, type, count);
  const party = { ...partyOf(), here: true };
  for (const spot of places(world, count)) spawnEnemy(world, type, ...spot).party = party;
  follow(world);
}

/** The player has e, one of a party, in view. Emits `herdSeen {enemy, n, as, x, y}` while they are far out on the plain, `bossArrive {x, y, enemy, spots [[x, y]] (of all of them)}` once one is on the field. */
function tell(world, e) {
  const { party, x, y, type: enemy } = e;
  if (party.far) {
    world.events.emit('herdSeen', { ...party.far, x, y });
    party.far = null;
  }
  if (!party.here) return;
  party.told = true;
  world.events.emit('bossArrive', { x, y, enemy, spots: world.bigEnemies.filter((o) => o.party === party && !o.dead).map((o) => [o.x, o.y]) });
}

/** Every step: those who have crossed the border are on the field, and whom the player sees is spoken of. */
export function updateBosses(world, dt) {
  const looks = Math.floor(world.time / SIGHT.every) !== Math.floor((world.time - dt) / SIGHT.every), { player: p } = world;
  for (const e of world.bigEnemies) {
    if (e.abroad && isIn(world, e)) {
      e.abroad = false;
      if (e.party) e.party.here = true;
    }
    if (!looks || !e.party || e.party.told || e.dead || p.mode === 'dropping' || !(e.party.here || e.party.far)) continue;
    const { height, radius } = ENEMIES[e.type];
    if (inView(world, e.x, e.y, height, radius)) tell(world, e);
  }
  follow(world);
}
