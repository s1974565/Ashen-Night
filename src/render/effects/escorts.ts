// The light of the flying escorts (sim/wing.ts) between the ship and the player: the glow under the duct and the way behind it, which show
// through fog. Around the player only their lamps are left.
import type { Motion } from '../../core/curve.ts';
import type { World, Craft } from '../../sim/types.ts';
import type { Toolkit, Color } from './toolkit.ts';
import type { FromShip } from './fromship.ts';
import { FX, STRIKE_RULES } from '../../config/index.ts';
import { escortAt } from '../../core/flight/ship.ts';
import { colorOf } from './combat.ts';

const escortLook = FX.strike.escort, { arrive: ARRIVE } = STRIKE_RULES.wing;
type FlightPoint = Motion;
const now = {} as FlightPoint, motion = {} as FlightPoint, velocity = {} as FlightPoint; // scratch points on a way

/** How bright its way is: fades as it reaches its slot and grows as it leaves. */
const lit = (craft: Craft) => (craft.phase === 'arrive' ? Math.min(1, (ARRIVE - craft.t) / escortLook.fade) : craft.phase === 'leave' ? Math.min(1, craft.t / escortLook.fade) : 0);

export function createEscorts({ tracers }: Toolkit, fromShip: FromShip) {
  function drawTrail(ship: World['ship'], craft: Craft, color: Color) {
    const gain = lit(craft);
    if (gain <= 0 || !escortAt(ship, craft, now)) return;
    tracers.glow(now.x, now.y, now.z, fromShip.wide(escortLook.glow, now, escortLook.least), color, escortLook.gain * gain);
    escortAt(ship, craft, motion);
    for (let index = 1; index <= escortLook.segments; index++) {
      if (craft.t < (escortLook.seconds * index) / escortLook.segments || !escortAt(ship, craft, velocity, (escortLook.seconds * index) / escortLook.segments)) break;
      const near = 1 - (index - 1) / escortLook.segments, far = 1 - index / escortLook.segments;
      tracers.add(
        velocity.x, velocity.y, velocity.z, motion.x, motion.y, motion.z,
        fromShip.wide(escortLook.width, motion, escortLook.least), color, escortLook.gain * gain * near ** 2,
        (far / near) ** 2
      );
      Object.assign(motion, velocity);
    }
  }

  return {
    draw(world: World) {
      if (!world.wings.length) return;
      const { ship } = world, color = colorOf('wing');
      for (const wing of world.wings) for (const craft of wing.craft) drawTrail(ship, craft, color);
    },
  };
}
