import * as swatch from '../../theme/materials.ts';
// The distress signal out of the canyon (sim/director/signals.ts): all the voices come from one house in the deserted village before the mother of the nests. While a nest stands their din
// hides where that is; once the last has fallen the house is marked, and whoever waits at its open front finds what has been calling. Lengths in units, times in s.
export const SIGNAL = {
  /** The house (sim/worldgen/setpieces.ts), one side of it open to within: where (shares of the arena), which way that side looks (rad), half its depth and width, height, how much the years have worn it. */
  house: { at: [0.454, 0.298], facing: 0.5, hw: 48, hh: 44, height: 90, damage: 0.35 },
  echo: { out: 31, side: -9, up: 14.5 }, // where in it the little one sits: from its middle toward the open side and along that, height over the ground
  spot: { out: 118, r: 74 }, // the circle to stand in, before the open side
  /** The calls: s after the landing, between two, and while the house is looked for. voices: how many it has learned, the last one the child's, which is all that calls in the end; reach: from how far off one hears it, clearer and clearer the nearer. */
  first: 24, every: 31, looked: 8, voices: 3, reach: 4600,
  near: 460, // from here the child's words are plain
  hold: 6, // s in the circle
  /** Who is found comes along: `after` s from then on, once it has had its say, it runs to the player for `run` s and climbs onto the machine for `climb` s. Then the night's work is done. */
  comes: { after: 7.4, run: 1.5, climb: 1.3 },
  /** Once the last nest has fallen what is left of the swarm falls too, those far from the player first: s until the first and until the last does; reach: what is rooted in the ground goes too, so near the house. */
  hush: { after: 1, over: 8, reach: 1700 },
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
