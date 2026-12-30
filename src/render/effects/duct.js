// The line of light in which something gives its strength to a shield: bowed from the glands of the mother of the nests, straight from the great furnaces of the last base. A way is a function at(t), t 0..1, of the place [x, y, z] in the scene.
import { lerp } from '../../core/math.js';

/** Straight from one place to another. */
export const straight = (from, to) => (t) => from.map((v, i) => lerp(v, to[i], t));

/** The bow between two places, its middle `arch` above the higher one. */
export function bow([x, y, z], [ex, ey, ez], arch) {
  const mx = (x + ex) / 2, my = Math.max(y, ey) + arch, mz = (z + ez) / 2, on = (a, m, b, t) => lerp(lerp(a, m, t), lerp(m, b, t), t);
  return (t) => [on(x, mx, ex, t), on(y, my, ey, t), on(z, mz, ez, t)];
}

/** The line itself from the share `from` of its way on. look {bends (1 for a straight one), width, gain}, k: × its gain. */
export function drawDuct(streaks, at, { bends = 1, width, gain }, color, k, from = 0) {
  let last = at(from);
  for (let i = 1; i <= bends; i++) {
    const to = at(lerp(from, 1, i / bends));
    streaks.add(...last, ...to, width, color, gain * k, 0.6);
    last = to;
  }
}

/** The beads that run along it. look {beads, bead (size), beadGain, pace}. */
export function drawBeads(streaks, at, { beads, bead, beadGain, pace }, color, k, time) {
  for (let i = 0; i < beads; i++) streaks.glow(...at((time * pace + i / beads) % 1), bead, color, beadGain * k);
}
