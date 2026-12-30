// Squads in reserve (RESERVES): the swarm goes for the player's side as much as for the player, so its line thins out. Whenever as many of it have fallen as a squad
// holds, a fresh one comes down at the place everybody falls back to, as long as one is ready; losses beyond that stay owed until the next one is.
// world.relief {charges: squads that are ready, most: how many it holds, every: s one takes, t: how far the next one is (s), paid: losses made up for, wait: s until another may follow, out: a squad is owed and none
// is ready}, null on nights without. In the breakthrough only those of the squads on the push count, and there are more of these with every few gates (breach.js). Events: squadFill {left, x, y} (one makes up for a squad that fell),
// squadOut {x, y} (a squad fell and none is ready), squadReady {left} (one is again; 0: it was waited for and drops at once, without a squadFill).
import { RESERVES } from '../../config/index.js';
import { launchStrike } from '../calls.js';
import { squadNow, strengthOf } from '../squad/room.js';

/** most: how many squads it holds, every: s until another is ready. */
export const createRelief = (most = RESERVES.charges, every = RESERVES.refill) => ({ charges: most, most, every, t: 0, paid: 0, wait: 0, out: false });

/** Where the player's side gathers. */
const gathering = ({ rally, player }) => rally ?? [player.x, player.y];

/** A squad {force: {type: n}, pods, mode} comes down at [x, y], as strong as it is at the player's setting. */
export function sendSquad(world, squad, [x, y] = gathering(world)) {
  const { force, pods, mode } = squadNow(world, squad);
  launchStrike(world, 'squad', x, y, 0, -1, { force, pods, mode });
  return [x, y];
}

/** The next one is built and mended meanwhile; true as the first is ready after none was. */
export function refill(r, dt) {
  r.t = r.charges < r.most ? r.t + dt : 0;
  if (r.t < r.every) return false;
  r.t -= r.every;
  return r.charges++ === 0;
}

/** Machines that have fallen and not been made up for yet. */
export const fallen = ({ stats: { allyLosses }, relief: { paid } }) => allyLosses - paid;

/** squad: what one is right now; short: how many machines the line is short of. where: names the place for one, [x, y]. Returns it as one sets off. */
export function updateRelief(world, dt, squad, short, where = gathering) {
  const r = world.relief, size = strengthOf(squadNow(world, squad).force), again = refill(r, dt), { events } = world;
  r.wait -= dt;
  const owed = r.wait <= 0 && short >= size, at = owed && r.charges > 0 ? where(world) : null;
  if (at) {
    r.charges--;
    r.paid += size;
    r.wait = RESERVES.gap;
    sendSquad(world, squad, at);
    if (!again) events.emit('squadFill', { left: r.charges, x: at[0], y: at[1] });
  }
  if (again) events.emit('squadReady', { left: r.charges });
  if (owed && !r.charges && !at && !r.out) events.emit('squadOut', { x: world.player.x, y: world.player.y });
  r.out = owed && !r.charges && !at;
  return at;
}
