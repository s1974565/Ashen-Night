// The light of the flying escorts (sim/wing.js) between the ship and the player: the glow under the duct and the way behind it, which show
// through fog. Around the player only their lamps are left.
import { FX, STRIKE_RULES } from '../../config/index.js';
import { escortAt, shipOver } from '../../core/ship.js';
import { colorOf } from './combat.js';

const T = FX.strike.escort, { arrive: ARRIVE } = STRIKE_RULES.wing;
const now = {}, a = {}, b = {}; // scratch points on a way

/** How bright its way is: fades as it reaches its slot and grows as it leaves. */
const lit = (c) => (c.phase === 'arrive' ? Math.min(1, (ARRIVE - c.t) / T.fade) : c.phase === 'leave' ? Math.min(1, c.t / T.fade) : 0);

export function createEscorts({ tracers }, fromShip) {
  function drawTrail(ship, c, color) {
    const k = lit(c);
    if (k <= 0 || !escortAt(ship, c, now)) return;
    tracers.glow(now.x, now.y, now.z, fromShip.wide(T.glow, now, T.least), color, T.gain * k);
    escortAt(ship, c, a);
    for (let i = 1; i <= T.segments; i++) {
      if (c.t < (T.seconds * i) / T.segments || !escortAt(ship, c, b, (T.seconds * i) / T.segments)) break;
      const near = 1 - (i - 1) / T.segments, far = 1 - i / T.segments;
      tracers.add(b.x, b.y, b.z, a.x, a.y, a.z, fromShip.wide(T.width, a, T.least), color, T.gain * k * near ** 2, (far / near) ** 2);
      Object.assign(a, b);
    }
  }

  return {
    draw(world) {
      if (!world.wings.length) return;
      const ship = shipOver(world.arena), color = colorOf('wing');
      for (const wing of world.wings) for (const c of wing.craft) drawTrail(ship, c, color);
    },
  };
}
