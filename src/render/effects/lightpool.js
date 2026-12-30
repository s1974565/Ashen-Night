import * as THREE from 'three';
import { VISUALS } from '../../config/index.js';
import { memo } from './util.js';

/**
 * A few pooled point lights shared by every effect. Where all are taken, the one that does least for the eye makes way, and only for one that does more: else sources that
 * burn on would take each other's place in every frame, and all of them flicker. `uniforms` mirrors them for shaders
 * (uFxLP: position + reach, uFxLC: colour × level) so effect smoke can be lit by the same blasts and fires.
 */
export function createLights(scene, count, eye) {
  const L = VISUALS.lights;
  const pool = [];
  const uniforms = {
    uFxLP: { value: Array.from({ length: count }, () => new THREE.Vector4(0, -1e5, 0, 1)) },
    uFxLC: { value: Array.from({ length: count }, () => new THREE.Color(0, 0, 0)) },
  };
  for (let i = 0; i < count; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 100, L.decay ?? 1);
    scene.add(light);
    pool.push({ light, level: 0, life: 1, t: 1, key: null });
  }
  const parsed = memo((css) => new THREE.Color(css));
  const left = (s) => s.level * Math.max(0, 1 - s.t / s.life);
  /** What `level` at (x, y, z), so far reaching, does for the eye. */
  const worth = (level, x, y, z, reach) => (level * reach) / (reach + Math.hypot(x - eye.x, y - eye.y, z - eye.z));
  return {
    uniforms, size: count,
    /** Flash a light: level fades to 0 over life. A key keeps refreshing the same slot (continuous sources). */
    pulse(x, y, z, color, level, distance, life, key = null) {
      if (!pool.length || !Number.isFinite(x + y + z + level + distance + life) || level <= 0 || distance <= 0 || life <= 0) return;
      let slot = key ? pool.find((s) => s.key === key) : null;
      if (!slot) {
        let least = worth(level, x, y, z, distance);
        for (const s of pool) {
          const { position: at, distance: reach } = s.light, k = worth(left(s), at.x, at.y, at.z, reach);
          if (k < least) { least = k; slot = s; }
        }
        if (!slot) return;
      }
      slot.light.position.set(x, y, z);
      slot.light.color.copy(parsed(color));
      slot.light.distance = distance;
      Object.assign(slot, { level, life, t: 0, key });
    },
    update(dt) {
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i];
        s.t += dt;
        const k = Math.max(0, 1 - s.t / s.life);
        s.light.intensity = s.level * k * k * s.light.distance;
        if (k <= 0) s.key = null;
        uniforms.uFxLP.value[i].set(s.light.position.x, s.light.position.y, s.light.position.z, s.light.distance);
        uniforms.uFxLC.value[i].copy(s.light.color).multiplyScalar(s.level * k * k);
      }
    },
    dispose() { for (const s of pool) scene.remove(s.light); },
  };
}
