import * as swatch from '../../theme/materials.ts';
import type { RenderContext } from '../types.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FX, RENDER, VISUALS } from '../../config/index.ts';
import { memo } from './util.ts';

/**
 * A few pooled point lights shared by every effect. Where all are taken, the one that does least for the eye makes way, and only for one that does more: else sources that
 * burn on would take each other's place in every frame, and all of them flicker. `uniforms` mirrors them for shaders
 * (uFxLP: position + reach, uFxLC: colour × level) so effect smoke can be lit by the same blasts and fires.
 */
interface Slot { light: THREE.PointLight; level: number; life: number; t: number; key: unknown }

export function createLights(scene: Three.Scene, count: number, eye: Three.Vector3) {
  const lightsLook = VISUALS.lights;
  const pool: Slot[] = [];
  const uniforms = {
    uFxLP: { value: Array.from({ length: count }, () => new THREE.Vector4(0, -1e5, 0, 1)) },
    uFxLC: { value: Array.from({ length: count }, () => new THREE.Color(0, 0, 0)) },
  };
  for (let index = 0; index < count; index++) {
    const light = new THREE.PointLight(swatch.white, 0, 100, lightsLook.decay ?? 1);
    scene.add(light);
    pool.push({ light, level: 0, life: 1, t: 1, key: null });
  }
  const parsed = memo((css: Three.ColorRepresentation) => new THREE.Color(css));
  const left = (slot: Slot) => slot.level * Math.max(0, 1 - slot.t / slot.life);
  /** What `level` at (x, y, z), so far reaching, does for the eye. */
  const worth = (level: number, posX: number, posY: number, posZ: number, reach: number) => (level * reach) / (reach + Math.hypot(posX - eye.x, posY - eye.y, posZ - eye.z));
  return {
    uniforms, size: count,
    /** Flash a light: level fades to 0 over life. A key keeps refreshing the same slot (continuous sources). */
    pulse(posX: number, posY: number, posZ: number, color: Three.ColorRepresentation, level: number, distance: number, life: number, key: unknown = null) {
      if (!pool.length || !Number.isFinite(posX + posY + posZ + level + distance + life) || level <= 0 || distance <= 0 || life <= 0) return;
      let slot = key ? pool.find((entry) => entry.key === key) : null;
      if (!slot) {
        let least = worth(level, posX, posY, posZ, distance);
        for (const entry of pool) {
          const { position: at, distance: reach } = entry.light, gain = worth(left(entry), at.x, at.y, at.z, reach);
          if (gain < least) { least = gain; slot = entry; }
        }
        if (!slot) return;
      }
      slot.light.position.set(posX, posY, posZ);
      slot.light.color.copy(parsed(color));
      slot.light.distance = distance;
      Object.assign(slot, { level, life, t: 0, key });
    },
    update(dt: number) {
      for (let index = 0; index < pool.length; index++) {
        const slot = pool[index];
        slot.t += dt;
        const gain = Math.max(0, 1 - slot.t / slot.life);
        slot.light.intensity = slot.level * gain * gain * slot.light.distance;
        if (gain <= 0) slot.key = null;
        uniforms.uFxLP.value[index].set(slot.light.position.x, slot.light.position.y, slot.light.position.z, slot.light.distance);
        uniforms.uFxLC.value[index].copy(slot.light.color).multiplyScalar(slot.level * gain * gain);
      }
    },
    dispose() { for (const slot of pool) scene.remove(slot.light); },
  };
}

/**
 * Uniforms that light the smoke like the scene: the map's live key light, hemisphere and ambient (scaled like three's
 * Lambert, so smoke sits in the scene's exposure), brightened by a flash. Without a look the FX.sprite.smoke colours stay.
 */
export function createSmokeLight(ctx: RenderContext) {
  const env = ctx.env, smoke = FX.sprite.smoke;
  const uniforms = {
    uLight: { value: new THREE.Vector3() }, uLightCol: { value: new THREE.Color(smoke.light) }, uUp: { value: new THREE.Vector3(0, 1, 0) },
    uSky: { value: new THREE.Color(smoke.ambient) }, uGround: { value: new THREE.Color(smoke.ground) },
    uHeatCol: { value: new THREE.Color(smoke.heat).multiplyScalar(smoke.heatGain) }, uHeatK: { value: smoke.heatLife }, uOpacity: { value: smoke.opacity },
    uShadow: { value: smoke.shadow }, uScatter: { value: smoke.scatter }, uOcclusion: { value: smoke.occlusion },
    uFxGain: { value: smoke.fxLight }, uFxFloor: { value: smoke.fxFloor },
  };
  const direction = env?.keyDir ?? new THREE.Vector3(...RENDER.light.moon.dir).normalize();
  const ambientColor = new THREE.Color(), gain = smoke.envGain / Math.PI;
  return {
    uniforms,
    update(camera: Three.PerspectiveCamera) {
      uniforms.uLight.value.copy(direction).transformDirection(camera.matrixWorldInverse);
      uniforms.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      if (!env?.lights) return;
      const { key, hemi, ambient, fill } = env.lights, flashed = 1 + (env.flash?.light || 0) * smoke.flashGain;
      ambientColor.copy(ambient.color).multiplyScalar(ambient.intensity * gain);
      uniforms.uSky.value.copy(hemi.color).multiplyScalar(fill.sky * gain).add(ambientColor).multiplyScalar(flashed);
      uniforms.uGround.value.copy(hemi.groundColor).multiplyScalar(fill.sky * gain).add(ambientColor);
      uniforms.uLightCol.value.copy(key.color).multiplyScalar(key.intensity * gain);
    },
  };
}
