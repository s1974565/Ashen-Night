import * as pigment from '../../theme/effects.ts';
// 등대, the watch ship that hangs over the battlefield: where it stands, its ports, how what it fires and drops comes down, its looks.
// Ship space: units of `scale` sim units, +X the bow, +Y up, +Z the flank it shows the arena; the origin is the middle of its keel.

export const SHIP = {
  hull: 'blade', // render/models/ships; this, ends, ports, guns and look are what a design of a ship has (the others: config/fleet/fleet.ts)
  // place, seen from the middle of the arena: azimuth (sim angle), elevation (radians), distance beyond the arena's edge on the ground.
  // turn: radians its flank is turned away from the arena, bow first, so that it shows its length and comes toward the viewer with its bow
  azimuth: -2.05, elevation: 0.68, standoff: 9500, turn: -0.62,
  scale: 7.4, // its size: 1.4 km from stern to bow
  ends: { bow: 1062, stern: -925, engines: -846 }, // along its keel

  ports: {
    bays: Array.from({ length: 4 }, (_, index) => [-250 - index * 78, -120, 0]),
    hangar: [[-600, -36, 196]],
    lamp: [[-330, 520, 0]],
  },

  /**
   * The guns under its belly, all on the line of its keel: twins in turrets and between them the long rail gun. mounts: what each turns about; length: from there to the
   * muzzle; apart: from the middle to either barrel of a twin; recoil: how far a shot throws a barrel back.
   * arc: the bearings they reach, radians from its flank toward its bow: the middle (straight at the arena, so -turn) and how far to either
   * side. Farther aft the bays and the hangar are in the way, farther forward one turret would hit the next. What lies outside is out of angle:
   * the ship has to swing first.
   * margin: how far inside the arc it brings a target. settle: s the guns lie on it before the first shot.
   * slew: rad/s a turret turns, faster only when a shot is due; rest: [bearing, down] with nothing to fire at, the rail gun along the hull.
   */
  guns: {
    // three on either side of the middle of the ship, where the rail gun lies; 36 m from mount to muzzle, the rail gun 96 m
    mounts: [-182, -120, -58, 188, 250, 312].map((x) => [x, -145 + Math.abs(x + 60) * 0.032, 0]), length: 48, apart: 5, recoil: 9,
    rail: { mount: [4, -151, 0], length: 130, rest: [1.55, 0.04] },
    arc: { middle: 0.62, half: 0.125 }, margin: 0.055, settle: 0.25, slew: 1.1, rest: [0.62, 0.6],
  },
  /**
   * How the ship moves to bring its guns to bear: it turns, and makes `slide` of the angle by sailing along its keel. rate, accel: rad/s and
   * rad/s² of both together; most: how far from where it usually hangs. No strike comes more than `patience` s late for it. A salvo under way
   * keeps its angle: a strike that needs another one waits for its end, or, where that takes too long, the guns fire past their arc.
   */
  swing: { rate: 0.06, accel: 0.045, slide: 0.35, most: 0.55, patience: 6 },

  /**
   * It jumps to another place where the way to a target is barred from the one it hangs at (sim/places.ts, sim/gunnery.ts). s: `gather`: light gathers on it, `go`: off along its keel, `gone`, `come`: in at the
   * other place, from then on it fires; settle: until its engines rest again. patience: s it waits for what is under way before it jumps; is that too long, it stays, and a strike that the roof would stop from there is not called.
   * light: that gathers on it and flashes as it goes and comes, in the colour of its jump from the drop (OPENING.jump): on its hull, × its lamp, glow around it [size, gain] and across it [half length, half width], on the field [level, reach, life].
   */
  jump: {
    gather: 0.65, go: 0.3, gone: 0.15, come: 0.4, settle: 2.6, patience: 8,
    light: { hull: 3.5, lamp: 4, glow: [5600, 1.8], across: [15000, 150], field: [0.9, 6000, 0.25] },
  },
  /**
   * How the ways of things are followed: from share `last` of the way on, where they are low enough to meet something, `looks` steps of it; of a strike on an area `samples` places. The ship stays
   * where no more than `stay` of a strike is stopped, and for less than `gain`; for one that aims for itself it goes where a machine with `better` times the hull can be hit.
   * land (sim/landway.ts): `walls`: which obstacles stand in the way as the land itself does; deep: units a way has to be under all that to count as barred; step: units over the ground, at least, from one look at it to the next; steep: no slope rises more a unit, seen from a way that comes down; bends: what a pod or a canister tries in turn, instead of its own (`falls`), to come down over it;
   * rises: units a craft tries to fly higher on its way, and `near`: how far around its place it has to clear nothing.
   */
  reach: { last: 0.78, looks: 26, samples: 48, stay: 0.12, gain: 0.1, better: 1.5,
    land: { walls: ['dam'], deep: 45, step: 30, steep: 4, bends: [0, 0.2, 0.4, 0.6, 0.8, 1], rises: [0, 300, 600, 1000, 1500, 2200], near: 120 },
  },
  /**
   * Where else than over its usual place it can hang to get at what lies behind a slope, a dam or the swarm's vault over the pit (sim/places.ts), the nearest first: high enough to see over the rim of the pit; the last one, high over the
   * south, looks in between panels that still stand to both sides.
   */
  places: [[-2.5, 0.76], [-2.86, 0.84], [-0.64, 0.76], [-0.28, 0.84], [2.72, 0.84], [0.42, 0.84], [1.57, 0.84]].map(([azimuth, elevation]) => ({ azimuth, elevation })),

  /**
   * How things come down. flight: seconds from the port to the ground (never longer than the strike's delay); bend: 0 comes straight,
   * > 0 flies flatter first and then drops, as gravity has it (much of it, and a shell seems to climb the sky first: seen from the ground), < 0 drops first and then flies in, on its own thrusters; hurry: < 1 is fast at first and slower near the ground, where
   * the eye can follow it (far away it hardly seems to move); trail: share of the way that glows behind it.
   */
  falls: {
    shell: { flight: 1.35, bend: 0.06, hurry: 0.75, trail: 0.14 },
    pod: { flight: 1.6, bend: -0.2, hurry: 0.6, trail: 0.2 },
    canister: { flight: 1.15, bend: -0.2, hurry: 0.6, trail: 0.14 },
  },

  /** All that flies between the hangar and the battlefield (core/flight/ship.ts): speed out of the hangar and into it, and the share of the first that goes down. */
  hangar: { kick: 1500, dive: 0.2, homeSpeed: 600 },

  /**
   * The strike aircraft (core/flight/sortie.ts). They leave the hangar as their beacon is thrown and fly back into it, `home` s after the end of
   * their lane. Off either end of the lane they turn toward the ship at up to `rate` rad/s, banked by maxBank radians, rolled into it and out of it over
   * `roll` s, and reach `haste` × their speed over the lane within `gather` s; the rest of the way is that of every craft.
   */
  aircraft: { rate: 2.4, maxBank: 1.2, roll: 0.4, haste: 3.6, gather: 1.6, home: 6 },

  /** Looks (render/sky/ship.ts). */
  look: {
    far: 0.88, // all of it is drawn within this share of the camera's far plane (nearer and smaller, which looks the same), before the sky
    // how well the hull shows through the air: at usual haze, lost per unit of extra fog density (× RENDER.fog.density) and by full cloud, least
    clarity: { most: 0.86, fog: 0.62, cloud: 0.2, least: 0.2 },
    wisps: { scale: 0.003, speed: 0.018, from: 0.42, soft: 0.3, most: 0.7, always: 0.45 }, // cloud drifting across it when overcast, and this share of it on a clear night
    palette: {
      hull: pigment.slate445, plate: pigment.steel549, dark: pigment.slate253, white: pigment.gray742, red: pigment.flame480, steel: pigment.steel592, glow: pigment.amber870,
      lamp: pigment.sand958, line: pigment.sand923, drive: pigment.blue751, wash: pigment.gray895, bay: pigment.orange827, muzzle: pigment.orange777,
    },
    gain: { glow: 1.5, lamp: 5, line: 1.3, drive: 1.25, bay: 1.6, muzzle: 0.015 },
    light: {
      fill: 0.5, key: 0.85, sky: 1.6, ground: 1.15, rim: 0.7, lamp: 1.5, lampReach: 420, blast: 2.4, blastReach: 330, bay: 0.9, bayReach: 170, wash: 1.5,
    },
    panel: { size: [96, 38], vary: 0.12, seam: 0.016 }, // plating: length and height of a plate, brightness spread, seam width (share of a plate)
    // lit rooms: size of a cell, the part of it that is window, share that is lit, colour, brightness
    windows: { cell: [6, 7], pane: [0.6, 0.4], lit: 0.45, color: pigment.amber894, gain: 1.5 },
    works: 5, // size of a part of the open machinery
    washes: [[-60, -190, 170, 150], [-520, -130, 260, 150], [420, -90, 150, 130]], // floodlights on the hull: [x, y, z, reach]
    heat: 130, push: 1.6, // what a shot adds to the glow in its muzzle, and swinging to that of the engines
    // lights that keep glowing through any weather: colours by name, brightness, halo growth in haze, least size in pixels
    beacons: {
      run: pigment.amber904, port: pigment.red674, starboard: pigment.green890, lamp: pigment.sand963, drive: pigment.blue806, bay: pigment.orange814, gain: 2, haze: 1.5,
      minPx: 2, blinkOn: 0.16, dim: 0.12,
    },
    lampGlow: 90, // size of the lamp's flare
    // the lamp's two beams: seconds for a turn, tilt down, length, radius at the lamp and at the end, brightness in clear air and what haze adds,
    // flare of the lamp when a beam points at the viewer [strength, sharpness], brightness while it feeds the sunlance
    lamp: { period: 26, tilt: 0.2, length: 2100, radius: [17, 190], gain: 0.05, haze: 0.13, flare: [2.4, 90], charge: 3 },
  },
};

/**
 * The planes of a strike over their lane (sim/planes.ts). altitude: over the ground, by craft: bombers high, a fighter comes low for its guns; both `clear` of all that stands there or `beside` it, of the ground
 * `beyond` s past either end and `turn` around both in so many `bearings`, and of every machine at least `tall`, whose masts reach `crown` × its height; looks: points of the lane at which
 * that is looked at. bomb: s it falls.
 */
export const FLIGHT = {
  altitude: { bomber: 2300, fighter: 900, gunship: 900 }, clear: 220, beside: 60, beyond: 1.6, turn: 1400, bearings: 8, tall: 250, crown: 1.2, looks: 24,
  bomb: { fall: 1.6 },
};
