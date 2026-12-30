// The fleet that comes to help on the last night (world.fleet): two more ships of the kind of 등대, each a design with the same keys as SHIP, and
// the planes of the ark. Only looks and ways: what they hit is decided by the simulation. Units as in config/fleet/ship.ts.
import * as pigment from '../../theme/effects.ts';
import { SHIP } from './ship.ts';

const { guns, look } = SHIP;
/** Guns of a design, all on the line of its keel as on our own ship: three twins on either side of the rail gun at x, `y` below the keel. rest: ahead and down. */
const gunsAt = (x: number, y: number) => ({
  ...guns, mounts: [-186, -124, -62, 184, 246, 308].map((dx) => [x + dx, y, 0]), rail: { ...guns.rail, mount: [x, y - 6, 0] }, rest: [Math.PI / 2, 0.25],
});

export const FLEET = {
  /**
   * The ships 1 and 2 of the events (0 is our own). hull: a file of render/models/ships; beside: so far to the right of our own ship they end up, level with it (core/flight/fleet.ts).
   * phase: of a turn their lamp is ahead of ours.
   */
  ships: [
    {
      hull: 'fortress', phase: 0.31, beside: 19000,
      ends: { bow: 1238, stern: -900, engines: -900 },
      ports: { bays: Array.from({ length: 4 }, (_, index) => [-190 - index * 84, -178, 0]), hangar: [[-640, -12, 250]], lamp: [[-470, 600, 0]] },
      guns: gunsAt(165, -181),
      look: {
        ...look, palette: { ...look.palette, hull: pigment.steel438, plate: pigment.steel548, dark: pigment.slate241, white: pigment.stone724, red: pigment.flame479, steel: pigment.steel584 },
        washes: [[330, -260, -190, 180], [-160, -260, -200, 180], [700, -80, -330, 190], [-560, 60, -380, 190]],
      },
    },
    {
      hull: 'bearer', phase: 0.62, beside: -19000,
      ends: { bow: 1040, stern: -900, engines: -840 },
      ports: { bays: Array.from({ length: 4 }, (_, index) => [-230 - index * 80, -112, 0]), hangar: [[-640, -30, 226]], lamp: [[-20, 430, 0]] },
      guns: gunsAt(250, -88),
      look: {
        ...look, palette: { ...look.palette, hull: pigment.slate444, plate: pigment.steel566, dark: pigment.slate250, white: pigment.moss755, red: pigment.flame487, steel: pigment.slate603 },
        washes: [[300, -190, 330, 160], [-300, -210, 200, 170], [-420, 330, 130, 190], [760, -60, 300, 130]],
      },
    },
  ],
  /**
   * How they come (core/flight/fleet.ts): each jumps in at one of `jumps` (s after the ark shows), and from the beacon on goes ahead for `time` s, of which it takes `ease` to gather way and as long to lose it.
   * engines: how hard they work on the way. turn: s after the beacon at which our own ship begins to turn its bow the way theirs point, and how long that takes it.
   */
  way: { jumps: [1.5, 2.1], time: 34, ease: 9, engines: 0.55, turn: [3, 30] },

  /**
   * The planes of the ark (core/flight/fleetplanes.ts). fly: they come in `from` units above their lane and are down on it after share `down` of the time until their first bomb; away: s until a single one is out of sight, climbing at
   * `climb` units/s²; shows: s in which one comes out of the haze and goes into it. turn: how the wing breaks up `after` its last bomb, the two beside the leader first, the next `each` s later: a turn of this radius through `angle` rad, climbing, while the leader
   * pulls up at `lead` units/s², and out of sight `away` s after the first began it.
   */
  planes: {
    fly: { from: 2400, down: 0.8, away: 5, climb: 260, shows: 0.7 },
    turn: { after: 0.1, each: 0.16, radius: 2300, angle: 2, climb: 1000, lead: 1900, away: 7.5 },
    most: 64, // of them at once, at the most
    scale: 1.25, // of the model below, which is 20 m long at 0.78
    bank: { half: 900, most: 1.25 }, // units/s² across at which one lies on its side by 45 degrees, most: radians
    // where on the model (render/models/gunship.ts) the muzzles, the front of the rockets, the mouths of the engines and the lamp are, beside the middle on both sides; brightness of its lights
    model: { gun: [128, -24, 5], rockets: [24, -8, 58], engines: [-62, 13, 92], lamp: [-134, 74, 0], gain: { line: 1.4, lamp: 2.5, drive: 2.2, muzzle: 0.4 } },
    // follow: 1/s at which it rolls into a turn; flame: s of its way that the engines glow behind it, with width, glow, brightness; tip: place of the position lights,
    // size, blinks per second; lampSize: glow of the lamp; self: share of its paint that shows without any light on it; least: smallest half width of all of it in radians
    light: {
      roughness: 0.55, metalness: 0.35, follow: 7, drive: pigment.blue806, lamp: pigment.sand958, nav: [pigment.red674, pigment.green890],
      flame: 0.055, width: 7, glow: 13, gain: 1.5, tip: [-20, 16, 108], size: 5, blink: 1.1, lampSize: 9, least: 0.0026, self: 0.16,
    },
    // the ribbon each draws over the sky: half width at first and at last, s it hangs there (FX.trail), how thick; turn: how much brighter that of a plane that breaks away is, as if lit for a show
    smoke: { color: pigment.slate886, width: [30, 100], life: 5.5, opacity: 0.85, turn: 10 },
    bomb: pigment.amber821, // the light of what they drop (FX.strike.bomb)
  },
  /**
   * What the ships fire (render/effects/fleet.ts). max: streaks of light in the air at once; ready: s before their first shot at which their guns turn to the field.
   * shell: look as FX.strike.fromShip.salvo; both barrels of a twin fire, and their shells land `pair` units to either side of the spot, within the one blast of it; rail: life of the beam and of its wake, rings around it at such heights over what it hits, flash at the muzzle;
   * tall: height from which on a machine is one for the rail guns.
   */
  fire: {
    max: 4200, ready: 3,
    shell: { color: pigment.amber758, width: 13, head: 54, gain: 1.8, thread: 0.1, flash: 1.4, body: 80, pair: 70 },
    rail: { color: pigment.lilac826, life: 0.55, wake: 1.5, rings: { at: [260, 700, 1400], size: 210, life: 0.6 }, flash: { life: 0.22, gain: 2.6 }, tall: 250 },
  },
};
