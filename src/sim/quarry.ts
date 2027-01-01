import type { Enemy, Target, TargetKind, World } from './types.ts';
import type { Train } from './director.ts';
import type { Point } from '../core/math.ts';
import { ENEMIES, ENEMY_AI as AI } from '../config/index.ts';
import { nearestOn } from '../core/world/gate.ts';
import { dist2 } from '../core/math.ts';
import { isBusy } from './grip.ts';
import { nearestResident } from './residents.ts';
import { breakable, hasRounds, onFoot, reachable } from './sentries.ts';
import { standing, underWay } from './sites.ts';
import { deckOver } from './terrain.ts';

/** A train the swarm can get at; one that is moving it leaves alone. */
const atPlatform = (train: Train) => train.state === 'stand' && train.hp > 0;

const FOUND: { t: Target | null; kind: TargetKind } = { t: null, kind: 'player' };

const retaliation = AI.retaliation.distanceScale ** 2;
const onBridge = ({ map }: World, at: Point) => map.decks && deckOver(map.decks, at.x, at.y)?.whole;

/** A null target denotes the player. A giant looking beyond sight passes Infinity and limits the search by its current target. */
export function nearestOfOurs(world: World, enemy: Enemy, playerDistance2: number, within = Infinity) {
  const { x: worldX, y: worldY } = enemy;
  const def = ENEMIES[enemy.type];
  const groundAttack = world.map.decks && !def.flying && !def.strides && (def.damage > 0 || def.fuseRange);
  if (groundAttack && onBridge(world, world.player)) playerDistance2 = Infinity;
  const armedRange2 = Math.min(AI.armed, within) ** 2;
  let bd = Math.min(within ** 2, world.time < enemy.retaliationUntil ? playerDistance2 * retaliation : playerDistance2);
  let armed = playerDistance2 < armedRange2;
  FOUND.t = null;
  FOUND.kind = 'player';
  const consider = (target: Target, kind: TargetKind, at: Point) => {
    const d2 = dist2(at.x, at.y, worldX, worldY);
    if ((kind === 'ally' || kind === 'sentry') && d2 < armedRange2) armed = true;
    if (d2 >= bd || (groundAttack && kind !== 'site' && onBridge(world, at))) return;
    bd = d2;
    FOUND.t = target;
    FOUND.kind = kind;
  };
  for (const ally of world.allies) if (!ally.dead) consider(ally, 'ally', ally);
  for (const sentry of world.sentries) if (hasRounds(sentry) && reachable(world, sentry, worldX, worldY)) consider(sentry, 'sentry', sentry);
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
  for (const ally of world.allies) if (!ally.dead && !onBridge(world, ally)) stop(ally, 'ally');
  for (const sentry of world.sentries) if (hasRounds(sentry) && breakable(sentry) && onFoot(sentry) && !onBridge(world, sentry)) stop(sentry, 'sentry');
  for (const truck of world.trucks) if (underWay(truck)) stop(truck, 'site');
}

/** All of them that can be walked up to, for the flow field: turrets up on a wall are not, but for the great guns that hold on alone, whose backs are open. */
export const oursOnFoot = (world: World) => [
  ...world.allies.filter((ally) => !ally.dead && !onBridge(world, ally)),
  ...world.sentries.filter((sentry) => hasRounds(sentry) && breakable(sentry) && (onFoot(sentry) || sentry.alone) && !onBridge(world, sentry)), ...world.structures.filter(standing), ...world.trucks.filter(underWay),
  ...world.trains.filter(atPlatform), ...(world.residents?.list ?? []).filter((resident, index) => index % 6 === 0 && !resident.dead && !resident.child),
];
