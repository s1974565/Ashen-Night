import type { Point } from '../../core/math.ts';
import type { Pair, World } from '../types.ts';
import type { Camp } from './types.ts';
// The camps of the breakthrough and where its reinforcements come down: at the foremost line that the swarm has not taken back. A camp is lost while it is full of the swarm or a giant stands in it (BREACH.hold),
// and the player's again once it has been clear for a while. Where all camps of a line are lost the line behind it takes the drops, never one behind the first wall; of several one is drawn each time.
// world.breach.camps [{line (-1: the one the push set out from), x, y, rally [x, y] (where machines come down there), lost, swarm (machines of it there), calm (s for which it has been clear)}], world.rally: the rally of one that takes them.
import { BREACH, ENEMIES } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { dist2 } from '../../core/math.ts';
import { giantNear } from '../squad/giants.ts';

const HOLD = BREACH.hold;

function look(world: World, camp: Camp, deltaTime: number) {
  camp.swarm = world.enemies.reduce((count, enemy) => count + Number(!enemy.dead && !ENEMIES[enemy.type].static && dist2(enemy.x, enemy.y, camp.x, camp.y) < HOLD.r * HOLD.r), 0);
  const giant = giantNear(camp.x, camp.y, HOLD.giant), of = (count: number) => scaled(count, world.swarm);
  camp.calm = giant || camp.swarm > of(HOLD.clear) ? 0 : camp.calm + deltaTime;
  if (giant || camp.swarm >= of(HOLD.full)) camp.lost = true;
  else if (camp.calm >= HOLD.calm) camp.lost = false;
}

/** Those that may take the next drop. */
function open(world: World) {
  const { camps } = world.breach!;
  const won = camps.filter((camp) => camp.line >= 0), free = won.filter((camp) => !camp.lost), front = Math.max(...free.map((camp) => camp.line));
  if (!won.length) return camps;
  if (free.length) return free.filter((camp) => camp.line === front);
  return [won.filter((camp) => camp.line === 0).reduce((camp, currentCamp) => (currentCamp.swarm < camp.swarm ? currentCamp : camp))];
}

/** Where the next squad or tank comes down: [x, y]. */
export const landingPlace = (world: World) => world.rng.pick(open(world)).rally;

/** Everybody falls back to one of them, the same as long as it can be. */
function regroup(world: World) {
  const camps = open(world);
  if (!camps.some((camp) => camp.rally === world.rally)) world.rally = camps[0].rally;
}

/** One more that is the player's, unless the swarm fills it right now. */
export function addCamp(world: World, { x: positionX, y: positionY }: Point, line: number, rally: Pair) {
  const camp = { line, x: positionX, y: positionY, rally, lost: false, swarm: 0, calm: 0 };
  world.breach!.camps.push(camp);
  look(world, camp, 0);
  regroup(world);
  return camp;
}

export function watchCamps(world: World, deltaTime: number) {
  const breakthrough = world.breach!;
  if (!world.rally || (breakthrough.lookT -= deltaTime) > 0) return; // the night is won: nobody has to fall back any more
  breakthrough.lookT += HOLD.every;
  for (const camp of breakthrough.camps) look(world, camp, HOLD.every);
  regroup(world);
}
