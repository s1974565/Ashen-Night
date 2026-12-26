import * as THREE from 'three';
import { FX, RENDER } from '../../config/index.js';

/**
 * Uniforms that light the smoke like the scene: the map's live key light, hemisphere and ambient (scaled like three's
 * Lambert, so smoke sits in the scene's exposure), brightened by lightning. Without a look the FX.sprite.smoke colours stay.
 */
export function createSmokeLight(ctx) {
  const env = ctx.env, SM = FX.sprite.smoke;
  const uniforms = {
    uLight: { value: new THREE.Vector3() }, uLightCol: { value: new THREE.Color(SM.light) }, uUp: { value: new THREE.Vector3(0, 1, 0) },
    uSky: { value: new THREE.Color(SM.ambient) }, uGround: { value: new THREE.Color(SM.ground) },
    uHeatCol: { value: new THREE.Color(SM.heat).multiplyScalar(SM.heatGain) }, uHeatK: { value: SM.heatLife }, uOpacity: { value: SM.opacity },
    uShadow: { value: SM.shadow }, uScatter: { value: SM.scatter }, uOcclusion: { value: SM.occlusion },
    uFxGain: { value: SM.fxLight }, uFxFloor: { value: SM.fxFloor },
  };
  const direction = env?.keyDir ?? new THREE.Vector3(...RENDER.light.moon.dir).normalize();
  const amb = new THREE.Color(), gain = SM.envGain / Math.PI;
  return {
    uniforms,
    update(camera) {
      uniforms.uLight.value.copy(direction).transformDirection(camera.matrixWorldInverse);
      uniforms.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      if (!env?.lights) return;
      const { key, hemi, ambient, fill } = env.lights, lightning = 1 + (env.flash?.light || 0) * SM.flashGain;
      amb.copy(ambient.color).multiplyScalar(ambient.intensity * gain);
      uniforms.uSky.value.copy(hemi.color).multiplyScalar(fill.sky * gain).add(amb).multiplyScalar(lightning);
      uniforms.uGround.value.copy(hemi.groundColor).multiplyScalar(fill.sky * gain).add(amb);
      uniforms.uLightCol.value.copy(key.color).multiplyScalar(key.intensity * gain);
    },
  };
}
