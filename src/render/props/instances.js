// Instanced templates for repeated small things (trees, bushes, crops, vehicles, street furniture). Each template is
// modelled once by the builder (full detail and an optional low-detail version); placements are kept on the CPU and
// compacted into InstancedMeshes every few frames: frustum culled, near ones full detail, far ones low detail, beyond
// the template's LOD range hidden. Every instance carries an object slot (aIPid) so it sways and collapses like merged props.
import { PROPS } from '../../config/index.js';
import { prefixUploader } from '../geometry.js';
import { createSight } from '../sight.js';
import { createBuilder, meshesFrom } from './builder.js';

const I = PROPS.instances;
const STRIDE = 24; // matrix 16, colour 3, slot 1, centre x y z, radius

/** Template registry and placement lists; buildMeshes() makes the meshes, update() compacts them for the camera. lodScale shortens LOD ranges. */
export function createInstances(ctx, shading, lodScale = 1) {
  const { THREE } = ctx;
  const defs = new Map();
  const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  const sight = createSight();
  const lastFwd = new THREE.Vector3(), fwd = new THREE.Vector3(), lastPos = new THREE.Vector3(1e9, 0, 0);
  let timer = 0;

  function* buildModel(fn, key) {
    const b = createBuilder(ctx);
    let seed = 7;
    for (let i = 0; i < key.length; i++) seed = (Math.imul(seed, 31) + key.charCodeAt(i)) | 0;
    b.begin(0, 0, 0, 0, { chunk: 'tpl', seed });
    fn(b);
    yield;
    return yield* b.buildGeometries();
  }

  /** A level: shared instance attributes for every bucket mesh of one template detail. */
  function level(geoms, n, cast, key) {
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16);
    const color = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const pid = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    for (const a of [matrix, color, pid]) a.setUsage(THREE.DynamicDrawUsage);
    const meshes = meshesFrom(ctx, shading.instanced, geoms).map((m) => {
      m.geometry.setAttribute('aIPid', pid);
      const im = new THREE.InstancedMesh(m.geometry, m.material, n);
      im.instanceMatrix = matrix;
      im.instanceColor = color;
      im.customDepthMaterial = m.customDepthMaterial;
      im.castShadow = cast && m.castShadow;
      im.receiveShadow = m.receiveShadow;
      im.frustumCulled = false;
      im.count = 0;
      im.visible = false;
      im.name = `props:${key}:${m.name.split(':').pop()}`;
      return im;
    });
    return { matrix: matrix.array, color: color.array, pid: pid.array, upload: prefixUploader([matrix, color, pid]), meshes, n: 0 };
  }

  return {
    /** Make a template (once per key): lod class (PROPS.instances.lod key), cast shadows, model(b) and optional low(b). */
    *buildTemplate(key, { lod, cast = true, model, low }) {
      defs.set(key, { key, lod: (I.lod[lod] ?? I.lod.small).map((v) => v * lodScale), cast, items: [], data: null, levels: null,
        full: yield* buildModel(model, key), low: low ? yield* buildModel(low, key + 'L') : null });
    },
    has: (key) => defs.has(key),
    /** Place one instance: position (three.js), yaw, scale (sx, sy, sz), slot, tint (hex or undefined), world bounding radius. */
    add(key, x, y, z, yaw, sx, sy, sz, slot = 0, tint, radius = 20) {
      const d = defs.get(key);
      q.setFromAxisAngle(UP, yaw);
      tmp.compose(p.set(x, y, z), q, s.set(sx, sy, sz));
      c.set(tint ?? 0xffffff);
      d.items.push(...tmp.elements, c.r, c.g, c.b, slot, x, y + radius * 0.6, z, radius);
    },
    /** Build the InstancedMeshes into `group`. */
    *buildMeshes(group) {
      for (const d of defs.values()) {
        const n = d.items.length / STRIDE;
        d.data = new Float32Array(d.items);
        d.items = null;
        yield;
        d.levels = [level(d.full, n, d.cast, d.key)];
        if (d.low) d.levels.push(level(d.low, n, d.cast, d.key + 'L'));
        for (const lv of d.levels) for (const m of lv.meshes) group.add(m);
        yield;
      }
    },
    /** Re-cull and re-LOD when the camera moved or turned, see PROPS.instances. */
    update(camera, dt) {
      timer -= dt;
      camera.getWorldDirection(fwd);
      const moved = lastPos.distanceToSquared(camera.position) > I.moved * I.moved || fwd.dot(lastFwd) < I.turned;
      if ((timer > 0 || !moved) && timer > -I.stale) return;
      timer = I.every;
      lastPos.copy(camera.position);
      lastFwd.copy(fwd);
      sight.aim(camera);
      const cx = camera.position.x, cz = camera.position.z;
      for (const d of defs.values()) {
        const [near, far] = d.lod, n2 = near * near, f2 = far * far, D = d.data, lv0 = d.levels[0], lv1 = d.levels[1] ?? lv0;
        lv0.n = 0;
        lv1.n = 0;
        for (let i = 0; i < D.length; i += STRIDE) {
          const dx = D[i + 20] - cx, dz = D[i + 22] - cz, d2 = dx * dx + dz * dz;
          if (d2 > f2) continue;
          if (!sight.sees(D[i + 20], D[i + 21], D[i + 22], D[i + 23] + I.margin)) continue;
          const lv = d2 < n2 ? lv0 : lv1, k = lv.n++;
          for (let j = 0, at = k * 16; j < 16; j++) lv.matrix[at + j] = D[i + j];
          for (let j = 0, at = k * 3; j < 3; j++) lv.color[at + j] = D[i + 16 + j];
          lv.pid[k] = D[i + 19];
        }
        for (const lv of d.levels) {
          lv.upload(lv.n);
          for (const m of lv.meshes) { m.count = lv.n; m.visible = lv.n > 0; }
        }
      }
    },
    /** Instance and template counts (perf overlay / harness). */
    stats() {
      let templates = 0, instances = 0, drawn = 0;
      for (const d of defs.values()) {
        templates++;
        instances += d.data.length / STRIDE;
        for (const lv of d.levels) drawn += lv.n;
      }
      return { templates, instances, drawn };
    },
  };
}
