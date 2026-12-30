import * as swatch from '../theme/materials.ts';
// The shape of Echo, looking along +X with its feet at y = 0 and 10 units wide with its legs: a round back in two halves, six thin legs, feelers; its eyes and a seam between the halves of its back glow. Drawn as a prop in the
// house (props/echo.ts) and with the player's own machine once it is aboard (models/echo.ts).
type Triple = [number, number, number];
type Part = [Triple, Triple, number, number];

const SIDES = [-1, 1], SHELL = swatch.rose423, BACK = swatch.rose497, LIMB = swatch.mauve325;

/** [[x, y, z], [length, height, width], colour, roll] */
export const BALLS: Part[] = [
  [[-1, 2.7, 0], [5.6, 3.4, 4.4], SHELL, 0], [[2, 2.6, 0], [2.8, 2.4, 2.8], SHELL, 0],
  ...SIDES.map<Part>((side) => [[-1.2, 3.4, side * 1.1], [5, 2.2, 2.3], BACK, side * 0.3]),
];
/** [from, to, how thick, colour] */
export const LIMBS = SIDES.flatMap<Part>((side) => [
  ...[[1.4, 3.4], [-0.4, -0.2], [-2, -3.8]].flatMap<Part>(([posX, to]) => [
    [[posX, 2.3, side * 1.4], [(posX + to) / 2, 4, side * 3.2], 0.42, LIMB], [[(posX + to) / 2, 4, side * 3.2], [to, 0, side * 4.9], 0.32, LIMB],
  ]),
  [[3, 3.3, side * 0.6], [4.6, 5, side * 1.5], 0.2, LIMB], [[4.6, 5, side * 1.5], [6, 4.7, side * 2.1], 0.16, LIMB],
]);
/** [[x, y, z], [length, height, width]] */
export const LIGHTS: [Triple, Triple][] = [...SIDES.map<[Triple, Triple]>((side) => [[3.1, 3, side * 0.75], [0.8, 0.8, 0.8]]), [[-1.4, 4.05, 0], [4, 1.1, 0.7]]];
