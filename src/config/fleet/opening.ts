import * as pigment from '../../theme/effects.ts';
// The drop that opens every mission: the player's machine rides a landing platform down from 등대, high over the clouds, seen from its own seat. It is the time in which
// one looks around and sees what is to be held, so it is as long every night, and nothing hurries it. Units and seconds as in the simulation; the path itself is
// core/flight/opening.ts.
export const OPENING = {
  // hanging at the ship's belly, falling at a steady speed once it has gathered way (`gather`), braking on the platform's engines, standing until the clamps let go
  hold: 2.4, gather: 2.2, fall: 14.4, brake: 2.8, clamps: 1.5,
  height: 13500, // over the start, where the ship lets go of it
  touch: 26, // units/s it still has when it stands

  // where it comes down: nothing within `room`, ground no more than `level` apart anywhere on a circle of `foot`, no gun and nobody of the player's side within `apart`, nobody else within `people`, nothing overhead or lying
  // about under it (CLEAR_SKY), so far off the `road` of a convoy and from its `column` as it stands there, on the same side of every door as the start; looked for in steps, that far around the start
  site: { room: 96, foot: 108, level: 22, apart: 135, people: 210, road: 190, column: 480, step: 24, reach: 720 },
  // whoever waits within `sees` of it turns to look as it comes; those within `back` step away from it for so many s as it stands
  watched: { sees: 620, back: 330, time: 0.7 },

  // How far down the seat looks by itself (radians), always toward where the swarm comes from; the player turns the head from there as they like. calm: while it hangs;
  // down: on the way, within `over` s; for the landing it levels out, from so many s before the brake to so many s after it began
  view: { calm: -0.16, over: 3.6, down: -1.2, level: [2.6, 1.5] },
  // It falls upright, on an open frame. Whoever looks down so far (radians: from, to) leans out over the feet by `reach` units, to see the land between the beams and past the rim; not
  // near the ground (heights: from, to)
  lean: { reach: 38, look: [0.36, 0.95], high: [250, 1800] },

  // The clouds of a night (render/sky/clouddeck.ts): height over the start, half their thickness. All hang over the roofs of the capital (at most the Lantern's tip, 1085 m, reaches up to them), or
  // they would hide it from the field. The drop meets one heap of fair weather or none, as it happens; what it rains from is a closed cover that hangs `low`er, in weather of these `kinds`: that it goes through
  clouds: { at: 11000, half: 420, low: { at: 10300, kinds: ['rain', 'storm'] } },
  words: 1.6, // s after the clouds at which somebody may say something ('dropView')

  // the ship over the release point: the bay it hangs from, how far under it, hull clarity this close; light: how much more the ground lights its belly there; climb: units/s²
  // ahead and up at which it gathers way from the release on, up to `most` units/s
  berth: { bay: 1, gap: 230, clarity: 0.97, light: 3.5, climb: [30, 26], most: 160 },
  // From there to its place outside the arena it jumps, too far to sail. Seconds: `wait` after the landing, its engines glowing brighter; `go`:
  // off along its keel, drawn out into a streak; `gone`; `come`: in behind its place the same way; `settle`: the last `glide` units, slower and
  // slower. reach: how far it is off when it can't be seen any more; stretch: how many times as long it looks by then.
  // trail: the streak it leaves [half width, brightness], fading over `fade` s; flare: size of the glow at its engines
  jump: { wait: 1.1, go: 0.5, gone: 0.45, come: 0.6, settle: 4, glide: 900, reach: 26000, stretch: 2.2, trail: [150, 1.1], fade: 0.45, flare: 620, color: pigment.blue813 },

  fov: 6, // degrees wider at full speed
  sight: [1.15, 9000], // it sees at least this many times as far as it is high, and so much farther
  shake: 0.3, // at full thrust (as trauma²), up and down and to the sides: nothing turns; the jolts are in RENDER.camera.shake
  follow: 8, // 1/s the drawn fall is pulled toward the simulation's steps
  knees: 0.16, // seconds until the legs are bent deepest, for a landing at `sink` units/s
  sink: 150,
  // streaks of air: box around the eye [wide, high], none closer than `near`, seconds of blur, brightness at `full` units/s, none below share `from`
  wind: { lines: 48, box: [420, 320], near: 60, blur: 0.03, width: 0.3, gain: 0.2, full: 950, from: 0.12, color: pigment.slate834 },
  thrust: { rise: 0.35 }, // s until the platform's engines burn at full (what they look like: FX.platform)
  landing: { step: 5 }, // as hard as so many footsteps
};

/**
 * The landing platform under every machine that comes from the ship: one that is dropped has no engines strong enough to stop itself. deck: height one stands at;
 * flat: half its width up there; ramp: how far out from the middle its flaps reach the ground; most: how many stay on the field; fresh: s its engines take to cool;
 * a machine that comes in the middle of a fight brakes in the last `brake` s of its fall, from so many units up, is first seen at `height`, and slants in from the ship by `behind` × its height.
 */
export const PLATFORM = { deck: 11, flat: 58, ramp: 108, most: 5, fresh: 9, fight: { brake: 0.9, from: 1500, height: 5200, behind: 0.3 } };

/** What is no obstacle on the ground and yet in the way of whatever comes down there or goes up (sim/clearsky.ts). over: decor that stands overhead; flat: what one may set down on; thing: how far the rest reaches from its middle; called: room that a platform or a carrier called into the fight has at least. */
export const CLEAR_SKY = {
  over: ['catenary', 'cable', 'powerpole', 'floodmast'],
  flat: ['grass', 'puddle', 'rubble', 'debris', 'trash', 'crop', 'flowers', 'stump', 'skeleton', 'tire', 'reeds', 'log', 'bed', 'egg', 'resin', 'root', 'husk', 'boards', 'platform'],
  thing: 24, called: 125,
};
