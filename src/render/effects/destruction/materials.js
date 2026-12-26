// What falling and breaking things are made of (FX.materials), resolved once: colours, chunk shapes, and how their pieces behave.
import { FX, obstacleMaterial } from '../../../config/index.js';
import { rgb, memo } from '../util.js';

const CO = FX.collapse;

/** Debris shape name -> its index in FX.debris.shapes. */
export const SHAPE = Object.fromEntries(Object.keys(FX.debris.shapes).map((k, i) => [k, i]));
/** Kinds of obstacle with panes in them. */
export const WINDOWED = new Set(FX.windowed);
/** Glass catching the light, and sparks of torn metal. */
export const GLINT = rgb(CO.glints.color, CO.glints.gain);
export const METAL_SPARK = rgb(CO.sparks.color, 2.2);

/** Resolved look of a material: colours as linear RGB, shape indices, flags. */
function resolveMaterial(name) {
  const m = FX.materials[name] || FX.materials.concrete;
  return {
    ...m, name, dustC: rgb(m.dust, CO.dustTone), chunkC: rgb(m.chunk), shapeIds: m.shapes.map((s) => SHAPE[s] ?? 0),
    dustStyle: { ...FX.dust, c: rgb(m.dust) },
  };
}
export const materialByName = memo(resolveMaterial);
export const materialOf = (kind, style) => materialByName(obstacleMaterial(kind, style));
