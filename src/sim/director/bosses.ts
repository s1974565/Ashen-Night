import type { Enemy, TideFormation, World } from '../types.ts';
// The bosses on the field, as many as come: which of them the game follows (world.boss), which one the player fights, and where they walk in. They are told of once the player has one of them in view (sight.ts), and not while a hill or a wall stands between.
import { BOSS_FOE, BOSS_GROUP, ENEMIES, GIANT, SIGHT, TIDE } from '../../config/index.ts';
import { TAU, dist, dist2 } from '../../core/math.ts';
import { breakOut, spawnEnemy } from '../enemies.ts';
import { inView } from '../sight.ts';
import { crowdSpot, spawnPoint } from '../spawn.ts';
import { isIn, wayIn } from '../tide.ts';
import { partyOf, strideIn } from './ways.ts';

/** Every boss that lives, those still on their way in from beyond the border or out of the ground too. */
export const walking = (world: World) => [...world.bigEnemies, ...world.rising].filter((enemy) => !enemy.dead && ENEMIES[enemy.type].boss);
/** Every boss that stands on the field and has seen somebody (e.prowl: not yet). */
export const bosses = (world: World) => walking(world).filter((enemy) => !enemy.abroad && !enemy.prowl);
/** Those the player has to do with: all of these, and whoever else they have hit, however far out it still is. */
export const foes = (world: World) => walking(world).filter((enemy) => (!enemy.abroad && !enemy.prowl) || enemy.foughtAt > -Infinity);

/** The music and the camera of the whole game follow world.boss: a giant before any other, and the next one when it falls. */
function follow(world: World) {
  const all = bosses(world), kept = world.boss && !world.boss.dead ? world.boss : null;
  world.boss = all.find((enemy) => enemy.type === GIANT.enemy) ?? kept ?? all[0] ?? world.boss; // the last one stays there when it has fallen
}

const best = (list: Enemy[], by: (enemy: Enemy) => number) => list.reduce((enemy, currentEnemy) => (by(currentEnemy) > by(enemy) ? currentEnemy : enemy));

/** The boss the player fights: the one they hit last (BOSS_FOE), before any hit the nearest, null without one. shown: the answer before this one. */
export function foeOf(world: World, shown: Enemy | null) {
  const all = foes(world), player = world.player;
  if (!all.length) return null;
  const last = best(all, (enemy) => enemy.foughtAt);
  if (last.foughtAt === -Infinity) return best(all, (enemy) => -dist2(enemy.x, enemy.y, player.x, player.y));
  return shown && all.includes(shown) && last.foughtAt - shown.foughtAt <= BOSS_FOE.hold ? shown : last;
}

/** One at each of world.heads, the first at any; where there are fewer of these, side by side with room between them. */
function headPlaces(world: World, count: number) {
  const { heads } = world, first = world.rng.int(0, heads!.length - 1), aside = heads!.length < count ? BOSS_GROUP.apart : 0;
  return Array.from({ length: count }, (_, index) => {
    const [positionX, positionY] = heads![(first + index) % heads!.length];
    return crowdSpot(world, positionX + (index - (count - 1) / 2) * aside, positionY, BOSS_GROUP.headSpread);
  });
}

/** Places for `count` of them: at world.heads, or on every side of the player, the first where the map has one for a boss, unless the player is there. */
function places(world: World, count: number) {
  if (world.heads) return headPlaces(world, count);
  const player = world.player, spot = spawnPoint(world, 'bossSpawn'), angle = Math.atan2(spot[1] - player.y, spot[0] - player.x);
  const clear = dist(...spot, player.x, player.y) > BOSS_GROUP.line.dist[0];
  return Array.from({ length: count }, (_, index) => (index === 0 && clear ? spot : spawnPoint(world, 'front', BOSS_GROUP, angle + (index / count) * TAU)));
}

/** One sets off over the plain from its place among those of wayIn(): it is there already, but the largest break out of the ground (GIANT.way.rises), for nothing out there hides them. */
type Arrival = { x: number, y: number, facing: number, gait: number };
export function setOff(world: World, type: string, { x: positionX, y: positionY, facing, gait }: Arrival, more?: object) {
  if (type !== GIANT.enemy) return Object.assign(spawnEnemy(world, type, positionX, positionY, { abroad: true, walked: true }), { facing, gait }, more);
  const { rises, pace } = GIANT.way, way = ENEMIES[type].speed * pace * gait * rises;
  return breakOut(world, type, { x: positionX + Math.cos(facing) * way, y: positionY + Math.sin(facing) * way, abroad: true }, rises, { facing, gait, ...more });
}

/** On a night of the tide they come from the horizon like everybody else: their horn is heard at once (onHorizon), but of those that go on coming under the guns of the fleet (`untold`) nothing is said. */
export function walkIn(world: World, type: string, spots: Arrival[], as: TideFormation) {
  const [{ x: positionX, y: positionY }] = spots, { untold } = TIDE.giants[as] as { untold?: boolean }, party = untold ? { ...partyOf(), told: true } : partyOf({ enemy: type, n: spots.length, as });
  if (!untold) world.events.emit('onHorizon', { ...party.far!, x: positionX, y: positionY });
  for (const spot of spots) setOff(world, type, spot, { party });
}

/** `count` of them walk in at once. */
export function bringBosses(world: World, type: string, count = 1, as: TideFormation = 'herd') {
  if (world.tide) return walkIn(world, type, wayIn(world, count, as), as);
  if (world.defence) return strideIn(world, type, count);
  const party = { ...partyOf(), here: true };
  for (const spot of places(world, count)) spawnEnemy(world, type, ...spot).party = party;
  follow(world);
}

/** The player has e, one of a party, in view. Emits `herdSeen {enemy, n, as, x, y}` while they are far out on the plain, `bossArrive {x, y, enemy, spots [[x, y]] (of all of them)}` once one is on the field. */
function tell(world: World, otherEnemy: Enemy) {
  const { party, x: positionX, y: positionY, type: enemy } = otherEnemy;
  if (party!.far) {
    world.events.emit('herdSeen', { ...party!.far, x: positionX, y: positionY });
    party!.far = null;
  }
  if (!party!.here) return;
  party!.told = true;
  world.events.emit('bossArrive', { x: positionX, y: positionY, enemy, spots: world.bigEnemies.filter((enemy) => enemy.party === party && !enemy.dead).map((enemy) => [enemy.x, enemy.y]) });
}

/** Every step: those who have crossed the border are on the field, and whom the player sees is spoken of. */
export function updateBosses(world: World, deltaTime: number) {
  const looks = Math.floor(world.time / SIGHT.every) !== Math.floor((world.time - deltaTime) / SIGHT.every), { player: player } = world;
  for (const enemy of world.bigEnemies) {
    if (enemy.abroad && isIn(world, enemy)) {
      enemy.abroad = false;
      if (enemy.party) enemy.party.here = true;
    }
    if (!looks || !enemy.party || enemy.party.told || enemy.dead || player.mode === 'dropping' || !(enemy.party.here || enemy.party.far)) continue;
    const { height, radius } = ENEMIES[enemy.type];
    if (inView(world, enemy.x, enemy.y, height, radius)) tell(world, enemy);
  }
  follow(world);
}
