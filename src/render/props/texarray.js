// The texture library's layers as the prop shader samples them, one sampler each: layer albedo (sRGB rgb, alpha) and layer
// surface (normal x, normal y, roughness, ambient occlusion). The library paints and owns them (render/textures.js).
import { PROPS } from '../../config/index.js';

const T = PROPS.textures;

/**
 * Texture arrays for the prop shader, or null when there is no loaded library or the quality turns textures off.
 * Returns { albedo, surface (array textures), scale [1 / tile size per layer], layers }: shared, never dispose them here.
 */
export function createTextureArrays(ctx) {
  return ctx.textures?.propArrays?.() ?? null;
}

/** Layer index (1-based, 0 = none) of each prop surface name. */
export function surfaceLayer(name) {
  const tex = T.surfaces[name];
  return tex ? T.layers.indexOf(tex) + 1 : 0;
}
