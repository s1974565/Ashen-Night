import type { Point } from '../math.ts';
export interface Plateau extends Point { bends: readonly (readonly number[])[]; round: number }

// High ground with a wide lowland around it (map.plateau, a recipe's special.plateau): a town on top, whoever attacks it climbs up out of the plain.
// It lies around (x, y) and runs on to the south as a ridge as wide as it is.

/** How far somebody has walked past a bend, eased over `round` to both sides of it. */
const past = (distance: number, round: number) => (distance <= -round ? 0 : distance >= round ? distance : (distance + round) ** 2 / (4 * round));

/** How far (px, py) is from the middle of a plateau: from the point north of it, from the line of the ridge south of it. */
export const offPlateau = ({ x, y }: Point, px: number, py: number) => Math.hypot(px - x, Math.min(0, py - y));

/** Height at that distance over the top (<= 0). bends: [[distance, how steeply it falls from there on], ...], the last one 0: the plain begins; round: how far each is eased. */
function plateauFall({ bends, round }: Plateau, distance: number) {
  let height = 0;
  bends.forEach(([at, slope], index) => { height -= (slope - (bends[index - 1]?.[1] ?? 0)) * past(distance - at, round); });
  return height;
}

/** Height of the ground at (px, py), before any small relief. */
export const plateauAt = (plateau: Plateau, px: number, py: number) => plateauFall(plateau, offPlateau(plateau, px, py));

/** Height of the plain around it; 0 on maps without a plateau. */
export const plainOf = (plateau?: Plateau | null) => (plateau ? plateauFall(plateau, 1e5) : 0);
