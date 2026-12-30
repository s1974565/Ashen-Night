// The colossi of a night that has a line of them (`colossi` in MISSIONS): the first walk in from afar, one on the left and one on the right by turns, each somewhat behind the one before (`flanks`), and for each that falls another comes a while later (successors.js), on the side where fewer of them live, or else not where the last one came. Never more of them at once than at first.
// world.colossi: {list [{e, down, side: -1 (left, as those at the doors see it) | 1}], next [s]}, null before the first set off.
import { scaled } from '../../core/heads.js';
import { partyOf, strideIn } from './ways.js';
import { isNextDue, justFallen, newLine } from './successors.js';

const TYPE = 'colossus';

/** The side for the next one. */
function freeSide(list) {
  const living = list.reduce((sum, { e, side }) => sum + (e.dead ? 0 : side), 0);
  return -Math.sign(living) || -(list.at(-1)?.side ?? 1);
}

function send(world, count) {
  const { colossi: { list }, mission: { colossi: { flanks: { out, behind, aside } } } } = world, party = partyOf(null, true);
  for (let k = 0; k < count; k++) {
    const side = freeSide(list);
    list.push({ e: strideIn(world, TYPE, 1, { places: [[out + k * behind, side * aside]], party })[0], down: false, side });
  }
}

export function updateColossi(world) {
  const { mission: { colossi: plan }, colossi, time, difficulty, swarm } = world;
  if (colossi) {
    justFallen(colossi, time, plan.after[difficulty]);
    if (isNextDue(colossi, time, scaled(plan.most[difficulty], swarm))) send(world, 1);
  } else if (time >= plan.t) {
    world.colossi = newLine();
    send(world, scaled(plan.abreast, swarm));
  }
}
