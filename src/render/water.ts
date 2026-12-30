// Water from map.water: lakes (outline polygons) and rivers (centreline, half width) as meshes at their level (water/meshes.ts), and what goes on beyond the field (water/distant.ts), in a material that
// flows, foams and mirrors (water/material.ts); frozen lakes (frost or ice surface) turn into cracked ice. Moon glints twinkle on it.
import type { GameMap } from '../sim/terrain.ts';
import type { RenderContext, ResolvedLook } from './types.ts';
import type { WaterBody, River } from './water/meshes.ts';
import type * as Three from 'three';
import { RENDER, SURFACE_ID } from '../config/index.ts';
import { polylineDist } from '../core/geom.ts';
import { lerp } from '../core/math.ts';
import { hash2 } from '../core/noise.ts';
import { finishGeometry } from './geometry.ts';
import { twinklePoints, twinkleMaterial } from './sky/twinkle.ts';
import { distant } from './water/distant.ts';
import { MIRRORED, waterMaterial } from './water/material.ts';
import { lakeMesh, riverMesh, weir } from './water/meshes.ts';

type SurfaceAt = (posX: number, posY: number) => number;
interface WaterOptions { hAt: SurfaceAt; sAt: SurfaceAt; env: RenderContext['env']['uniforms']; look: ResolvedLook }
interface Lamp { x: number; y: number; z: number; color: Three.ColorRepresentation; intensity: number }

const waterLook = RENDER.water, GLINT = waterLook.glints, mostLook = waterLook.lamps.most;

/** Step generator: water meshes for one map, { group, lit(lamps), update(time, cam) }. helpers: { hAt, sAt, env, look }. */
export function* buildWater(ctx: RenderContext, map: GameMap, { hAt, sAt, env, look }: WaterOptions) {
  const water: WaterBody[] = [...(map.water ?? []), ...distant(map)];
  const { THREE, materials } = ctx;
  const group = new THREE.Group();
  group.name = 'water';
  const quality = ctx.quality, glintPts = [], dam = map.obstacles.find((obstacle) => obstacle.kind === 'dam');
  MIRRORED.wDam.value.set(dam?.x ?? 0, dam?.y ?? 0, dam?.hh ?? 0, dam?.height ?? 0);
  for (const body of water) {
    const ice = isFrozen(body, sAt, look);
    const cell = body.far ? waterLook.far.cell : quality.waterCell;
    const buf = yield* (body.kind === 'lake' ? lakeMesh(body, cell, hAt) : riverMesh(body, cell, hAt));
    if (!buf.index.length) continue;
    if (body.kind === 'river' && body.sluice) weir(buf, body, water);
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
    const count = glintPts.length / 3, size = new Float32Array(count), phase = new Float32Array(count);
    for (let index = 0; index < count; index++) { size[index] = lerp(GLINT.size[0], GLINT.size[1], hash2(index, 3, 3)); phase[index] = hash2(index, 4, 3) * 100; }
    glints = twinklePoints(THREE, new Float32Array(glintPts), size, phase, materials.keep('water-glints',
      () => twinkleMaterial(THREE, { color: GLINT.color, map: materials.textures.softDot, attenuate: true, sharp: GLINT.sharp, speed: GLINT.speed })));
    glints.material.uniforms.gain.value = 1 - look.cloudy * GLINT.overcast;
    group.add(glints);
  }
  let lamps: Lamp[] = [];
  /** The lamps nearest to the eye are mirrored in it. */
  function light(cam: Three.Vector3) {
    const { wLampAt, wLampCol } = MIRRORED, away = (lamp: Lamp) => (lamp.x - cam.x) ** 2 + (lamp.z - cam.z) ** 2;
    if (lamps.length > mostLook) lamps.sort((first, second) => away(first) - away(second));
    for (let index = 0; index < mostLook; index++) {
      const lamp = lamps[index];
      if (lamp) wLampAt.value[index].set(lamp.x, lamp.y, lamp.z);
      if (lamp) wLampCol.value[index].set(lamp.color).multiplyScalar(lamp.intensity * waterLook.lamps.gain);
      else wLampCol.value[index].setRGB(0, 0, 0);
    }
  }
  return {
    group,
    /** The lamps [{x, y, z, color, intensity}] that stand near it, once they are built. */
    lit(all: Lamp[]) {
      const rivers = water.filter((second): second is River => second.kind === 'river' && !second.far);
      lamps = rivers.length ? all.filter((lamp) => rivers.some((radius) => lamp.y > radius.level && polylineDist(radius.pts, lamp.x, lamp.z) < radius.half + waterLook.lamps.beside)).map((lamp) => ({ ...lamp })) : [];
    },
    /** Glints twinkle; the surface itself animates from the shared gEnv time. */
    update(time: number, cam: Three.Vector3) {
      light(cam);
      if (!glints) return;
      glints.material.uniforms.time.value = time;
      glints.material.uniforms.pixelRatio.value = ctx.renderer.getPixelRatio();
    },
  };
}

/** A lake freezes over in frost, and any water body whose bed the surface grid marks mostly as ice. */
function isFrozen(body: WaterBody, sAt: SurfaceAt, look: ResolvedLook) {
  if (body.far) return false;
  const pts = body.kind === 'lake' ? body.poly : body.pts;
  let ice = 0, count = 0;
  for (const [posX, posY] of pts) { count++; if (sAt(posX, posY) === SURFACE_ID.ice) ice++; }
  return ice / Math.max(1, count) > waterLook.ice.from || (look.biome === 'frost' && body.kind === 'lake');
}
