// How thick the ash over the canyon of the nests is at every height (config/world/ashpall.ts): shared by the haze of the scene, the sky, the ship and the ride home.
import { ASHPALL } from '../../config/world/ashpall.ts';
import { clamp, smoothstep } from '../math.ts';

const { low: LOW, top: TOP } = ASHPALL;

/** At height y: 1 as thick as at the ground, 0 over it. */
export const ashAt = (y: number) => 1 - smoothstep(LOW, TOP, y);

/** All of it between the floor and height y, in units of the ground's: what ashAt sums up to. */
export function ashUnder(y: number) {
  const progress = clamp((y - LOW) / (TOP - LOW), 0, 1);
  return Math.min(y, LOW) + (TOP - LOW) * (progress - progress ** 3 + progress ** 4 / 2);
}

/** All of it above height y. */
export const ashOver = (y: number) => ashUnder(TOP) - ashUnder(y);

/** Mean thickness on a straight way from height a to height b. */
export const ashBetween = (from: number, to: number) => (Math.abs(to - from) < 1 ? ashAt(from) : (ashUnder(to) - ashUnder(from)) / (to - from));

/** Share of what lies beyond so many units of the ground's ash that still shows; density: of its haze, 1/units. */
export const throughAsh = (units: number, density: number) => Math.exp(-((units * density) ** 2));
