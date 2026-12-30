import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { BuildPieces } from './builder.ts';
import type { Shading } from './shader.ts';
// Small prop systems: pooled warm point lights, glow halos (hidden with their object), and smoke/fire/spark puffs.
import { PROPS } from '../../config/index.ts';
import { approach, dist2, lerp } from '../../core/math.ts';
import { valueNoise } from '../../core/noise.ts';
import { prefixUploader } from '../geometry.ts';
import { STATE_W, TEXELS } from './patterns.ts';

export interface FlashPoint { x: number; y: number; z: number; pid?: number }
export interface LightCandidate extends FlashPoint {
  color?: Three.ColorRepresentation; intensity?: number; distance?: number; flicker?: boolean;
}
export interface Halo extends FlashPoint { size: number; color: Three.ColorRepresentation; alpha?: number }
interface SparkSource extends FlashPoint { next?: number; spread?: number; h?: number }
export interface Emitter extends SparkSource { smoke: number; fire?: number; spread: number; h: number; smokeAcc?: number; fireAcc?: number }
export interface Steam extends FlashPoint { spread: number; rate: number; h: number; acc?: number }
export interface Spinner extends FlashPoint { yaw: number; speed: number; pid: number; chunk: string; fn: BuildPieces }
export interface Cone { pid: number; chunk: string; from: number; count: number }
interface PuffConfig {
  max: number; color: number; glow?: number; scatter?: number; gravity?: number; rise: number; life: number; size: readonly number[]; alpha: number;
}

const props = PROPS;

/**
 * Soft round points with per-point size (world units), alpha and colour, fogged. With `state` (prop shading) each point
 * carries an object slot and vanishes once that object starts to collapse. setScale() each frame keeps sizes in world units.
 */
function softPointsMaterial(ctx: RenderContext, { additive, color = swatch.white, state = null }: { additive: boolean; color?: Three.ColorRepresentation; state?: Shading | null }) {
  const { THREE, materials } = ctx;
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTint: { value: new THREE.Color(color) }, map: { value: null }, scale: { value: 400 }, gain: { value: 1 } }]);
  if (state) Object.assign(uniforms, { uPState: state.uniforms.uPState, uPTime: state.uniforms.uPTime });
  const mat = new THREE.ShaderMaterial({
    uniforms,
    defines: state ? { STATE: '' } : {},
    vertexShader: /* glsl */`
      attribute float size; attribute float alpha; attribute vec3 color; attribute float pid;
      uniform float scale; varying float vAlpha; varying vec3 vColor;
      #ifdef STATE
        uniform highp sampler2D uPState; uniform float uPTime;
      #endif
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vAlpha = alpha;
        vColor = color;
        float s = size;
        #ifdef STATE
          int i = int(pid + 0.5) * ${TEXELS} + 1;
          float st = texelFetch(uPState, ivec2(i % ${STATE_W}, i / ${STATE_W}), 0).x;
          if (st > -0.5 && uPTime >= st) s = 0.0;
        #endif
        gl_PointSize = s * scale / max(-mvPosition.z, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint; uniform sampler2D map; uniform float gain; varying float vAlpha; varying vec3 vColor;
      #include <fog_pars_fragment>
      void main() {
        float a = texture2D(map, gl_PointCoord).a * vAlpha * gain;
        vec3 c = uTint * vColor;
        gl_FragColor = vec4(c, a); // added light too: the haze then colours the glow and not the square around it
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.uniforms.map.value = materials.textures.softDot;
  const setScale = () => {
    mat.uniforms.scale.value = ctx.renderer.domElement.height / (2 * Math.tan((ctx.camera.fov * Math.PI) / 360));
  };
  return Object.assign(mat, { setScale });
}

function pointsGeometry(THREE: typeof Three, count: number, dynamic: boolean) {
  const geo = new THREE.BufferGeometry<Record<string, Three.BufferAttribute>>();
  for (const [name, itemSize] of [['position', 3], ['size', 1], ['alpha', 1], ['color', 3], ['pid', 1]] as const) {
    const attr = new THREE.BufferAttribute(new Float32Array(Math.max(1, count) * itemSize), itemSize);
    if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
    if (name === 'color' && !dynamic) attr.array.fill(1);
    geo.setAttribute(name, attr);
  }
  return geo;
}

/** Fold a lamp's light cone once the object collapses. Cones don't use the state texture. */
export function createCones(cones: Cone[], meshes: Three.Mesh[]) {
  const lit = cones.filter((cone) => cone.pid);
  if (!lit.length) return null;
  const positions = new Map<string, Three.BufferAttribute>();
  for (const mesh of meshes) {
    if (!mesh.name.endsWith(':cone')) continue;
    const position = mesh.geometry.attributes.position;
    if ('addUpdateRange' in position) positions.set(mesh.name, position);
  }

  return function update(alive: (item: Cone) => boolean) {
    for (let index = lit.length - 1; index >= 0; index--) {
      const cone = lit[index];
      if (alive(cone)) continue;
      const { chunk, from, count } = cone;
      const position = positions.get(`props:${chunk}:cone`);
      if (!position) throw new Error(`Missing cone geometry for chunk ${chunk}`);
      for (let vertex = from + 1; vertex < from + count; vertex++) {
        position.array.copyWithin(vertex * 3, from * 3, from * 3 + 3);
      }
      position.addUpdateRange(from * 3, count * 3);
      position.needsUpdate = true;
      lit.splice(index, 1);
    }
  };
}

/** Additive glow halos in one draw call: lamps, signs, aviation lights (gain animated by the caller). */
export function createHalos(ctx: RenderContext, items: Halo[], state: Shading, name: string) {
  const { THREE } = ctx;
  const geo = pointsGeometry(THREE, items.length, false);
  const color = new THREE.Color(), attributes = geo.attributes;
  items.forEach((halo, index) => {
    attributes.position.array.set([halo.x, halo.y, halo.z], index * 3);
    attributes.size.array[index] = halo.size * props.halo.size;
    attributes.alpha.array[index] = (halo.alpha ?? 0.7) * props.halo.alpha;
    color.set(halo.color);
    attributes.color.array.set([color.r, color.g, color.b], index * 3);
    attributes.pid.array[index] = halo.pid ?? 0;
  });
  geo.setDrawRange(0, items.length);
  geo.computeBoundingSphere();
  const pts = new THREE.Points(geo, softPointsMaterial(ctx, { additive: true, state }));
  pts.frustumCulled = false;
  pts.name = name;
  pts.visible = items.length > 0;
  return pts;
}

/** Pool of soft round particles that rise (or fall with cfg.gravity) and fade; smoke blends normally, fire and sparks add. */
export function createPuffs(ctx: RenderContext, cfg: PuffConfig, additive: boolean, wind: number[]) {
  const { THREE } = ctx;
  const count = cfg.max;
  const geo = pointsGeometry(THREE, count, true);
  geo.attributes.color.array.fill(1);
  const { position, size, alpha } = geo.attributes;
  const pos = position.array;
  const upload = prefixUploader([position, size, alpha]);
  geo.setDrawRange(0, 0);
  const vel = new Float32Array(count * 3), age = new Float32Array(count).fill(1e9), life = new Float32Array(count).fill(1);
  const mat = softPointsMaterial(ctx, { additive, color: new THREE.Color(cfg.color).multiplyScalar(cfg.glow ?? 1) });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const scatter = cfg.scatter ?? 14, gravity = cfg.gravity ?? 0;
  // Keep the ring order for blending. Only the unused tail can be omitted.
  let head = 0, limit = 0;
  return {
    points,
    /** True when (x, z) is within r of the camera on the ground plane. */
    near: (posX: number, posZ: number, radius: number) => dist2(posX, posZ, ctx.camera.position.x, ctx.camera.position.z) < radius * radius,
    emit(posX: number, posY: number, posZ: number, spread: number) {
      const index = head;
      head = (head + 1) % count;
      pos[index * 3] = posX + (Math.random() - 0.5) * spread;
      pos[index * 3 + 1] = posY;
      pos[index * 3 + 2] = posZ + (Math.random() - 0.5) * spread;
      vel[index * 3] = (Math.random() - 0.5) * scatter;
      vel[index * 3 + 1] = cfg.rise * (0.7 + Math.random() * 0.6);
      vel[index * 3 + 2] = (Math.random() - 0.5) * scatter;
      age[index] = 0;
      life[index] = cfg.life * (0.7 + Math.random() * 0.6);
      limit = Math.max(limit, index + 1);
    },
    update(dt: number) {
      if (!limit) return;
      mat.setScale();
      let end = 0;
      for (let index = 0; index < limit; index++) {
        if (age[index] >= life[index]) {
          alpha.array[index] = 0;
          continue;
        }
        end = index + 1;
        age[index] += dt;
        const progress = Math.min(1, age[index] / life[index]);
        vel[index * 3 + 1] -= gravity * dt;
        for (let column = 0; column < 3; column++) pos[index * 3 + column] += (vel[index * 3 + column] + wind[column] * progress) * dt;
        size.array[index] = lerp(cfg.size[0], cfg.size[1], Math.sqrt(progress));
        alpha.array[index] = Math.min(1, progress * 6) * (1 - progress) * cfg.alpha;
      }
      limit = end;
      geo.setDrawRange(0, limit);
      upload(limit);
    },
  };
}

/**
 * A fixed number of real point lights given to the warm sources nearest the camera; they fade instead of popping.
 * `alive(c)` filters candidates (lights of destroyed objects go out).
 */
export function createLightPool(ctx: RenderContext, count: number, alive: (item: { pid?: number }) => boolean) {
  const { THREE } = ctx;
  const lightPool = props.lightPool;
  const group = new THREE.Group();
  const slots = Array.from({ length: count }, (): {
    light: Three.PointLight; cand: LightCandidate | null; level: number; leaving: boolean;
  } => {
    const light = new THREE.PointLight(lightPool.color, 0, lightPool.distance, lightPool.decay);
    group.add(light);
    return { light, cand: null, level: 0, leaving: false };
  });
  let timer = 0;
  const wanted = new Set<LightCandidate>(), near: LightCandidate[] = [];
  const distances = new Float64Array(count);

  // Keep only the nearest candidates, with earlier lamps first on equal distances.
  function gather(list: LightCandidate[], cam: Three.Vector3) {
    const rangeSquared = lightPool.range * lightPool.range;
    for (const candidate of list) {
      const distance = dist2(candidate.x, candidate.z, cam.x, cam.z);
      if (!(distance < rangeSquared) || !alive(candidate)) continue;
      let index = near.length;
      while (index > 0 && distance < distances[index - 1]) {
        if (index < count) {
          near[index] = near[index - 1];
          distances[index] = distances[index - 1];
        }
        index--;
      }
      if (index < count) {
        near[index] = candidate;
        distances[index] = distance;
      }
    }
  }

  function retarget(statics: LightCandidate[], dynamics: LightCandidate[], cam: Three.Vector3) {
    near.length = 0;
    gather(statics, cam);
    gather(dynamics, cam);
    wanted.clear();
    for (const candidate of near) wanted.add(candidate);
    for (const slot of slots) slot.leaving = !slot.cand || !wanted.has(slot.cand);
    for (const candidate of wanted) {
      if (slots.some((slot) => slot.cand === candidate)) continue;
      const free = slots.find((slot) => !slot.cand) || slots.find((slot) => slot.leaving && slot.level < 0.05);
      if (free) Object.assign(free, { cand: candidate, level: 0, leaving: false });
    }
  }

  return {
    group,
    update(statics: LightCandidate[], dynamics: LightCandidate[], cam: Three.Vector3, dt: number, time: number) {
      timer -= dt;
      if (timer <= 0) { timer = lightPool.retarget; retarget(statics, dynamics, cam); }
      for (let index = 0; index < slots.length; index++) {
        const slot = slots[index];
        if (slot.cand && !alive(slot.cand)) slot.leaving = true;
        slot.level += ((slot.leaving ? 0 : 1) - slot.level) * approach(6, dt);
        if (slot.leaving && slot.level < 0.02) slot.cand = null;
        const candidate = slot.cand;
        if (!candidate) { slot.light.intensity = 0; continue; }
        const flick = candidate.flicker ? 0.7 + 0.3 * valueNoise(time * props.wreck.flicker, index * 13) : 1;
        slot.light.position.set(candidate.x, candidate.y, candidate.z);
        slot.light.color.set(candidate.color ?? lightPool.color);
        slot.light.intensity = lightPool.intensity * (candidate.intensity ?? 1) * slot.level * flick;
        slot.light.distance = lightPool.distance * (candidate.distance ?? 1);
      }
    },
  };
}

/** Count down each source's timer and fire a burst of sparks near the camera; sources without a timer are skipped. */
export function burstSparks(sources: SparkSource[], dt: number, sparks: ReturnType<typeof createPuffs>) {
  for (const src of sources) {
    if (src.next === undefined || (src.next -= dt) > 0) continue;
    src.next = props.spark.every * (0.4 + Math.random() * 1.2);
    if (!sparks.near(src.x, src.z, props.spark.range)) continue;
    const posY = src.h !== undefined ? src.y + src.h * 0.7 : src.y;
    for (let index = 0; index < props.spark.count; index++) sparks.emit(src.x, posY, src.z, (src.spread ?? 2) * 0.3);
  }
}
