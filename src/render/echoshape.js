// The shape of Echo, looking along +X with its feet at y = 0 and 10 units wide with its legs: a round back in two halves, six thin legs, feelers; its eyes and a seam between the halves of its back glow. Drawn as a prop in the
// house (props/echo.js) and with the player's own machine once it is aboard (models/echo.js).
const SIDES = [-1, 1], SHELL = 0x5c4656, BACK = 0x75586c, LIMB = 0x3c3038;

/** [[x, y, z], [length, height, width], colour, roll] */
export const BALLS = [
  [[-1, 2.7, 0], [5.6, 3.4, 4.4], SHELL, 0], [[2, 2.6, 0], [2.8, 2.4, 2.8], SHELL, 0],
  ...SIDES.map((s) => [[-1.2, 3.4, s * 1.1], [5, 2.2, 2.3], BACK, s * 0.3]),
];
/** [from, to, how thick, colour] */
export const LIMBS = SIDES.flatMap((s) => [
  ...[[1.4, 3.4], [-0.4, -0.2], [-2, -3.8]].flatMap(([x, to]) => [
    [[x, 2.3, s * 1.4], [(x + to) / 2, 4, s * 3.2], 0.42, LIMB], [[(x + to) / 2, 4, s * 3.2], [to, 0, s * 4.9], 0.32, LIMB],
  ]),
  [[3, 3.3, s * 0.6], [4.6, 5, s * 1.5], 0.2, LIMB], [[4.6, 5, s * 1.5], [6, 4.7, s * 2.1], 0.16, LIMB],
]);
/** [[x, y, z], [length, height, width]] */
export const LIGHTS = [...SIDES.map((s) => [[3.1, 3, s * 0.75], [0.8, 0.8, 0.8]]), [[-1.4, 4.05, 0], [4, 1.1, 0.7]]];
