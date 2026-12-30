// The earth a heavy shell throws up: narrow jets, each a string of clumps that thins out toward its tip, over a stout foot, and what
// lies loose around the crater whipped up low over the ground for a moment. No light of its own.
import { FX } from '../../../config/index.js';
import { TAU } from '../../../core/math.js';
import { rand, pick, emits, hash } from '../util.js';

const F = FX.explosion.fountain;

/** Speed that carries earth `h` units up. */
const speedTo = (h) => F.speed[0] + F.speed[1] * h;

/** Colour of the earth thrown up from ground whose dust is `dust`. */
export const earthOf = (dust) => {
  const k = (F.earth[0] / Math.max(1e-3, dust[0] * 0.21 + dust[1] * 0.72 + dust[2] * 0.07)) ** F.earth[1];
  return dust.map((v) => v * k);
};

/** Fountains on the shared toolkit. Returns fountain(x, z, y0, R, style, dust, k): style: `fountain` of the blast's source, c: colour of the earth, k: count multiplier. */
export function createFountain({ droplet, varied }) {
  function jet(x, z, y0, H, size, c) {
    const { jet: J } = F, a = Math.random() * TAU, lean = J.lean * Math.sqrt(Math.random()), up = speedTo(H * pick(J.height)), life = pick(J.life);
    const dx = Math.cos(a) * lean, dz = Math.sin(a) * lean;
    for (let i = 0; i < J.clumps; i++) {
      const u = i / (J.clumps - 1), v = up * (1 - J.string * (1 - u)), s = size * (1 - J.thin * u) * rand(0.8, 1.2);
      droplet(x + dx * size, y0 + 2, z + dz * size, dx * v, v, dz * v, varied(c, pick(J.tone)), s * J.grow[0], s * J.grow[1], life, 0, F.drag, 0, y0, 0, F.gravity, 1, J.stretch);
    }
  }

  return function fountain(x, z, y0, R, { height, jets, dust, big }, c, k) {
    const large = big && hash(x * 0.37 + z) < big.share; // which rounds go deeper than the others hangs on where they land
    const S = R * pick(F.vary) * (large ? big.scale : 1), H = S * height, { foot: T, skirt: D } = F;
    for (let i = emits(jets * k); i > 0; i--) jet(x, z, y0, H, S * pick(F.jet.size), c);
    for (let i = emits(T.count * k); i > 0; i--) {
      droplet(x + rand(-0.12, 0.12) * S, y0 + S * 0.1, z + rand(-0.12, 0.12) * S, rand(-0.2, 0.2) * S, speedTo(H * pick(T.height)), rand(-0.2, 0.2) * S,
        varied(c, pick(T.tone)), S * T.size[0], S * T.size[1], pick(T.life), 0, F.drag, 0, y0, 0, F.gravity, T.opacity, T.stretch);
    }
    for (let i = 0, n = emits(D.count * dust * k), from = Math.random() * TAU; i < n; i++) {
      const a = from + (i / n) * TAU, sp = S * pick(D.speed);
      droplet(x + Math.cos(a) * S * 0.2, y0 + 3, z + Math.sin(a) * S * 0.2, Math.cos(a) * sp, rand(4, 16), Math.sin(a) * sp,
        c, S * D.size[0], S * D.size[1], pick(D.life), 4, D.drag, 0, y0, 0, null, D.opacity, D.flat);
    }
  };
}
