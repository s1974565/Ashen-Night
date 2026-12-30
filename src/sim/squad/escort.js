// The machines that go with the evacuation convoy (mode 'escort'): one group whose middle is that of the column (world.convoy.mid), in files along
// both of its flanks (ALLY_AI.ranks.escort), the heavy ones at its corners. Whatever they fight, their places drive on with the column. Once
// no carrier is on the road any more they follow the player.
import { ALLY_AI } from '../../config/index.js';
import { freeSlot, takePlace } from './ranks.js';
import { FOLLOW, addGroup, isCalm, squadState } from './state.js';

/** The group they all belong to; returns its id. */
export function escortGroup(world) {
  const sq = squadState(world), { mid } = world.convoy;
  return (sq.escort ??= addGroup(world, mid.x, mid.y));
}

function release(world, crew) {
  for (const a of crew) {
    a.mode = 'follow';
    a.ai.group = FOLLOW;
    a.ai.slot = freeSlot(world.allies, FOLLOW, a.ai.role, a);
  }
}

const { least, ...FILES } = ALLY_AI.ranks.escort;
/** Their places along a column of that length: a long one has them farther apart, one that has lost carriers closer together. */
function filesFor(length) {
  const span = Math.max(least, length);
  return Object.fromEntries(Object.entries(FILES).map(([role, row]) => [role, { ...row, rank: row.rank * span, ahead: row.ahead * span }]));
}

/** One step of all of them; list: the living allies. */
export function updateEscort(world, sq, list, dt) {
  if (sq.escort === undefined) return;
  const crew = list.filter((a) => a.mode === 'escort'), { mid, over, length } = world.convoy, g = sq.groups.get(sq.escort);
  if (over) return release(world, crew);
  g.cx = mid.x;
  g.cy = mid.y;
  const files = filesFor(length);
  for (const a of crew) takePlace(world, a, mid, files, isCalm(g), dt);
}
