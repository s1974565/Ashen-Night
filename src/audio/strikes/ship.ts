// 등대 high over the map, as the ground hears it: its guns, what it lets go, the aircraft that leave it.
import type { Score, Placed, SoundContext } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { World } from '../../sim/types.ts';
import { norm } from '../../core/math.ts';
import { shipOver } from '../../core/flight/ship.ts';
import { playScore } from '../playback.ts';

/** A place {x, y, h} in the ship's direction, `far` away: near enough to be heard from anywhere on the map. */
export function towardShip({ E: engine, S: sound }: SoundContext, ship: Point & { z: number }, far: number = sound.strikes.ship.far) {
  const dx = ship.x - engine.L.x, dy = ship.z - engine.L.y, factor = far / Math.hypot(dx, dy, ship.y);
  return { x: engine.L.x + dx * factor, y: engine.L.y + dy * factor, h: ship.y * factor };
}

export function createShipSounds({ E: engine, S: sound, at }: SoundContext & { at: Placed }) {
  const shipSettings = sound.strikes.ship;
  let ship = shipOver({ w: 0, h: 0 }); // the current map's own from the first update on

  function aloft(play: (x: number, y: number, height: number) => void) {
    const { x, y, h: height } = towardShip({ E: engine, S: sound }, ship);
    play(x, y, height);
  }

  /** What the ship itself does on its way to another place, from where it is. */
  const jumping = (score: Score) => aloft((x, y, height) => playScore(engine, at(x, y, 'sky', 6, 4, { h: height, wet: 1.5, occlusion: false }), score, { vary: 0 }));

  return {
    on: {
      shipLeaps: () => jumping(shipSettings.leap),
      shipComes: () => jumping(shipSettings.arrive),
    },

    /** Every frame. */
    follow(world: World) { ({ ship } = world); },

    /** Where the ship is. */
    place: () => ship,

    /** The muted thump of the ship's guns, or softer, of something let go. */
    thump(gain: number, rate = 1) {
      aloft((x, y, height) => {
        const voice = at(x, y, 'sky', 2, 1.4, { h: height, lag: true, lagMax: shipSettings.lagMax, wet: 1.4, occlusion: false, yields: true });
        if (!voice) return;
        engine.sample(voice, 'subThump', voice.t, { gain, rate });
        engine.sample(voice, 'blastBody', voice.t, { gain: gain * shipSettings.body, rate: rate * 0.5 });
      });
    },

    /** Aircraft leaving the ship, heard for `wait` s. */
    takeOff(wait: number) {
      aloft((x, y, height) => {
        const voice = at(x, y, 'sky', 3, wait + 1, { h: height, occlusion: false });
        if (voice) engine.sample(voice, 'jetRoar', voice.t, { gain: shipSettings.launch, rate: 0.8, dur: wait + 0.8, fadeIn: 0.15, fadeOut: 0.8 });
      });
    },

    /** The point a falling thing is heard from: its impact at (x, y), moved toward the ship it comes from. */
    falling(x: number, y: number): [number, number] {
      const [nx, ny] = norm(ship.x - x, ship.z - y);
      return [x + nx * shipSettings.lean, y + ny * shipSettings.lean];
    },
  };
}
