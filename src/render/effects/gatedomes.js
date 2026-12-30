// The shields over the gates of the swarm's walls (world.barriers, sim/shields.js): the same dome as the player's, in the colour of embers; dim and steady while its wall's turn has not come.
import { FX } from '../../config/index.js';
import { createEnergyDome } from './energydome.js';

const S = FX.gate.dome;

/** Returns {handlers, draw(world, dt)}. */
export function createGateDomes(fx) {
  const look = createEnergyDome(fx, S.color, S.warnColor), isGate = (id) => fx.world?.barriers.some((g) => g.id === id);
  return {
    handlers: {
      shieldWear: (ev) => { if (isGate(ev.id)) look.hit(ev, ev.id); },
      shieldTouch: (ev) => { if (isGate(ev.id)) look.hit({ ...ev, amount: S.touch, left: 1 }, ev.id); },
      shieldDown: (ev) => { if (isGate(ev.id)) look.burst(ev); },
    },
    draw(w, dt) {
      look.fade(dt);
      for (const { id, shield } of w.barriers ?? []) if (shield) look.draw(shield, id, 1, shield.locked ? S.locked : S.gain);
    },
  };
}
