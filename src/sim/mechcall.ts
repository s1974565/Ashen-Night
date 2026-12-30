import type { World } from './types.ts';
// The mechs on their way to the player or waiting for a pilot: the one a pilot has called (its beacon, then a pickup; world.mechPending from the throw until somebody climbs in) and a reinforcement (world.respawn). Each of them
// is one of the mechs in reserve (world.reinforce, DIFFICULTY.reinforce), which costs nothing once nothing can be lost any more, nor when the last of them has gone on the last night (world.lifeline).
import { isSafe } from './outcome.ts';

/** Is there another mech for a player who has lost theirs, in reserve or already on its way? */
export const hasSpare = (world: World) => world.reinforce > 0 || world.mechPending || world.lifeline || isSafe(world);

/** One of them sets out. Emits mechSpent {left}, unless it costs nothing. */
export function spendMech(world: World) {
  if (isSafe(world) || !world.reinforce) return;
  world.reinforce--;
  world.events.emit('mechSpent', { left: world.reinforce });
}

/** Every one of them is wanted at the next place the player goes to. */
export function moveMechs(world: World, [worldX, worldY]: readonly number[]) {
  if (world.respawn) Object.assign(world.respawn, { x: worldX, y: worldY });
  for (const station of world.pickups) if (station.kind === 'mech') Object.assign(station, { x: worldX, y: worldY });
  for (const beacon of world.beacons) if (beacon.id === 'mechdrop') Object.assign(beacon, { x: worldX, y: worldY, tx: worldX, ty: worldY });
}

/** The one the pilot called is given up, wherever it is by now: another comes instead, or they may call one where they are. */
export function giveUpMech(world: World) {
  if (world.call.ready === 'mechdrop') world.call.ready = null;
  world.pickups = world.pickups.filter((station) => station.kind !== 'mech');
  world.beacons = world.beacons.filter((beacon) => beacon.id !== 'mechdrop');
  world.mechPending = false;
}
