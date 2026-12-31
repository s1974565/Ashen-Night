import { canyonAt } from './canyon.ts';
import * as swatch from '../../theme/materials.ts';
// The swarm masks the distress signal until the canyon is clear. Lengths in world units, times in seconds.
export const SIGNAL = {
  /** The house (sim/worldgen/setpieces.ts), one side of it open to within: where (shares of the arena), which way that side looks (rad), half its depth and width, height, how much the years have worn it. */
  house: { at: canyonAt(2270, 2490), facing: 0.5, hw: 48, hh: 44, height: 90, damage: 0.35 },
  echo: { out: 31, side: -9, up: 14.5 }, // where in it the little one sits: from its middle toward the open side and along that, height over the ground
  spot: { out: 118, r: 74 }, // the circle to stand in, before the open side
  /** The calls: s after the landing, between two, and while the house is looked for. voices: how many it has learned, the last one the child's, which is all that calls in the end; reach: from how far off one hears it, clearer and clearer the nearer. */
  first: 24, every: 31, looked: 8, voices: 3, reach: 4600,
  near: 460, // from here the child's words are plain
  hold: 4,
  /** Echo starts running during Sol's final answer in signalFound, then climbs aboard. Times in seconds. */
  comes: { after: 28, run: 1.5, climb: 1.3 },
};

/**
 * Echo as it is seen in the house and on its way to the player (render/props/echo.ts). span: how wide with its legs (10 units: a metre); tint: of its light. The light blinks for `words` s with every call, and `says` s after it has been found, when
 * it speaks for itself; rate: how fast, rest: how bright between them; lamp: height over it, brightness and reach of its light, under `dark` its eyes are out. gait: as it runs, how high it hops (× span), how far it rolls (rad), how often a second; leap: share of the way in which it is down from its seat.
 * look: once it is found the view goes to it by itself (render/camera.ts): s until it is there, how long it stays, s back (it is off before Echo is there), and how many units high the picture is there. The aim stays where it was.
 */
export const ECHO = {
  span: 3.1, tint: swatch.iris862, words: 3.2, says: 4.2, rate: 9, rest: 0.22,
  lamp: { up: 11.6, gain: 0.36, distance: 0.6, dark: 0.12 },
  gait: { hop: 0.12, roll: 0.14, rate: 9, leap: 0.22 },
  look: { to: 1.3, stay: 6.9, back: 0.9, high: 8.8 },
};
