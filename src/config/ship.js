// 등대, the watch ship that hangs over the battlefield: where it stands, its ports, how what it fires and drops comes down, its looks.
// Ship space: units of `scale` sim units, +X the bow, +Y up, +Z the flank it shows the arena; the origin is the middle of its keel.

const GUNS = 8;

export const SHIP = {
  // place, seen from the middle of the arena: azimuth (sim angle), elevation (radians), distance beyond the arena's edge on the ground.
  // turn: radians its flank is turned away from the arena, so that it shows its length and some of its bow
  azimuth: -2.05, elevation: 0.56, standoff: 3300, turn: 0.28,
  scale: 1.6, // its size: about 290 m from stern to bow

  ports: {
    guns: Array.from({ length: GUNS }, (_, i) => [70 + i * 72, -128, 118]), // muzzles of the belly guns
    rail: [[-40, -232, 262]],
    bays: Array.from({ length: 4 }, (_, i) => [-190 - i * 88, -150, 6]),
    hangar: [[-640, -14, 96]],
    lamp: [[-110, 672, 0]],
  },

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
  /** Which strikes send a canister ahead that opens where the area appears (by strike kind). */
  canisters: ['emp', 'field', 'shield'],

  /**
   * The strike aircraft, on patrol around the ship until they are called (core/flight.js). radius: the tightest turn they fly, banked by
   * maxBank radians, a wider one by as much less; roll: s to roll into it and out of it; sweep: least and most radians of the turn onto the
   * lane and of the one off it. Away from the lane they are `haste` × as fast, gained over `gather` s, and climb, pulled into over `pull` s,
   * at the slope `climb`: usual, and steepest to pass `clear` units over mountains. seen: from how many s before their run until how many after it; fade: s to come out of the haze and to go.
   */
  aircraft: {
    radius: 1600, maxBank: 1.1, roll: 0.7, sweep: [0.15, 3.1], haste: 1.35, gather: 2, climb: [0.28, 0.8], pull: 1.6, clear: 100,
    seen: { before: 4.5, after: 7 }, fade: 0.7,
  },

  /** The flying escorts between the hangar and the player: speed out of the hangar and into it, and the share of it that goes down. */
  escorts: { kick: 1500, dive: 0.2, homeSpeed: 600 },

  /** Looks (render/sky/ship.js). */
  look: {
    far: 0.85, // drawn no farther than this share of the camera's far plane (nearer and smaller, which looks the same)
    // how well the hull shows through the air: at usual haze, lost per unit of extra fog density (× RENDER.fog.density) and by full cloud, least
    clarity: { most: 0.94, fog: 0.62, cloud: 0.2, least: 0.2 },
    wisps: { scale: 0.0016, speed: 0.018, from: 0.42, soft: 0.3, most: 0.7 }, // cloud drifting across it when overcast
    palette: {
      hull: '#59636b', plate: '#727b80', dark: '#2b3138', white: '#b4b0a4', red: '#8c3a2b', steel: '#80878c', glow: '#ffc98a',
      lamp: '#fff0cc', drive: '#8fc4ff', bay: '#ffb46a',
    },
    gain: { glow: 1.5, lamp: 5, drive: 1.5, bay: 1.6 },
    light: { fill: 0.5, key: 0.62, sky: 1.5, ground: 0.9, rim: 0.7, lamp: 1.5, lampReach: 420, blast: 2.4, blastReach: 330 },
    panel: { size: [64, 38], vary: 0.3, seam: 0.045 }, // plating: length and height of a plate, brightness spread, seam width (share of a plate)
    // lights that keep glowing through any weather: colours by name, brightness, halo growth in haze, least size in pixels
    beacons: {
      run: '#ffd9a0', port: '#ff5040', starboard: '#58ff9a', lamp: '#fff2d2', drive: '#8fc4ff', bay: '#ffae60', gain: 2, haze: 1.5,
      minPx: 2.2, blinkOn: 0.16, dim: 0.12,
    },
    lampGlow: 120, // size of the lamp's flare
    // the lamp's two beams: seconds for a turn, tilt down, length, radius at the lamp and at the end, brightness in clear air and what haze adds,
    // flare of the lamp when a beam points at the viewer [strength, sharpness], brightness while it feeds the sunlance
    lamp: { period: 26, tilt: 0.2, length: 3000, radius: [18, 230], gain: 0.05, haze: 0.13, flare: [2.4, 90], charge: 3 },
  },
};
