// 등대 high over the map, as the ground hears it: its guns, what it lets go, the aircraft that leave it.
import { norm } from '../../core/math.js';
import { shipOver } from '../../core/ship.js';

/**
 * @param {{E: object, S: object, at: Function}} ctx engine, SOUND and the voices of the strikes
 */
export function createShipSounds({ E, S, at }) {
  const K = S.strikes.ship;
  let ship = shipOver({ w: 0, h: 0 }); // the current map's own from the first update on

  /** Calls play(x, y, h) with a place in the ship's direction, near enough to be heard from anywhere on the map. */
  function aloft(play) {
    const dx = ship.x - E.L.x, dy = ship.z - E.L.y, k = K.far / Math.hypot(dx, dy, ship.y);
    play(E.L.x + dx * k, E.L.y + dy * k, ship.y * k);
  }

  return {
    /** Every frame. */
    follow(world) { ship = shipOver(world.arena); },

    /** Where the ship is. */
    place: () => ship,

    /** The muted thump of the ship's guns, or softer, of something let go. */
    thump(gain, rate = 1) {
      aloft((x, y, h) => {
        const v = at(x, y, 'sky', 2, 1.4, { h, lag: true, lagMax: K.lagMax, wet: 1.4, occlusion: false, yields: true });
        if (!v) return;
        E.sample(v, 'subThump', v.t, { gain, rate });
        E.sample(v, 'blastBody', v.t, { gain: gain * K.body, rate: rate * 0.5 });
      });
    },

    /** Aircraft leaving the ship, heard for `wait` s. */
    takeOff(wait) {
      aloft((x, y, h) => {
        const v = at(x, y, 'sky', 3, wait + 1, { h, occlusion: false });
        if (v) E.sample(v, 'jetRoar', v.t, { gain: K.launch, rate: 0.8, dur: wait + 0.8, fadeIn: 0.15, fadeOut: 0.8 });
      });
    },

    /** The point a falling thing is heard from: its impact at (x, y), moved toward the ship it comes from. */
    falling(x, y) {
      const [nx, ny] = norm(ship.x - x, ship.z - y);
      return [x + nx * K.lean, y + ny * K.lean];
    },
  };
}
