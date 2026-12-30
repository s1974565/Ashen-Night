// How thick the ash over the canyon of the nests is at every height (config/ashpall.js): shared by the haze of the scene, the sky, the ship and the ride home.
import { ASHPALL } from '../config/ashpall.js';
import { clamp, smoothstep } from './math.js';

const { low: LOW, top: TOP } = ASHPALL;

/** At height y: 1 as thick as at the ground, 0 over it. */
export const ashAt = (y) => 1 - smoothstep(LOW, TOP, y);

/** All of it between the floor and height y, in units of the ground's: what ashAt sums up to. */
export function ashUnder(y) {
  const t = clamp((y - LOW) / (TOP - LOW), 0, 1);
  return Math.min(y, LOW) + (TOP - LOW) * (t - t ** 3 + t ** 4 / 2);
}

/** All of it above height y. */
export const ashOver = (y) => ashUnder(TOP) - ashUnder(y);

/** Mean thickness on a straight way from height a to height b. */
export const ashBetween = (a, b) => (Math.abs(b - a) < 1 ? ashAt(a) : (ashUnder(b) - ashUnder(a)) / (b - a));

/** Share of what lies beyond so many units of the ground's ash that still shows; density: of its haze, 1/units. */
export const throughAsh = (units, density) => Math.exp(-((units * density) ** 2));
