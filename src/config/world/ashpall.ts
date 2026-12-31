import * as swatch from '../../theme/materials.ts';
// The ash that lies over the canyon of the nests (map.pall): one haze from the floor of the valley up, the same that one stands in down there. Seen from the ship it covers the land,
// and looking up from below nothing of the sky comes through it. Heights in units over the floor of the valley.
export const ASHPALL = {
  callExtra: 0.5, // extra share of the time from a player's throw to the first impact or delivery
  // up to `low` it is as thick as at the ground, from there it thins out evenly until there is none at `top` (core/world/ashpall.ts): so wide that it has no edge
  low: 2500, top: 8500,
  open: 1300, // here one who falls through it is told that the land is in sight
  closed: 1700, // and here it has closed around one who rises into it

  /** This drop is the longest of all: `extra` s more of falling than on any other night (core/flight/opening.ts), from as much higher up. */
  fall: { extra: 3 },

  /** What is heard on the way down; the drop waits for none of it. look: radians the seat looks down as it hangs at the ship; say: what is said when (events, s after the start) */
  descent: { look: -0.52, say: [['ashVoice', 1.5], ['ashBeacons', 5]] },

  /**
   * What an eye over it sees of it (render/sky/ashpall.ts): the haze's own colour in soft billows. reach: units, rim: by how much of the way up to the eye's height it is lifted out there; rings × spokes of its mesh; level: height at which it is drawn, billow: height of its
   * swells; scale: size of the largest, drift: units/s; relief: how much paler and darker than the haze they are; far: distance in which they melt into it; from: so high over `level` the eye
   * sees none of them, and all from there on: before it comes near them there is only haze. lamp: the light of the ship that
   * searches it: how far ahead of the start, radius, how far around that it wanders, rad/s of its two swings, brightness, colour.
   */
  sea: {
    reach: 320000, rim: 0.36, rings: 46, spokes: 96, level: 4300, billow: 900, scale: 9200, drift: [110, 45], relief: 0.5, far: 60000, from: [1200, 6000],
    lamp: { ahead: 9500, r: 1700, wander: 3600, rate: [0.31, 0.47], gain: 0.14, color: swatch.sand941 },
  },
  murk: { share: 0.85, from: [400, 900] }, // of the glow along the horizon, so much is lost to an eye in the ash that is higher up than the walls (heights at which that comes in)
  city: 26000, // the city, its glow and the land around it are lost to an eye in the ash as if they stood so far off

  /** The sky seen from below: tone: × the haze at the horizon; moon: what is left of it, a pale spot; scatter: and of its light in the haze high up; smear: how uneven it is. */
  under: { tone: 1.15, moon: 0.05, scatter: 0.3, smear: 0.4, scale: 1.6, drift: 0.006 },
  /**
   * The ship seen through all of it: only a large shadow, and its lamp a soft light. Both come and go as thicker and thinner ash drifts by: shadow, lamp: [least, most] of either; time: s in which that changes;
   * spread: × the size of the lamp's light; beams: what its beams have of that.
   */
  ship: { shadow: [0.02, 0.065], lamp: [0.01, 0.06], beams: 0.8, time: 7, spread: 7 },
};
