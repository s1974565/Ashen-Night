import * as pigment from '../../theme/effects.ts';
import type { Tuning } from '../records.ts';
// The ark: the city that left twelve years ago and comes back on the last night. Ark space: units of `scale` sim units (19 m), +X the bow, +Y up, the origin in the
// middle of its keel. Two keels full of hangars under one back; the gap between them is the barrel of its one gun, open between the prows.
import { ARMADA } from '../missions/finale.ts';
import { SHIP } from './ship.ts';

export const ARK = {
  scale: 190,
  length: 2800,
  /**
   * Where it stands: high over the field and the edge of the city, clear of the towers from wherever one looks (the tallest is about 14 degrees up; its stern stays above 20). bow: the middle between
   * its prows as it comes in, over the town, from the middle of the arena; the hull lies behind that, `ahead` units from its middle to there. yaw as of the ships (half a turn over 2: north), pitch: how far the bow hangs down.
   */
  place: { bow: [30000, 105000, 3000], ahead: 1400 * 190, yaw: Math.PI / 2 + 0.2, pitch: 0.228 },
  /**
   * It jumps in as the ships do, in its own size: within `time` s from `reach` units behind its place, `stretch` times as long at first; its hull and lamps show between `shows` s, its windows wake between
   * `wake` s and are `dark` until then. Then it creeps ahead, `glide` units over `over` s, slower and slower: its bow comes into the sky over the plain and stops there. sway: [radians, s] of its bow.
   * cast: the light of its jump over the field, `gain` times the moon's: s in which it flares up, between which it dies away; it sets out `behind` units behind its lamp and has caught up `over` s later. shot: the same with the flash of its gun.
   */
  way: {
    jump: {
      time: 1.4, reach: 900000, stretch: 2.2, shows: [0.15, 0.75], trail: [2600, 1.5, 1.6], flare: 26000,
      glow: [52000, 2.1]
    }, dark: 0.12, wake: [1, 7], sway: [0.012, 47], glide: 63000, over: 130,
    cast: { color: pigment.denim904, gain: 4.5, shot: 4, rise: 0.12, gone: [1.1, 3.4], behind: 620000, over: 2.6 },
  },
  // the rows of hangars along the keels, in ark space: n mouths on either side from x to x, at y and z (from, to); out: they open to the outside (1) or into the gap between the keels (-1)
  bays: [
    { from: 896, to: -14, n: 8, y: [-108, -127], z: [325, 340], out: 1 }, { from: -154, to: -1061, n: 8, y: [-131, -120], z: [334, 308], out: 1 },
    { from: 824, to: 5, n: 9, y: [-96, -113], z: [187, 196], out: -1 }, { from: -168, to: -1056, n: 9, y: [-116, -106], z: [192, 177], out: -1 },
  ],
  /**
   * The barrel that stands out between the prows, in ark space: so far ahead of them, half its width where it begins and at its mouth, its ribs, and share of the charging that they take to light up one after another. It is laid on what it
   * fires at: about `pivot` ([x, y], between the prows), up to `turn` to either side and `dip` down (radians) before it would touch them, from the first to the second of `lays` (s before the shot).
   */
  barrel: { ahead: 130, wide: [50, 42], ribs: 7, share: 0.28, pivot: [1200, -32], turn: 0.5, dip: 0.4, lays: [9, 4] },
  look: {
    far: 0.88,
    palette: {
      hull: pigment.steel439, plate: pigment.gray538, dark: pigment.slate237, deck: pigment.steel337, white: pigment.stone668, bone: pigment.stone576, rust: pigment.brick404, ochre: pigment.sand515, teal: pigment.sea467, red: pigment.flame451, steel: pigment.steel584,
      lamp: pigment.sand958, line: pigment.sand923, bay: pigment.orange827, drive: pigment.blue751, gun: pigment.denim912,
    },
    gain: { lamp: 5, line: 1.2, bay: 1.7, drive: 1.6, gun: 1 },
    light: { key: 0.5, sky: 1.05, ground: 1.2, fill: SHIP.look.light.fill, street: 0.5, cloud: 0.8, lamp: 2.6, lampReach: 420, rim: 0.08 },
    windows: { warm: pigment.amber884, cool: pigment.denim908, gain: 1.15 },
    clarity: { most: 0.93, reach: 4600 },
    // thin cloud between the field and the ark: height of the layer over the ground, size of its clouds, drift (units a second), share of the sky it covers, how much it hides at most
    clouds: { height: 40000, size: 30000, drift: 520, from: 0.4, soft: 0.34, most: 0.6 },
    beam: { period: 60, tilt: 0.12, length: 2600, radius: [34, 300], gain: 0.07 },
    beacons: SHIP.look.beacons,
    charge: { time: 3.6, dim: 0.85 }, // s before a shot at which light starts to run along the keels to the bow; dim: how far the lamp goes down meanwhile
  },
  // the lights that stream out of its hangars at the event `launch`: each hangar sends `each` over `over` s; time: s on their way down behind the field, `south` of its middle, where the wing comes from; out: units/s off the hull at first, speed, height, spread there;
  // next: s from one that leaves later to the next, with one that comes home each time; tail: s of the way that glow behind them, least: half width in radians
  stream: {
    each: 4, over: 2.6, next: 1.7, time: 5.2, out: 9000, speed: 9000, south: 30000, height: 9000, spread: 6000,
    tail: 0.07, least: 0.0019, gain: 1.9, color: pigment.denim838, warm: pigment.amber904
  },
  /**
   * Its one shot (events arkShot and the blast 'ark', render/effects/arkgun.ts and arkblast.ts): the light that goes out over the horizon, a flash that turns the night to day, a dome of fire that rises into a cap on a pillar and
   * stands there for a long time, the clouds torn open in a ring, and a front that runs over the plain and past the player. Lengths as shares of its radius, times in s.
   */
  shot: {
    color: pigment.slate935,
    // before the mouth of the barrel light gathers in a ball (gather)
    gather: { size: 24000, gain: 2.3 }, muzzle: { size: 34000, gain: 2, life: 1.3 },
    /**
     * The beam, as thick as the mouth of the barrel. far: units from the eye to its end on the horizon: the nearer, the thicker it is there; it runs there in `cross` s, stands for `hold` s, `swell` thicker in the end, and dies within some `fade` s; core, sheath, halo: × half the mouth (only the inner half of a streak is bright through and through); strikes: the glow where it ends;
     * wake: the air it leaves glowing behind it, `spreads` wider as it goes, as thick at first; rings: of air, square to it `at` these shares of its way, `size` wide in the end; light: that it throws over the land and the sky from share `at` of it, as a flash of `quick` s of which `rest` stays, so that the beam stands out against them.
     */
    beam: {
      far: 200000, cross: 0.12, hold: 1.5, fade: 0.4, swell: 0.25, core: { wide: 2, gain: 1.7 }, sheath: { wide: 2.5, gain: 1.1 }, halo: { wide: 5, gain: 0.12 }, strikes: { size: 30000, gain: 1.2 },
      wake: { color: pigment.blue748, life: 6, wide: 2.2, spreads: 1.2, gain: 0.5 }, rings: { at: [0.05, 0.12, 0.2, 0.3, 0.42, 0.56], size: 30000, width: 620, gain: 0.9, life: 2.4, sides: 28 },
      light: { at: 0.25, light: 1.6, sky: 0.5, quick: 0.12, rest: 0.35 },
    },
    max: 4, // blasts that can be there at once
    reach: [6000, 12500], // units from the eye up to which nothing of it is drawn nearer than it is, and where the farthest comes to lie
    puffs: { low: 150, medium: 230, high: 320 }, share: { cap: 0.36, stem: 0.22, clouds: 0.26 }, ring: { height: 0.62 }, // the rest rolls outward over the ground; ring: how high the torn clouds lie
    pace: 0.62, // how fast its fire and its cloud move, × what a blast that one can walk around does: it is kilometres wide
    life: 95, fade: 50, glows: 0.07, // it stands until `fade` and is gone after `life`; glows: how fast (per s of its own pace) the fire dies that lights the cloud from below
    flash: { light: 2.4, sky: 1.5, rise: 0.05, quick: 0.55, slow: 4, rest: 0.4 }, // of the land and the clouds; quick, slow: how fast most of it and the `rest` go
    glare: { size: 2.2, gain: 1.4, life: 0.8 }, light: { color: pigment.orange804, level: 3.4, reach: 1.6, life: 7 }, after: { color: pigment.flame725, size: 2.6, gain: 0.5, life: 60 }, // light: reach × `reach`; after: what goes on shining there
    front: {
      speed: ARMADA.ark.front, reach: 3.4, height: [0.1, 0.035], hot: pigment.orange777, dust: pigment.sand768, segments: 128,
      near: [60, 420], shake: 0.95, gust: 900, shell: { color: pigment.iris931, gain: 0.55, life: 3.2 }
    }, // height at first and in the end; near: fades out where it would fill the eye; shell: the dome of pressed air over it
    smoke: pigment.clay387, lit: pigment.clay718, fire: [pigment.sand966, pigment.amber816, pigment.flame629, pigment.flame314],
  },
} satisfies Tuning;
