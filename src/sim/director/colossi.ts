import type { World } from '../types.ts';
// The colossi of a night that has a line of them (`colossi` in MISSIONS): the first walk in from afar, one on the left and one on the right by turns, each somewhat behind the one before (`flanks`), and for each that falls another comes a while later (successors.ts), on the side where fewer of them live, or else not where the last one came. Never more of them at once than at first.
// world.colossi: {list [{e, down, side: -1 (left, as those at the doors see it) | 1}], next [s]}, null before the first set off.
import { scaled } from '../../core/battle/heads.ts';
import { partyOf, strideIn } from './ways.ts';
import { isNextDue, justFallen, newLine } from './successors.ts';

const TYPE = 'colossus';

/** The side for the next one. */
function freeSide(list: NonNullable<World['colossi']>["list"]) {
  const living = list.reduce((sum, { e: enemy, side }) => sum + (enemy.dead ? 0 : side), 0);
  return -Math.sign(living) || -(list.at(-1)?.side ?? 1);
}

function send(world: World, count: number) {
  const { list } = world.colossi!, { out, behind, aside } = world.mission.colossi!.flanks, party = partyOf(null, true);
  for (let slot = 0; slot < count; slot++) {
    const side = freeSide(list);
    list.push({ e: strideIn(world, TYPE, 1, { places: [[out + slot * behind, side * aside]], party })[0], down: false, side });
  }
}

export function updateColossi(world: World) {
  const plan = world.mission.colossi!, { colossi, time, difficulty, swarm } = world;
  if (colossi) {
    justFallen(colossi, time, plan.after[difficulty as keyof typeof plan.after]);
    if (isNextDue(colossi, time, scaled(plan.most[difficulty as keyof typeof plan.most], swarm))) send(world, 1);
  } else if (time >= plan.t) {
    world.colossi = newLine();
    send(world, scaled(plan.abreast, swarm));
  }
}
