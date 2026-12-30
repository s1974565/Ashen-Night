// The stand under a gun behind the hole that was patched in one day (sim/worldgen/gunstand.js, style 'scrapstand'): as high as the steel one (gunstand.js), but thrown together out of whatever lay about. Four legs of
// which none is like the next, crooked, spliced or propped up on something, a few braces where somebody thought of them, chains and rope, sheet iron and boards nailed on, a deck of planks.
// Along X, its front toward -Z.
import { HALF_PI, chance, pick, range } from './parts.js';

const SIDES = [-1, 1], TIMBER = [0xc8a274, 0xa07c54, 0xe0c296, 0x8a6c4c], RUSTY = [0xb87850, 0x94664a, 0xc88a5c, 0xa89684], SHEETS = [0xc06a48, 0x86a094, 0xd0bc78, 0x7c94ac, 0xc4b49c], ROPE = 0xe0c890;
const lean = (b, by) => range(b, -by, by);

/** What a leg stands on, at (x, z): [how high that is, what it looks like]. */
const FEET = [
  (b, x, z) => { for (let i = 0; i < 3; i++) for (const s of SIDES) b.box('sandbag', x + s * 5.5 + lean(b, 1), i * 4.4, z + lean(b, 2), 12, 4.8, 13, { ry: lean(b, 0.25) }); return 12; },
  (b, x, z) => { for (let i = 0; i < 3; i++) b.box('timber', x + lean(b, 1.5), i * 4, z + lean(b, 1.5), i % 2 ? 8 : 19, 4, i % 2 ? 19 : 8, { ry: lean(b, 0.15), tint: pick(b, TIMBER) }); return 11.5; },
  (b, x, z) => { b.add('rubble', pick(b, b.chips), x, 4, z, 24, 14, 22, { ry: range(b, 0, 6), tint: 0xa09a8e }); return 8; },
  (b, x, z) => { b.add('rust', b.U.cyl8, x, 9, z, 15, 20, 15, { tint: pick(b, SHEETS) }); return 19; }, // a drum
  (b, x, z) => { b.box('metalDark', x, -1, z, 15, 2.4, 15, { ry: lean(b, 0.6) }); return 1; },
];

/** A leg from its foot up under the deck: one piece, or two that somebody has lashed together where they meet. */
function leg(b, x0, y0, z0, x1, y1, z1) {
  const beam = chance(b, 0.5), surf = beam ? 'timber' : 'rust', t = beam ? range(b, 5, 6.6) : range(b, 3.6, 5), tint = pick(b, beam ? TIMBER : RUSTY);
  if (chance(b, 0.3)) return void b.beam(surf, x0, y0, z0, x1, y1, z1, t, { tint });
  const k = range(b, 0.4, 0.62), x = x0 + (x1 - x0) * k + lean(b, 4.6), y = y0 + (y1 - y0) * k, z = z0 + (z1 - z0) * k + lean(b, 4.6), over = 7;
  b.beam(surf, x0, y0, z0, x, y + over, z, t, { tint });
  b.beam(beam ? 'rust' : 'timber', x + t * 0.7, y - over, z, x1, y1, z1, t * 0.85, { tint: pick(b, beam ? RUSTY : TIMBER) });
  for (const d of [-0.6, 0.6]) b.box('canvas', x + t * 0.3, y + d * over - 1.2, z, t * 2.3, 2.6, t * 1.7, { tint: ROPE, cast: false });
}

/** A line that hangs a little between two points: rope, or a chain of links. */
function slack(b, [ax, ay, az], [bx, by, bz], chain) {
  const n = 5, at = (k) => [ax + (bx - ax) * k, ay + (by - ay) * k - 5 * 4 * k * (1 - k), az + (bz - az) * k];
  for (let i = 0; i < n; i++) b.beam(chain ? 'metalDark' : 'canvas', ...at(i / n), ...at((i + 1) / n), chain ? 1.5 : 1.1, { tint: chain ? undefined : ROPE, cast: false });
}

export function scrapstand(b, L, T, H) {
  const deck = H - 4, legs = [];
  for (const z of SIDES) for (const x of SIDES) {
    const fx = x * (L + 1.5 + lean(b, 5)), fz = z * (T + 1.5 + lean(b, 5)), y0 = pick(b, FEET)(b, fx, fz), tx = x * (L - 5 + lean(b, 2)), tz = z * (T - 5 + lean(b, 2));
    leg(b, fx, y0 - 1, fz, tx, deck, tz);
    legs.push((k) => [fx + (tx - fx) * k, y0 + (deck - y0) * k, fz + (tz - fz) * k]);
  }
  for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) { // one side after the other: boards, a pipe or only a chain
    const kind = b.rand(), low = range(b, 0.06, 0.3), high = range(b, 0.65, 0.95);
    if (kind < 0.25) slack(b, legs[i](high), legs[j](low), chance(b, 0.5));
    else b.beam(kind < 0.7 ? 'timber' : 'rust', ...legs[i](low), ...legs[j](high), range(b, 2.4, 3.8), { tint: pick(b, kind < 0.7 ? TIMBER : RUSTY) });
    if (chance(b, 0.6)) b.beam('timber', ...legs[i](high - 0.1), ...legs[j](high - 0.1 + lean(b, 0.14)), range(b, 2.2, 3.4), { tint: pick(b, TIMBER) });
  }
  for (let i = 0; i < 3; i++) { // sheet iron and a board or two that were nailed on, at an angle
    const [side, across] = pick(b, [[-T, true], [-T, true], [-L, false], [L, false]]), y = range(b, 0.3, 0.72) * H, w = range(b, 14, 26), h = range(b, 12, 22), at = lean(b, 7), sheet = chance(b, 0.7);
    b.box(sheet ? 'corrugated' : 'wood', across ? at : side * 0.92, y - h / 2, across ? side * 0.92 : at, w, h, 1.2, { ry: across ? 0 : HALF_PI, rz: lean(b, 0.3), tint: pick(b, sheet ? SHEETS : TIMBER) });
  }
  for (const s of SIDES) b.box('timber', 0, deck - 3.4, s * (T - 6), L * 2 + range(b, 2, 9), 4, 4.4, { ry: lean(b, 0.04), tint: pick(b, TIMBER) });
  for (let x = -L + 3; x < L; x += 6.2) { // planks of all lengths, one of them missing or of iron
    const long = T * 2 + range(b, 1, 13);
    b.box(chance(b, 0.16) ? 'corrugated' : 'timber', x, deck + 0.4, lean(b, 3), 5.6, 3.4, long, { ry: lean(b, 0.05), tint: pick(b, TIMBER), cast: false });
  }
  for (let i = 0, n = 2 + (chance(b, 0.5) ? 1 : 0); i < n; i++) b.box('sandbag', (i - (n - 1) / 2) * 12.6 + lean(b, 1.5), H, -T + 2.5, 12.4, 5, 7.4, { ry: lean(b, 0.2) });
  const x = lean(b, 5), out = range(b, 11, 17), tilt = lean(b, 5); // a ladder of two poles and what was left for rungs
  for (const s of SIDES) b.beam('timber', x + tilt + s * 4.6, 0, T + out, x + s * 4, H + range(b, 3, 10), T + 1, 1.5, { tint: pick(b, TIMBER) });
  for (let h = 6; h < H; h += range(b, 6, 9)) { const k = h / H; b.beam('timber', x + tilt * (1 - k) - 5.4, h + lean(b, 1), T + 1 + out * (1 - k), x + tilt * (1 - k) + 5.4, h + lean(b, 1), T + 1 + out * (1 - k), 1.2, { tint: pick(b, TIMBER), cast: false }); }
  if (chance(b, 0.5)) slack(b, [L - 2, H, T - 2], [L + range(b, 14, 26), 0, T + range(b, 8, 20)], false); // a guy rope
}
