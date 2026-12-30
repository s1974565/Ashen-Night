// What falling and breaking things are made of (FX.materials), resolved once: colours, chunk shapes, and how their pieces behave.
import type { Variant } from '../../../config/records.ts';
import { FX, obstacleMaterial } from '../../../config/index.ts';
import { rgb, memo } from '../util.ts';

const CO = FX.collapse;

/** Debris shape name -> its index in FX.debris.shapes. */
export const SHAPE = Object.fromEntries(Object.keys(FX.debris.shapes).map((gain, index) => [gain, index]));
/** Kinds of obstacle with panes in them. */
export const WINDOWED = new Set(FX.windowed);
/** Glass catching the light, and sparks of torn metal. */
export const GLINT = rgb(CO.glints.color, CO.glints.gain);
export const METAL_SPARK = rgb(CO.sparks.color, 2.2);

/** Resolved look of a material: colours as linear RGB, shape indices, flags. */
function resolveMaterial(name: string) {
  const material: Variant<typeof FX.materials[keyof typeof FX.materials]> = FX.materials[name as keyof typeof FX.materials] || FX.materials.concrete;
  return {
    ...material, name, dustC: rgb(material.dust, CO.dustTone), chunkC: rgb(material.chunk), shapeIds: material.shapes.map((shape) => SHAPE[shape] ?? 0),
    dustStyle: { ...FX.dust, c: rgb(material.dust) },
  };
}
export const materialByName = memo(resolveMaterial);
export const materialOf = (kind: string, style?: string) => materialByName(obstacleMaterial(kind, style));
