import type { Context } from './types.ts';
// Ground surfaces: biome base with noise patches, steep rock and high snow outside the arena, water and bank classes.
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { SURFACE_PAINT } from '../../config/world/worldgen.ts';
import { smoothstep } from '../../core/math.ts';
import { fbm } from '../../core/noise.ts';
import { everyCell, stampShape } from './grid.ts';
import { WATER_CLASS, outside } from './context.ts';

/** Paint the base surface for every cell (run after the final height edits that matter for slope). */
export function* paintBase(context: Context) {
  const layout = context.grid, heights = context.height, surfaces = context.surface, SURFACE = context.biome.surface;
  const base = SURFACE_ID[SURFACE.base], patches = SURFACE.patches.map(([name, progress, sc], index) => [SURFACE_ID[name], progress, sc, context.seed + 300 + index]);
  const frozen = context.biome.water.frozen && !context.valley; // the river below the dam runs
  yield* everyCell(layout, (index, positionX, positionY) => {
    const od = outside(context, positionX, positionY), out = od > 0 ? smoothstep(
      ...SURFACE_PAINT.thins.at,
      od + (fbm(positionX / SURFACE_PAINT.thins.size, positionY / SURFACE_PAINT.thins.size, context.seed + 79, 2) - 0.5) * SURFACE_PAINT.thins.torn
    ) * SURFACE_PAINT.thins.by : 0; // fewer and fewer patches out there, or their end would show the map's rectangle from high up
    let surfaceId = base;
    for (const [id, progress, sc, sd] of patches) if (fbm(positionX / sc, positionY / sc, sd, 2) > progress + out) surfaceId = id;
    if (od > 0) {
      const column = index % layout.cols, row = (index / layout.cols) | 0;
      const gx = column > 0 && column < layout.cols - 1 ? (heights[index + 1] - heights[index - 1]) / (2 * layout.cell) : 0;
      const gy = row > 0 && row < layout.rows - 1 ? (heights[index + layout.cols] - heights[index - layout.cols]) / (2 * layout.cell) : 0;
      const slope = Math.hypot(gx, gy), count = fbm(positionX / SURFACE_PAINT.highScale, positionY / SURFACE_PAINT.highScale, context.seed + 77, 2);
      if (slope > SURFACE_PAINT.steep + count * SURFACE_PAINT.steepNoise) surfaceId = SURFACE_ID[SURFACE.steep];
      if (heights[index] > SURFACE.snowline + count * SURFACE_PAINT.snowNoise && heights[index] > SURFACE_PAINT.snowMin) surfaceId = SURFACE_ID.snow;
      else if (heights[index] > SURFACE_PAINT.high + count * SURFACE_PAINT.highNoise) surfaceId = SURFACE_ID[SURFACE.high];
    }
    const wc = context.wclass[index];
    if (wc === WATER_CLASS.BANK) surfaceId = SURFACE_ID[SURFACE.bank];
    else if (wc === WATER_CLASS.SHALLOW) surfaceId = frozen ? SURFACE_ID.ice : SURFACE_ID.shallow;
    else if (wc === WATER_CLASS.DEEP) surfaceId = frozen ? SURFACE_ID.ice : SURFACE_ID.water;
    surfaces[index] = surfaceId;
  });
}

/** Paint a surface (and OR mask bits) under an oriented box or circle. */
export function pave(context: Context, positionX: number, positionY: number, rot: number, hw: number, hh: number, radius: number, surface?: string | null, bits = 0, margin = 0) {
  const id = SURFACE_ID[surface!];
  stampShape(context.grid, positionX, positionY, rot, hw, hh, radius, margin, (index) => {
    if (context.wclass[index] >= WATER_CLASS.SHALLOW || context.lock[index]) return;
    if (surface) context.surface[index] = id;
    context.mask[index] |= bits;
  });
}
