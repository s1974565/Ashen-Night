import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { Builder, PropGeometry, BuildPieces } from './builder.ts';
import type { Shading } from './shader.ts';
// Instanced templates for repeated small things (trees, bushes, crops, vehicles, street furniture). Each template is
// modelled once by the builder (full detail and an optional low-detail version); placements are kept on the CPU and
// compacted into InstancedMeshes every few frames: frustum culled, near ones full detail, far ones low detail, beyond
// the template's LOD range hidden. Every instance carries an object slot (aIPid) so it sways and collapses like merged props.
import { PROPS } from '../../config/index.ts';
import { prefixUploader } from '../geometry.ts';
import { createSight } from '../sight.ts';
import { createBuilder, meshesFrom } from './builder.ts';

interface TemplateOptions { lod: string; cast?: boolean; model: BuildPieces; low?: BuildPieces }
interface Template {
  lod: number[];
  cast: boolean;
  items: number[];
  full: PropGeometry[];
  low: PropGeometry[] | null;
}
interface InstanceSet {
  nearSquared: number;
  farSquared: number;
  data: Float32Array;
  levels: InstanceLevel[];
}
interface InstanceLevel {
  matrix: Three.TypedArray;
  color: Three.TypedArray;
  pid: Three.TypedArray;
  upload: (count: number) => void;
  meshes: Three.InstancedMesh[];
  count: number;
}

const sceneInstances = PROPS.instances;
const lodRanges: Record<string, number[]> = sceneInstances.lod;
const STRIDE = 24; // matrix 16, colour 3, slot 1, centre x y z, radius

/** Template registry and placement lists; buildMeshes() makes the meshes, update() compacts them for the camera. lodScale shortens LOD ranges. */
export function createInstances(ctx: RenderContext, shading: Shading, lodScale = 1) {
  const { THREE } = ctx;
  const templates = new Map<string, Template>();
  const sets: InstanceSet[] = [];
  const tmp = new THREE.Matrix4(), rotation = new THREE.Quaternion(), vector = new THREE.Vector3(), localVector = new THREE.Vector3(), localColor = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  const sight = createSight();
  const lastFwd = new THREE.Vector3(), fwd = new THREE.Vector3(), lastPos = new THREE.Vector3(1e9, 0, 0);
  let timer = 0;

  function* buildModel(fn: (builder: Builder) => void, key: string) {
    const builder = createBuilder(ctx);
    let seed = 7;
    for (let index = 0; index < key.length; index++) seed = (Math.imul(seed, 31) + key.charCodeAt(index)) | 0;
    builder.begin(0, 0, 0, 0, { chunk: 'tpl', seed });
    fn(builder);
    yield;
    return yield* builder.buildGeometries();
  }

  /** A level: shared instance attributes for every bucket mesh of one template detail. */
  function level(geoms: PropGeometry[], count: number, cast: boolean, key: string) {
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16);
    const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    const pid = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    for (const attribute of [matrix, color, pid]) attribute.setUsage(THREE.DynamicDrawUsage);
    const meshes = meshesFrom(ctx, shading.instanced, geoms).map((mesh) => {
      mesh.geometry.setAttribute('aIPid', pid);
      // The bucket borrows the level's buffers. Avoid creating and filling its own matrices.
      const instances = new THREE.InstancedMesh(mesh.geometry, mesh.material, 0);
      instances.instanceMatrix = matrix;
      instances.instanceColor = color;
      instances.customDepthMaterial = mesh.customDepthMaterial;
      instances.castShadow = cast && mesh.castShadow;
      instances.receiveShadow = mesh.receiveShadow;
      instances.frustumCulled = false;
      instances.visible = false;
      instances.name = `props:${key}:${mesh.name.split(':').pop()}`;
      return instances;
    });
    return { matrix: matrix.array, color: color.array, pid: pid.array, upload: prefixUploader([matrix, color, pid]), meshes, count: 0 };
  }

  return {
    /** Make a template (once per key): lod class (PROPS.instances.lod key), cast shadows, model(b) and optional low(b). */
    *buildTemplate(key: string, { lod, cast = true, model, low }: TemplateOptions) {
      const ranges = lodRanges[lod] ?? sceneInstances.lod.small;
      templates.set(key, {
        lod: ranges.map((distance) => distance * lodScale),
        cast, items: [],
        full: yield* buildModel(model, key),
        low: low ? yield* buildModel(low, key + 'L') : null,
      });
    },
    has: (key: string) => templates.has(key),
    /** Place one instance: position (three.js), yaw, scale (sx, sy, sz), slot, tint (hex or undefined), world bounding radius. */
    add(key: string, posX: number, posY: number, posZ: number, yaw: number, sx: number, sy: number, sz: number, slot = 0, tint: number | undefined, radius = 20) {
      const definition = templates.get(key);
      if (!definition) throw new Error(`Unknown prop template ${key}`);
      rotation.setFromAxisAngle(UP, yaw);
      tmp.compose(vector.set(posX, posY, posZ), rotation, localVector.set(sx, sy, sz));
      localColor.set(tint ?? swatch.white);
      definition.items.push(...tmp.elements, localColor.r, localColor.g, localColor.b, slot, posX, posY + radius * 0.6, posZ, radius);
    },
    /** Build the InstancedMeshes into `group`. */
    *buildMeshes(group: Three.Group) {
      for (const [key, template] of templates) {
        const data = new Float32Array(template.items);
        const count = data.length / STRIDE;
        const [near, far] = template.lod;
        templates.delete(key);
        yield;
        const levels = [level(template.full, count, template.cast, key)];
        if (template.low) levels.push(level(template.low, count, template.cast, key + 'L'));
        for (const detail of levels) for (const mesh of detail.meshes) group.add(mesh);
        sets.push({ data, nearSquared: near * near, farSquared: far * far, levels });
        yield;
      }
    },
    /** Re-cull and re-LOD when the camera moved or turned, see PROPS.instances. */
    update(camera: Three.PerspectiveCamera, dt: number) {
      timer -= dt;
      camera.getWorldDirection(fwd);
      const moved = lastPos.distanceToSquared(camera.position) > sceneInstances.moved * sceneInstances.moved || fwd.dot(lastFwd) < sceneInstances.turned;
      if ((timer > 0 || !moved) && timer > -sceneInstances.stale) return;
      timer = sceneInstances.every;
      lastPos.copy(camera.position);
      lastFwd.copy(fwd);
      sight.aim(camera);
      const cx = camera.position.x, cz = camera.position.z;
      for (const { nearSquared, farSquared, data, levels } of sets) {
        const full = levels[0], low = levels[1] ?? full;
        full.count = low.count = 0;
        for (let index = 0; index < data.length; index += STRIDE) {
          const dx = data[index + 20] - cx, dz = data[index + 22] - cz;
          const distanceSquared = dx * dx + dz * dz;
          if (distanceSquared > farSquared) continue;
          if (!sight.sees(data[index + 20], data[index + 21], data[index + 22], data[index + 23] + sceneInstances.margin)) continue;
          const detail = distanceSquared < nearSquared ? full : low;
          const offset = detail.count++;
          for (let row = 0, at = offset * 16; row < 16; row++) detail.matrix[at + row] = data[index + row];
          for (let row = 0, at = offset * 3; row < 3; row++) detail.color[at + row] = data[index + 16 + row];
          detail.pid[offset] = data[index + 19];
        }
        for (const detail of levels) {
          detail.upload(detail.count);
          for (const mesh of detail.meshes) {
            mesh.count = detail.count;
            mesh.visible = detail.count > 0;
          }
        }
      }
    },
    /** Instance and template counts (perf overlay / harness). */
    stats() {
      let instances = 0, drawn = 0;
      for (const { data, levels } of sets) {
        instances += data.length / STRIDE;
        for (const detail of levels) drawn += detail.count;
      }
      return { templates: sets.length, instances, drawn };
    },
  };
}
