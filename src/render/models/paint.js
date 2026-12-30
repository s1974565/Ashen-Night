// Paint of everything on the player's side.
import { VISUALS } from '../../config/index.js';
import { box } from '../../models/kit.js';

const METAL = { steel: '#6b6e6c', joint: '#1f2224', glass: '#1c2a30', rubber: '#1b1c1d', gun: '#2b2d2f' };
/** Machines that fight beside the player: pale blue-grey plates with blue panels, unlike anything in the swarm. */
export const ALLY = { ...METAL, steel: '#5c6874', paint: '#6f8193', accent: '#1b67a6', plate: '#4f5c69', armor: '#7e8fa0', hull: '#434f5b' };
/** What the townspeople built themselves: farm-machine green, cream and bare sheet metal. */
export const TOWN = { ...METAL, paint: '#66764a', accent: '#c4b387', plate: '#7a7467', armor: '#8d8a80', hull: '#5b4a38' };
/** The player's own mech, seen from inside: worn olive. */
export const ARM = { ...METAL, paint: '#4d5245', hull: '#3a3e38', plate: '#4a4f45', armor: '#5a604f' };
export const HAZARD = ['#b8952a', '#1a1a1a'];

/** A palette with the friendly glow colours; base: the paint under them. */
export const friendly = (base = ALLY) => ({
  ...base, glow: VISUALS.team.allyLamp, eye: VISUALS.team.allyLamp, seam: VISUALS.team.allyRim, hot: VISUALS.team.heroGlow,
  core: VISUALS.team.allyLamp, lamp: '#ffe2b0', gain: VISUALS.material.allyGlow,
});

/** Alternating hazard-stripe blocks along X (worn yellow/black paint) centred at `at`. */
export function hazardStripe(k, at, len, h, d, n, rot = [0, 0, 0]) {
  for (let i = 0; i < n; i++) {
    k.body(box(len / n, h, d), { at: [at[0] + (i - (n - 1) / 2) * (len / n), at[1], at[2]], rot, m: 'paint', color: HAZARD[i % 2] });
  }
}
