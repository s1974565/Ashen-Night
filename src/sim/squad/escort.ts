// The machines that go with the evacuation convoy (mode 'escort'): one group whose middle is that of the column (world.convoy!.mid), in files along
// both of its flanks (ALLY_AI.ranks.escort), the heavy ones at its corners. Whatever they fight, their places drive on with the column. Once
// no carrier is on the road any more they follow the player.
import { ALLY_AI } from '../../config/index.ts';
import { freeSlot, takePlace } from './ranks.ts';
import { FOLLOW, addGroup, isCalm, squadState } from './state.ts';
import type { Ally, Squad, World } from '../types.ts';

/** The group they all belong to; returns its id. */
export function escortGroup(world: World) {
  const squad = squadState(world), { mid } = world.convoy!;
  return (squad.escort ??= addGroup(world, mid!.x, mid!.y));
}

function release(world: World, crew: Ally[]) {
  for (const ally of crew) {
    ally.mode = 'follow';
    ally.ai.group = FOLLOW;
    ally.ai.slot = freeSlot(world.allies, FOLLOW, ally.ai.role, ally);
  }
}

const { least, ...FILES } = ALLY_AI.ranks.escort;
/** Their places along a column of that length: a long one has them farther apart, one that has lost carriers closer together. */
function filesFor(length: number) {
  const span = Math.max(least, length);
  return Object.fromEntries(Object.entries(FILES).map(([role, row]) => [role, { ...row, rank: row.rank * span, ahead: row.ahead * span }]));
}

/** One step of all of them; list: the living allies. */
export function updateEscort(world: World, squad: Squad, list: Ally[], dt: number) {
  if (squad.escort === undefined) return;
  const crew = list.filter((ally) => ally.mode === 'escort'), { mid, over, length } = world.convoy!, group = squad.groups.get(squad.escort)!;
  if (over) return release(world, crew);
  group.cx = mid!.x;
  group.cy = mid!.y;
  const files = filesFor(length);
  for (const ally of crew) takePlace(world, ally, mid!, files, isCalm(group), dt);
}
