// What the ship sends down with the player by itself (mission.landing, config LANDING): a squad and two guns. None of it touches the player's own strikes.
// world.landed: whether it is on its way or there. Events: squadSent {x, y}.
import { launchStrike } from '../calls.js';

/** Once, a moment after the player has set foot on the ground. */
export function land(world) {
  const { mission: { landing: L }, player: { x, y } } = world;
  if (!L || world.landed || world.time < L.after) return;
  world.landed = true;
  launchStrike(world, 'squad', x, y, 0, -1);
  for (const [bx, by] of L.guns) launchStrike(world, 'sentry', x + bx, y - by, 0, -1, { guns: ['gun'] });
  world.events.emit('squadSent', { x, y });
}
