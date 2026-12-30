import type { Target, TargetKind, World } from './types.ts';
import type { Train } from './director.ts';
import type { Point } from '../core/math.ts';
// What the swarm goes for where it does not see the player, or where it is nearer than they are (ENEMY_AI.near): whatever of the player's side is nearest, be it an ally, a turret, a site or a carrier of the convoy. Those who cannot fight back, the
// people and their trains, come after whoever can: only a machine with nobody armed within ENEMY_AI.armed goes for them, and then for the nearest.
import { ENEMIES, ENEMY_AI as AI } from '../config/index.ts';
import { nearestOn } from '../core/world/gate.ts';
import { dist2 } from '../core/math.ts';
import { isBusy } from './grip.ts';
import { nearestResident } from './residents.ts';
import { breakable, onFoot, reachable } from './sentries.ts';
import { standing, underWay } from './sites.ts';

/** A train the swarm can get at; one that is moving it leaves alone. */
const atPlatform = (train: Train) => train.state === 'stand' && train.hp > 0;

const FOUND: { t: Target | null; kind: TargetKind } = { t: null, kind: 'player' };

/** The nearest of the player's side to (x, y), no farther off than `within`: {t, kind 'ally'|'sentry'|'site'|'resident'}, the same object every time; t null where nothing is left. */
export function nearestOfOurs(world: World, worldX: number, worldY: number, within = Infinity) {
  let bd = within ** 2;
  FOUND.t = null;
  FOUND.kind = 'player';
  const consider = (target: Target, kind: TargetKind, at: Point) => {
    const d2 = dist2(at.x, at.y, worldX, worldY);
    if (d2 >= bd) return;
    bd = d2;
    FOUND.t = target;
    FOUND.kind = kind;
  };
  for (const ally of world.allies) if (!ally.dead) consider(ally, 'ally', ally);
  for (const sentry of world.sentries) if (reachable(world, sentry, worldX, worldY)) consider(sentry, 'sentry', sentry);
  const armed = FOUND.t !== null && bd < AI.armed ** 2;
  for (const structure of world.structures) if (standing(structure)) consider(structure, 'site', nearestOn(structure, worldX, worldY));
  for (const truck of world.trucks) if (underWay(truck)) consider(truck, 'site', truck);
  if (armed) return FOUND;
  for (const train of world.trains) if (atPlatform(train)) consider(train, 'site', nearestOn(train, worldX, worldY));
  const one = nearestResident(world, worldX, worldY, Math.sqrt(bd));
  if (one) consider(one, 'resident', one);
  return FOUND;
}

/** Whoever of the player's side stands in a machine's way is taken on first, whomever that machine was after (gates: movement.ts). */
export function standInTheWay(world: World) {
  const { reach } = AI.inTheWay;
  const stop = (target: Target, kind: TargetKind) => world.forEnemiesNear(target.x, target.y, target.radius! + reach, (enemy) => {
    const def = ENEMIES[enemy.type];
    if (enemy.dead || enemy.target === target || isBusy(world, enemy) || (enemy.tk === 'site' && enemy.target?.door) || def.static || def.flying || def.strides || dist2(enemy.x, enemy.y, target.x, target.y) > (target.radius! + def.radius + AI.inTheWay.gap) ** 2) return;
    enemy.target = target;
    enemy.tk = kind;
  });
  for (const ally of world.allies) if (!ally.dead) stop(ally, 'ally');
  for (const sentry of world.sentries) if (breakable(sentry) && onFoot(sentry)) stop(sentry, 'sentry');
  for (const truck of world.trucks) if (underWay(truck)) stop(truck, 'site');
}

/** All of them that can be walked up to, for the flow field: turrets up on a wall are not, but for the great guns that hold on alone, whose backs are open. */
export const oursOnFoot = (world: World) => [
  ...world.allies.filter((ally) => !ally.dead), ...world.sentries.filter((sentry) => breakable(sentry) && (onFoot(sentry) || sentry.alone)), ...world.structures.filter(standing), ...world.trucks.filter(underWay),
  ...world.trains.filter(atPlatform), ...(world.residents?.list ?? []).filter((resident, index) => index % 6 === 0 && !resident.dead && !resident.child),
];
