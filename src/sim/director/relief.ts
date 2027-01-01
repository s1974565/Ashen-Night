import type { AllyMode, Mix, Pair, World } from '../types.ts';
// Squads in reserve (RESERVES): the swarm goes for the player's side as much as for the player, so its line thins out. Whenever as many of it have fallen as a squad
// holds, a fresh one comes down at the place everybody falls back to, as long as one is ready; losses beyond that stay owed until the next one is.
// world.relief {charges: squads that are ready, most: how many it holds, every: s one takes, t: how far the next one is (s), paid: losses made up for, wait: s until another may follow, out: a squad is owed and none
// is ready}, null on nights without. In the breakthrough only those of the squads on the push count, and there are more of these with every few gates (breach.ts). Events: squadFill {left, x, y} (one makes up for a squad that fell),
// squadOut {x, y} (a squad fell and none is ready), squadReady {left} (one is again; 0: it was waited for and drops at once, without a squadFill).
import { BREACH, RESERVES, TURRETS } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { launchStrike } from '../calls.ts';
import { squadNow, strengthOf } from '../squad/room.ts';

type SquadDef = { force: Mix; pods: number; mode: AllyMode };

/** most: how many squads it holds, every: s until another is ready. */
export const createRelief = (most = RESERVES.charges, every = RESERVES.refill) => ({ charges: most, most, every, t: 0, paid: 0, wait: 0, out: false });

/** Where the player's side gathers. */
const gathering = ({ rally, player }: World): Pair => rally ?? [player.x, player.y];

/** A squad {force: {type: n}, pods, mode} comes down at [x, y], as strong as it is at the player's setting. */
export function sendSquad(world: World, squad: SquadDef, at: Pair = gathering(world)): Pair {
  return dropSquad(world, squadNow(world, squad), at);
}

export function sendLanding(world: World) {
  const { landing } = world.mission;
  if (!landing || world.landed || world.time < landing.after) return;
  world.landed = true;
  const { x, y } = world.breach ? BREACH.start : world.player;
  const squad = squadNow(world, landing.squad);
  if (world.breach && world.mods.escort) {
    squad.force.trooper += scaled(world.mods.escort, world.swarm);
    squad.pods = BREACH.squads.squad.pods;
  }
  dropSquad(world, squad, [x, y]);
  for (const [kind, dx, dy] of landing.guns) {
    const turret = world.breach ? BREACH.guns[kind] : TURRETS[kind];
    launchStrike(world, 'sentry', x + dx, y + dy, 0, -1, { turret, town: !!world.breach });
  }
  world.events.emit('squadSent', { x, y });
}

function dropSquad(world: World, { force, pods, mode }: SquadDef, [x, y]: Pair): Pair {
  launchStrike(world, 'squad', x, y, 0, -1, { force, pods, mode });
  return [x, y];
}

/** The next one is built and mended meanwhile; true as the first is ready after none was. */
export function refill(region: NonNullable<World['relief']>, deltaTime: number) {
  region.t = region.charges < region.most ? region.t + deltaTime : 0;
  if (region.t < region.every) return false;
  region.t -= region.every;
  return region.charges++ === 0;
}

/** squad: what one is right now; short: how many machines the line is short of. where: names the place for one, [x, y]. Returns it as one sets off. */
export function updateRelief(world: World, deltaTime: number, squad: SquadDef, short: number, where: (world: World) => Pair = gathering) {
  const { events, relief } = world;
  if (!relief) return null;
  const current = squadNow(world, squad), count = strengthOf(current.force);
  const again = refill(relief, deltaTime);
  relief.wait -= deltaTime;
  const owed = relief.wait <= 0 && short >= count, at = owed && relief.charges > 0 ? where(world) : null;
  if (at) {
    relief.charges--;
    relief.paid += count;
    relief.wait = RESERVES.gap;
    dropSquad(world, current, at);
    if (!again) events.emit('squadFill', { left: relief.charges, x: at[0], y: at[1] });
  }
  if (again) events.emit('squadReady', { left: relief.charges });
  if (owed && !relief.charges && !at && !relief.out) events.emit('squadOut', { x: world.player.x, y: world.player.y });
  relief.out = owed && !relief.charges && !at;
  return at;
}
