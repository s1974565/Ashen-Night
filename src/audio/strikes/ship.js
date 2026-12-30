// 등대 high over the map, as the ground hears it: its guns, what it lets go, the aircraft that leave it.
import { norm } from '../../core/math.js';
import { shipOver } from '../../core/ship.js';
import { playScore } from '../playback.js';

/** A place {x, y, h} in the ship's direction, `far` away: near enough to be heard from anywhere on the map. */
export function towardShip({ E, S }, ship, far = S.strikes.ship.far) {
  const dx = ship.x - E.L.x, dy = ship.z - E.L.y, k = far / Math.hypot(dx, dy, ship.y);
  return { x: E.L.x + dx * k, y: E.L.y + dy * k, h: ship.y * k };
}

/**
 * @param {{E: object, S: object, at: Function}} ctx engine, SOUND and the voices of the strikes
 */
export function createShipSounds({ E, S, at }) {
  const K = S.strikes.ship;
  let ship = shipOver({ w: 0, h: 0 }); // the current map's own from the first update on

  function aloft(play) {
    const { x, y, h } = towardShip({ E, S }, ship);
    play(x, y, h);
  }

  /** What the ship itself does on its way to another place, from where it is. */
  const jumping = (score) => aloft((x, y, h) => playScore(E, at(x, y, 'sky', 6, 4, { h, wet: 1.5, occlusion: false }), score, { vary: 0 }));

  return {
    on: {
      shipLeaps: () => jumping(K.leap),
      shipComes: () => jumping(K.arrive),
    },

    /** Every frame. */
    follow(world) { ({ ship } = world); },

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
