// The mechs on their way to the player or waiting for a pilot: the one a pilot has called (its beacon, then a pickup; world.mechPending from the throw until somebody climbs in) and a reinforcement (world.respawn). Each of them
// is one of the mechs in reserve (world.reinforce, DIFFICULTY.reinforce), which costs nothing once nothing can be lost any more, nor when the last of them has gone on the last night (world.lifeline).
import { isSafe } from './outcome.js';

/** Is there another mech for a player who has lost theirs, in reserve or already on its way? */
export const hasSpare = (world) => world.reinforce > 0 || world.mechPending || world.lifeline || isSafe(world);

/** One of them sets out. Emits mechSpent {left}, unless it costs nothing. */
export function spendMech(world) {
  if (isSafe(world) || !world.reinforce) return;
  world.reinforce--;
  world.events.emit('mechSpent', { left: world.reinforce });
}

/** Every one of them is wanted at the next place the player goes to. */
export function moveMechs(world, [x, y]) {
  if (world.respawn) Object.assign(world.respawn, { x, y });
  for (const k of world.pickups) if (k.kind === 'mech') Object.assign(k, { x, y });
  for (const b of world.beacons) if (b.id === 'mechdrop') Object.assign(b, { x, y, tx: x, ty: y });
}

/** The one the pilot called is given up, wherever it is by now: another comes instead, or they may call one where they are. */
export function giveUpMech(world) {
  world.pickups = world.pickups.filter((k) => k.kind !== 'mech');
  world.beacons = world.beacons.filter((b) => b.id !== 'mechdrop');
  world.mechPending = false;
}
