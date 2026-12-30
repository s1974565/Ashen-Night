// The camps of the breakthrough and where its reinforcements come down: at the foremost line that the swarm has not taken back. A camp is lost while it is full of the swarm or a giant stands in it (BREACH.hold),
// and the player's again once it has been clear for a while. Where all camps of a line are lost the line behind it takes the drops, never one behind the first wall; of several one is drawn each time.
// world.breach.camps [{line (-1: the one the push set out from), x, y, rally [x, y] (where machines come down there), lost, swarm (machines of it there), calm (s for which it has been clear)}], world.rally: the rally of one that takes them.
import { BREACH, ENEMIES } from '../../config/index.js';
import { scaled } from '../../core/heads.js';
import { dist2 } from '../../core/math.js';
import { giantNear } from '../squad/giants.js';

const H = BREACH.hold;

function look(world, camp, dt) {
  camp.swarm = world.enemies.reduce((n, e) => n + (!e.dead && !ENEMIES[e.type].static && dist2(e.x, e.y, camp.x, camp.y) < H.r * H.r), 0);
  const giant = giantNear(camp.x, camp.y, H.giant), of = (n) => scaled(n, world.swarm);
  camp.calm = giant || camp.swarm > of(H.clear) ? 0 : camp.calm + dt;
  if (giant || camp.swarm >= of(H.full)) camp.lost = true;
  else if (camp.calm >= H.calm) camp.lost = false;
}

/** Those that may take the next drop. */
function open({ breach: { camps } }) {
  const won = camps.filter((c) => c.line >= 0), free = won.filter((c) => !c.lost), front = Math.max(...free.map((c) => c.line));
  if (!won.length) return camps;
  if (free.length) return free.filter((c) => c.line === front);
  return [won.filter((c) => c.line === 0).reduce((a, b) => (b.swarm < a.swarm ? b : a))];
}

/** Where the next squad or tank comes down: [x, y]. */
export const landingPlace = (world) => world.rng.pick(open(world)).rally;

/** Everybody falls back to one of them, the same as long as it can be. */
function regroup(world) {
  const camps = open(world);
  if (!camps.some((c) => c.rally === world.rally)) world.rally = camps[0].rally;
}

/** One more that is the player's, unless the swarm fills it right now. */
export function addCamp(world, { x, y }, line, rally) {
  const camp = { line, x, y, rally, lost: false, swarm: 0, calm: 0 };
  world.breach.camps.push(camp);
  look(world, camp, 0);
  regroup(world);
  return camp;
}

export function watchCamps(world, dt) {
  const b = world.breach;
  if (!world.rally || (b.lookT -= dt) > 0) return; // the night is won: nobody has to fall back any more
  b.lookT += H.every;
  for (const camp of b.camps) look(world, camp, H.every);
  regroup(world);
}
