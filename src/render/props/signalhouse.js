// The house that the distress signal comes from (SIGNAL, sim/worldgen/signalhouse.js): one side of it has fallen out, and within lies what a family left behind when it had to go. On a suitcase near
// the open side sits who has been calling (echo.js). Front (the open side) +X.
import { SIGNAL } from '../../config/index.js';
import { gableRoof } from './parts.js';

const SIDES = [-1, 1], WALL = 0xd8c8a8, PAPER = 0xe8e0c8, WOOD = 0x9c7a52;

function suitcase(b, x, y, z, ry, size, tint) {
  const [l, h, d] = size;
  b.sub(x, y, z, ry, () => {
    b.box('canvas', 0, 0, 0, d, h, l, { tint });
    for (const s of SIDES) b.box('wood', 0, 0, s * l * 0.3, d + 0.5, h + 0.4, 1.2, { tint: 0x6a4a30, cast: false });
    b.box('steel', d / 2 + 0.3, h * 0.55, 0, 0.5, 1.2, 1.8, { cast: false });
    b.beam('rubber', d / 2 + 0.6, h * 0.8, -2, d / 2 + 0.6, h * 0.8, 2, 0.7, { cast: false });
  });
}

/** What was left in a hurry: a cot, a shelf half cleared, a chair, luggage that was not taken along, a child's shoes, a bear and a ball. */
function leftBehind(b, W, D) {
  b.sub(-W + 17, 3, D - 20, 0, () => { // the cot
    b.box('wood', 0, 5, 0, 22, 3, 30, { tint: WOOD });
    for (const s of SIDES) b.box('wood', 0, 0, s * 15, 23, s > 0 ? 18 : 12, 1.6, { tint: WOOD });
    b.box('plaster', 0, 8, 0, 20, 3, 28, { tint: 0xc8c4b8 });
    b.box('canvas', 3, 10.6, -4, 17, 1.4, 20, { tint: 0x8a5a68, ry: 0.14, cast: false });
    b.add('plaster', b.U.ball6, -1, 12, 10, 13, 4, 8, { tint: PAPER, cast: false });
  });
  b.sub(-W + 7, 3, -D + 24, 0, () => { // the shelf
    for (const s of SIDES) b.box('wood', 0, 0, s * 14, 9, 38, 1.4, { tint: WOOD });
    for (const y of [1, 13, 25, 37]) b.box('wood', 0, y, 0, 9, 1.3, 28, { tint: WOOD, cast: false });
    [[14.3, -11, 0x7a3a30], [14.3, -9, 0x3a5a6a], [14.3, -6.8, 0x8a7a40], [26.3, 5, 0x4a6a4a], [26.3, 7.2, 0x9a5a3a], [2.3, 9, 0x5a4a6a]].forEach(([y, z, tint]) => b.box('paint', 0.5, y, z, 6, 8.5, 1.7, { tint, cast: false }));
    b.cyl('ceramic', 1, 26.3, -7, 2, 5, { cast: false });
  });
  b.sub(-4, 3, -D + 15, 0.6, () => { // a chair on its back
    b.box('wood', 0, 1, 0, 13, 1.4, 11, { tint: WOOD });
    b.box('wood', 6, 1, 0, 1.4, 13, 11, { tint: WOOD });
    for (const s of SIDES) b.beam('wood', 5, 13, s * 4.6, 17, 11, s * 4.6, 1.2, { tint: WOOD });
  });
  const { out, side, up } = SIGNAL.echo;
  suitcase(b, out - 1, 3, side - 1, 0.15, [21, 6.6, 13], 0x7a5238);
  suitcase(b, out, 9.6, side, -0.2, [16, up - 9.6, 11], 0x4e6272);
  suitcase(b, out - 17, 3, side + 24, 0.9, [24, 15, 8], 0x5a6a50);
  b.sub(out + 2, 3, side + 15, 0.5, () => { // shoes, side by side
    for (const s of SIDES) {
      b.box('paint', 0, 0, s * 1.3, 4.2, 0.8, 1.7, { tint: 0x7a2a28, cast: false });
      b.box('paint', -1.1, 0.7, s * 1.3, 2, 1.7, 1.6, { tint: 0xa83a34, cast: false });
      b.add('paint', b.U.ball6, 1.1, 1, s * 1.3, 2.2, 1.6, 1.7, { tint: 0xa83a34, cast: false });
    }
  });
  b.sub(out - 1, 3, side - 15, 0.5, () => { // the bear, fallen against the luggage
    const fur = { tint: 0x9a7048 };
    b.add('canvas', b.U.ball, 0, 3, 0, 5, 6, 5, fur);
    b.add('canvas', b.U.ball, 0.3, 7.4, 0, 4.2, 4, 4.2, fur);
    for (const s of SIDES) {
      b.add('canvas', b.U.ball6, 0, 9.2, s * 1.7, 1.5, 1.6, 1.5, fur);
      b.add('canvas', b.U.ball6, 2.9, 1.2, s * 1.8, 4.6, 2, 2, fur);
      b.add('canvas', b.U.ball6, 1.4, 4, s * 2.8, 3.4, 1.7, 1.7, fur);
      b.add('rubber', b.U.ball6, 2.2, 8, s * 0.9, 0.6, 0.6, 0.6, { cast: false });
    }
  });
  b.add('paint', b.U.ball, out - 12, 6, 24, 6, 6, 6, { tint: 0x4a7a9a });
  for (const [x, z, ry] of [[12, 14, 0.4], [20, 3, 1.2], [4, -6, 2.2], [24, 27, 2.8], [-10, 8, 0.9]]) b.box('plaster', x, 3.1, z, 5.6, 0.12, 4, { tint: PAPER, ry, cast: false });
}

/** W, D: half its depth and width, H: height. */
export function openHouse(b, { W, D, H }) {
  const wall = 54, t = 3, tint = { tint: WALL };
  b.box('concrete', 0, -8, 0, W * 2 + 2, 10, D * 2 + 2, { tint: 0xaaa69c });
  b.box('wood', 0, 1.8, 0, W * 2 - 1, 1.2, D * 2 - 1, { tint: 0x7a624a });
  for (const s of SIDES) { // each side wall with a window that has no glass any more
    const z = s * (D - t / 2);
    for (const [x, l] of [[-W + 15, 30], [W - 27, 54]]) b.box('siding', x, 2, z, l, wall, t, tint);
    b.box('siding', -W + 36, 2, z, 12, 14, t, tint);
    b.box('siding', -W + 36, 34, z, 12, wall - 32, t, tint);
    b.box('timber', -W + 36, 15.6, z, 14, 1.6, t + 2, { cast: false });
    b.box('timber', W - 3, 2, z, 5, wall, 6);
  }
  b.box('siding', -W + t / 2, 2, 0, t, wall, D * 2, tint); // the back, a picture on it that hangs askew
  b.box('timber', -W + t + 0.4, 30, 8, 0.8, 12, 15, { rx: 0.12, cast: false });
  b.box('plaster', -W + t + 0.9, 31.4, 8, 0.4, 9, 12, { rx: 0.12, tint: 0xb8a888, cast: false });
  // the front has fallen out: what is left of it at both ends, a beam across, boards that hang from it and lie before it
  for (const s of SIDES) b.box('siding', W - t / 2, 2, s * (D - 6), t, wall - (s > 0 ? 0 : 16), 9, tint);
  b.box('timber', W - 3, wall - 1, 0, 6, 5, D * 2);
  for (const [z, l, r] of [[-27, 17, 0.12], [-20, 11, -0.2], [23, 21, 0.1], [29, 13, -0.06]]) b.box('plank', W - 1, wall - 1 - l, z, 1.6, l, 6, { rx: r, tint: WALL });
  for (const [x, z, ry, l] of [[W + 10, 26, 0.5, 34], [W + 19, 33, -0.3, 26], [W + 9, -33, 1.1, 30], [W + 22, -28, 0.2, 22]]) b.box('plank', x, -0.6, z, l, 1.8, 7, { ry, rz: 0.05, tint: WALL });
  b.box('wood', W + 5, -4, 0, 9, 5, 40, { tint: 0x7a6a58 });
  leftBehind(b, W, D);
  gableRoof(b, 'shingle', W, D, wall + 3, H - wall - 3, { tint: 0x6a5a54, alongZ: true, fasciaTint: 0xb0a48c });
  for (const s of SIDES) b.beam('timber', W - 8, wall + 2, s * 20, -W + 6, wall + 2, s * 20, 4);
}
