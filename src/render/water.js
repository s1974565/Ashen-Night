// Water from map.water: lakes (outline polygons) and rivers (centreline, half width) as meshes at their level (water/meshes.js), and what goes on beyond the field (water/distant.js), in a material that
// flows, foams and mirrors (water/material.js); frozen lakes (frost or ice surface) turn into cracked ice. Moon glints twinkle on it.
import { RENDER, SURFACE_ID } from '../config/index.js';
import { polylineDist } from '../core/geom.js';
import { lerp } from '../core/math.js';
import { hash2 } from '../core/noise.js';
import { finishGeometry } from './geometry.js';
import { twinklePoints, twinkleMaterial } from './sky/twinkle.js';
import { distant } from './water/distant.js';
import { MIRRORED, waterMaterial } from './water/material.js';
import { lakeMesh, riverMesh, weir } from './water/meshes.js';

const W = RENDER.water, GLINT = W.glints, N = W.lamps.most;

/** Step generator: water meshes for one map, { group, lit(lamps), update(time, cam) }. helpers: { hAt, sAt, env, look }. */
export function* buildWater(ctx, map, { hAt, sAt, env, look }) {
  const water = [...(map.water ?? []), ...distant(map)];
  const { THREE, materials } = ctx;
  const group = new THREE.Group();
  group.name = 'water';
  const Q = ctx.quality, glintPts = [], dam = map.obstacles.find((o) => o.kind === 'dam');
  MIRRORED.wDam.value.set(dam?.x ?? 0, dam?.y ?? 0, dam?.hh ?? 0, dam?.height ?? 0);
  for (const body of water) {
    const ice = isFrozen(body, sAt, look);
    const buf = yield* (body.kind === 'lake' ? lakeMesh : riverMesh)(body, body.far ? W.far.cell : Q.waterCell, hAt);
    if (!buf.index.length) continue;
    if (body.sluice) weir(buf, body, water);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    geo.setAttribute('wdepth', new THREE.Float32BufferAttribute(buf.depth, 1));
    geo.setAttribute('wuv', new THREE.Float32BufferAttribute(buf.uv, 2));
    geo.setAttribute('wflow', new THREE.Float32BufferAttribute(buf.flow, 4));
    geo.setAttribute('wwild', new THREE.Float32BufferAttribute(buf.wild, 1));
    geo.setIndex(buf.index);
    yield* finishGeometry(THREE, geo);
    const mesh = new THREE.Mesh(geo, materials.keep(ice ? 'ice' : body.far ? 'water-far' : 'water', () => waterMaterial(THREE, materials, { ...env, ...MIRRORED }, ice, body.far)));
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    mesh.name = body.kind;
    group.add(mesh);
    if (!ice) glintPts.push(...buf.glints);
    yield;
  }
  let glints = null;
  if (glintPts.length && look.time !== 'dusk') {
    const n = glintPts.length / 3, size = new Float32Array(n), phase = new Float32Array(n);
    for (let i = 0; i < n; i++) { size[i] = lerp(...GLINT.size, hash2(i, 3, 3)); phase[i] = hash2(i, 4, 3) * 100; }
    glints = twinklePoints(THREE, new Float32Array(glintPts), size, phase, materials.keep('water-glints',
      () => twinkleMaterial(THREE, { color: GLINT.color, map: materials.textures.softDot, attenuate: true, sharp: GLINT.sharp, speed: GLINT.speed })));
    glints.material.uniforms.gain.value = 1 - look.cloudy * GLINT.overcast;
    group.add(glints);
  }
  let lamps = [];
  /** The lamps nearest to the eye are mirrored in it. */
  function light(cam) {
    const { wLampAt, wLampCol } = MIRRORED, away = (l) => (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2;
    if (lamps.length > N) lamps.sort((a, b) => away(a) - away(b));
    for (let i = 0; i < N; i++) {
      const l = lamps[i];
      if (l) wLampAt.value[i].set(l.x, l.y, l.z);
      if (l) wLampCol.value[i].set(l.color).multiplyScalar(l.intensity * W.lamps.gain);
      else wLampCol.value[i].setRGB(0, 0, 0);
    }
  }
  return {
    group,
    /** The lamps [{x, y, z, color, intensity}] that stand near it, once they are built. */
    lit(all) {
      const rivers = water.filter((b) => b.kind === 'river' && !b.far);
      lamps = rivers.length ? all.filter((l) => rivers.some((r) => l.y > r.level && polylineDist(r.pts, l.x, l.z) < r.half + W.lamps.beside)).map((l) => ({ ...l })) : [];
    },
    /** Glints twinkle; the surface itself animates from the shared gEnv time. */
    update(t, cam) {
      light(cam);
      if (!glints) return;
      glints.material.uniforms.time.value = t;
      glints.material.uniforms.pixelRatio.value = ctx.renderer.getPixelRatio();
    },
  };
}

/** A lake freezes over in frost, and any water body whose bed the surface grid marks mostly as ice. */
function isFrozen(body, sAt, look) {
  if (body.far) return false;
  const pts = body.poly || body.pts;
  let ice = 0, n = 0;
  for (const [x, y] of pts) { n++; if (sAt(x, y) === SURFACE_ID.ice) ice++; }
  return ice / Math.max(1, n) > W.ice.from || (look.biome === 'frost' && body.kind === 'lake');
}
