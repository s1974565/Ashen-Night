// The stand under a gun that has to fire over a barricade (sim/worldgen/gunstand.js): four steel legs in a block of concrete, braced crosswise, a deck of grating, a rail around its back and a ladder up to it.
// Along X, its front toward -Z.
import { chance, pick, range } from './parts.js';

const SIDES = [-1, 1], STEEL = [0x7d8a90, 0x6f7a80, 0x8a6a52];

export function gunstand(b, L, T, H) {
  const tint = pick(b, STEEL), low = 7, deck = H - 3, foot = L - 2.5, top = L - 4.5, at = (k) => foot + (top - foot) * k, y = (k) => low + (deck - low) * k;
  b.box('concrete', 0, -6, 0, L * 2 + 3, low + 6, T * 2 + 3, { tint: 0xb4b0a6 });
  b.box('hazard', 0, low - 4, -T - 1.7, L * 2 + 3, 3.4, 0.5, { cast: false });
  for (const x of SIDES) for (const z of SIDES) {
    b.box('metalDark', x * foot, low, z * foot, 6.5, 1.4, 6.5, { cast: false });
    b.beam('metal', x * foot, low, z * foot, x * top, deck, z * top, 3.6, { tint });
  }
  const mid = at(0.5), spans = [[0, 0.5], [0.5, 1]];
  for (const s of SIDES) {
    b.beam('metal', -mid, y(0.5), s * mid, mid, y(0.5), s * mid, 2.2, { tint });
    b.beam('metal', s * mid, y(0.5), -mid, s * mid, y(0.5), mid, 2.2, { tint });
    for (const [k0, k1] of spans) for (const d of SIDES) {
      b.beam('metalLight', -d * at(k0), y(k0), s * at(k0), d * at(k1), y(k1), s * at(k1), 1.3, { cast: false });
      b.beam('metalLight', s * at(k0), y(k0), -d * at(k0), s * at(k1), y(k1), d * at(k1), 1.3, { cast: false });
    }
  }
  b.box('metal', 0, deck, 0, L * 2, 3, T * 2, { tint: 0x767f84 });
  b.box('hazard', 0, deck + 0.2, -T - 0.3, L * 2, 2.6, 0.6, { cast: false });
  for (const x of SIDES) { // the rail leaves the front and the ladder free
    for (const z of [-0.2, 0.96]) b.beam('metalLight', x * (L - 1), H, z * T, x * (L - 1), H + 10, z * T, 0.9, { cast: false });
    for (const h of [5.5, 10]) {
      b.beam('metalLight', x * (L - 1), H + h, -0.2 * T, x * (L - 1), H + h, 0.96 * T, 0.8, { cast: false });
      b.beam('metalLight', x * (L - 1), H + h, 0.96 * T, x * 5, H + h, 0.96 * T, 0.8, { cast: false });
    }
    b.beam('metalLight', x * 4.4, 0, T + 9, x * 4.4, H + 8, T, 1);
  }
  for (let h = 5; h < H; h += 6) b.beam('metalLight', -4.4, h, T + 9 * (1 - h / (H + 8)), 4.4, h, T + 9 * (1 - h / (H + 8)), 0.8, { cast: false });
  if (chance(b, 0.6)) for (let i = 0; i < 3; i++) b.box('sandbag', (i - 1) * 12.4, H, -T + 3.5, 12, 5, 7, { ry: range(b, -0.08, 0.08) });
}
