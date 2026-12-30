// The two triggers of the player, main gun and rockets. A held one fires as often as its weapon can. A click counts for a moment (PLAYER.click), so that one that comes just before
// the weapon is ready, or before the feet are down, is not lost; it is good for one shot or salvo.
import { PLAYER } from '../../config/index.js';
import { fire, loaded, queueSalvo } from './guns.js';

/** The left button belongs to a beacon in the hand, and for a moment to the click that threw it (`call.spentT`). */
const isTrigger = ({ call }) => !call.ready && call.spentT <= 0;

/** Takes note of this step's clicks, also while nothing can be fired. */
export function rememberClicks(world, p, input, dt) {
  p.gunAsk = input.firePressed && isTrigger(world) ? PLAYER.click : Math.max(0, p.gunAsk - dt);
  p.rocketAsk = input.altPressed ? PLAYER.click : Math.max(0, p.rocketAsk - dt);
}

export function pullTriggers(world, p, k, input) {
  if (isTrigger(world) && (input.fire || p.gunAsk > 0) && p.fireCd <= 0 && loaded(p)) {
    p.gunAsk = 0;
    fire(world, p, k, input);
  }
  if (!world.call.ready && (input.alt || p.rocketAsk > 0) && p.mode === 'mech' && p.rocketCd <= 0) {
    p.rocketAsk = 0;
    queueSalvo(world, p, k, input);
  }
}
