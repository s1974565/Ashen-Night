// The line of light in which something gives its strength to a shield: bowed from the glands of the mother of the nests, straight from the great furnaces of the last base. A way is a function at(t), t 0..1, of the place [x, y, z] in the scene.
import type { Color } from './toolkit.ts';
import type { Streaks } from './streaks.ts';
import { lerp } from '../../core/math.ts';

/** Straight from one place to another. */
type Duct = (share: number) => [number, number, number];

export const straight = (from: readonly number[], to: readonly number[]): Duct => (share: number) => [lerp(from[0], to[0], share), lerp(from[1], to[1], share), lerp(from[2], to[2], share)];

/** The bow between two places, its middle `arch` above the higher one. */
export function bow([posX, posY, posZ]: readonly number[], [ex, ey, ez]: readonly number[], arch: number): Duct {
  const mx = (posX + ex) / 2, my = Math.max(posY, ey) + arch, mz = (posZ + ez) / 2, on = (first: number, middle: number, second: number, share: number) => lerp(
    lerp(first, middle, share), lerp(middle, second, share), share
  );
  return (share: number) => [on(posX, mx, ex, share), on(posY, my, ey, share), on(posZ, mz, ez, share)];
}

/** The line itself from the share `from` of its way on. look {bends (1 for a straight one), width, gain}, k: × its gain. */
export function drawDuct(streaks: Streaks, at: Duct, { bends = 1, width, gain }: { bends?: number; width: number; gain: number }, color: Color, fogFloor: number, strength = 1, from = 0) {
  let last = at(from);
  for (let index = 1; index <= bends; index++) {
    const to = at(lerp(from, 1, index / bends));
    streaks.add(...last, ...to, width, color, gain * strength, 0.6, fogFloor);
    last = to;
  }
}

/** The beads that run along it. look {beads, bead (size), beadGain, pace}. */
export function drawBeads(
  streaks: Streaks, at: Duct,
  { beads, bead, beadGain, pace }: { beads: number; bead: number; beadGain: number; pace: number }, color: Color,
  fogFloor: number, time: number
) {
  for (let index = 0; index < beads; index++) streaks.glow(...at((time * pace + index / beads) % 1), bead, color, beadGain, fogFloor);
}
