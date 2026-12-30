// Ground surfaces: biome base with noise patches, steep rock and high snow outside the arena, water and bank classes.
import { SURFACE_ID } from '../../config/catalog.js';
import { SURFACE_PAINT } from '../../config/worldgen.js';
import { smoothstep } from '../../core/math.js';
import { fbm } from '../../core/noise.js';
import { everyCell, stampShape } from './grid.js';
import { W, outside } from './context.js';

/** Paint the base surface for every cell (run after the final height edits that matter for slope). */
export function* paintBase(ctx) {
  const g = ctx.grid, H = ctx.height, S = ctx.surface, B = ctx.biome.surface, P = SURFACE_PAINT;
  const base = SURFACE_ID[B.base], patches = B.patches.map(([s, t, sc], k) => [SURFACE_ID[s], t, sc, ctx.seed + 300 + k]);
  const frozen = ctx.biome.water.frozen && !ctx.valley; // the river below the dam runs
  yield* everyCell(g, (i, x, y) => {
    const od = outside(ctx, x, y), out = od > 0 ? smoothstep(...P.thins.at, od + (fbm(x / P.thins.size, y / P.thins.size, ctx.seed + 79, 2) - 0.5) * P.thins.torn) * P.thins.by : 0; // fewer and fewer patches out there, or their end would show the map's rectangle from high up
    let s = base;
    for (const [id, t, sc, sd] of patches) if (fbm(x / sc, y / sc, sd, 2) > t + out) s = id;
    if (od > 0) {
      const c = i % g.cols, r = (i / g.cols) | 0;
      const gx = c > 0 && c < g.cols - 1 ? (H[i + 1] - H[i - 1]) / (2 * g.cell) : 0;
      const gy = r > 0 && r < g.rows - 1 ? (H[i + g.cols] - H[i - g.cols]) / (2 * g.cell) : 0;
      const slope = Math.hypot(gx, gy), n = fbm(x / P.highScale, y / P.highScale, ctx.seed + 77, 2);
      if (slope > P.steep + n * P.steepNoise) s = SURFACE_ID[B.steep];
      if (H[i] > B.snowline + n * P.snowNoise && H[i] > P.snowMin) s = SURFACE_ID.snow;
      else if (H[i] > P.high + n * P.highNoise) s = SURFACE_ID[B.high];
    }
    const wc = ctx.wclass[i];
    if (wc === W.BANK) s = SURFACE_ID[B.bank];
    else if (wc === W.SHALLOW) s = frozen ? SURFACE_ID.ice : SURFACE_ID.shallow;
    else if (wc === W.DEEP) s = frozen ? SURFACE_ID.ice : SURFACE_ID.water;
    S[i] = s;
  });
}

/** Paint a surface (and OR mask bits) under an oriented box or circle. */
export function pave(ctx, x, y, rot, hw, hh, r, surface, bits = 0, margin = 0) {
  const id = SURFACE_ID[surface];
  stampShape(ctx.grid, x, y, rot, hw, hh, r, margin, (i) => {
    if (ctx.wclass[i] >= W.SHALLOW || ctx.lock[i]) return;
    if (surface) ctx.surface[i] = id;
    ctx.mask[i] |= bits;
  });
}
