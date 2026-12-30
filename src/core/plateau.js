// High ground with a wide lowland around it (map.plateau, a recipe's special.plateau): a town on top, whoever attacks it climbs up out of the plain.
// It lies around (x, y) and runs on to the south as a ridge as wide as it is.

/** How far somebody has walked past a bend, eased over `round` to both sides of it. */
const past = (d, round) => (d <= -round ? 0 : d >= round ? d : (d + round) ** 2 / (4 * round));

/** How far (px, py) is from the middle of a plateau: from the point north of it, from the line of the ridge south of it. */
export const offPlateau = ({ x, y }, px, py) => Math.hypot(px - x, Math.min(0, py - y));

/** Height at that distance over the top (<= 0). bends: [[distance, how steeply it falls from there on], ...], the last one 0: the plain begins; round: how far each is eased. */
function plateauFall({ bends, round }, d) {
  let h = 0;
  bends.forEach(([at, slope], i) => { h -= (slope - (bends[i - 1]?.[1] ?? 0)) * past(d - at, round); });
  return h;
}

/** Height of the ground at (px, py), before any small relief. */
export const plateauAt = (plateau, px, py) => plateauFall(plateau, offPlateau(plateau, px, py));

/** Height of the plain around it; 0 on maps without a plateau. */
export const plainOf = (plateau) => (plateau ? plateauFall(plateau, 1e5) : 0);
