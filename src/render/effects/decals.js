import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { GROUND_QUAD, withFog } from './glsl.js';
import { createSlotQuads } from './quads.js';

export const DECAL = { SCORCH: 0, EMBER: 1, OIL: 2, ACID: 3, DUST: 4 };
const DECAL_VERT = `
attribute vec4 aD0; attribute vec4 aD1;
varying vec2 vUv; varying vec4 vD1;
#include <fog_pars_vertex>
void main() {
  float c = cos(aD1.w), s = sin(aD1.w);
  vec2 l = position.xz * aD0.w;
  vec3 p = vec3(aD0.x + l.x * c - l.y * s, aD0.y, aD0.z + l.x * s + l.y * c);
  vUv = position.xz; vD1 = aD1;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const DECAL_FRAG = `
uniform float uTime; uniform sampler2D uNoise; uniform vec3 uScorch; uniform vec3 uOil; uniform vec3 uEmber; uniform vec3 uAcid; uniform vec3 uDust;
uniform float uEmberLife; uniform float uEmberGain; uniform float uAlpha; uniform float uDustAlpha;
varying vec2 vUv; varying vec4 vD1;
#include <fog_pars_fragment>
void main() {
  vec4 n = texture2D(uNoise, vUv * 0.42 + vD1.x);
  int kind = int(vD1.z + 0.5);
  bool oil = kind == 2, dust = kind == 4;
  float r = length(vUv) + (n.r - 0.5) * (oil ? 0.9 : 0.55);
  float a = (oil ? 1.0 - smoothstep(0.5, 0.72, r) : 1.0 - smoothstep(0.4, 1.0, r)) * (dust ? uDustAlpha * (0.5 + n.a) : uAlpha);
  if (a < 0.01) discard;
  float age = uTime - vD1.y;
  float hot = (kind == 1 || kind == 3 ? 1.0 : 0.0) * clamp(1.0 - age / uEmberLife, 0.0, 1.0)
    * smoothstep(0.5, 0.85, n.a) * (1.0 - smoothstep(0.25, 0.9, r));
  vec3 base = oil ? uOil * (0.7 + 0.6 * n.a) : dust ? uDust * (0.75 + 0.5 * n.r) : uScorch;
  gl_FragColor = vec4(base + (kind == 3 ? uAcid : uEmber) * hot * uEmberGain, a);
  #include <fog_fragment>
}`;

/** Lasting ground stains; the oldest gives way when all `max` are used. */
export function createDecals(scene, max, uniforms) {
  const D = FX.decal;
  const mat = new THREE.ShaderMaterial({
    uniforms: withFog({
      ...uniforms, uScorch: { value: new THREE.Color(D.scorch) }, uOil: { value: new THREE.Color(D.oil) },
      uEmber: { value: new THREE.Color(D.ember) }, uAcid: { value: new THREE.Color(D.acid) },
      uDust: { value: new THREE.Color(D.dust) }, uDustAlpha: { value: D.dustAlpha },
      uEmberLife: { value: D.emberLife }, uEmberGain: { value: D.emberGain }, uAlpha: { value: D.alpha },
    }),
    vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG, fog: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  });
  const { geometry, data, next, flush, dispose } = createSlotQuads(scene, max, { aD0: 4, aD1: 4 }, mat, GROUND_QUAD, 0);
  return {
    /** Decal of radius r and DECAL kind at three (x, y, z). */
    add(x, y, z, r, kind, now) {
      if (!Number.isFinite(x + y + z + r) || !(r > 0)) return;
      let j = next();
      data[j++] = x; data[j++] = y; data[j++] = z; data[j++] = r;
      data[j++] = Math.random(); data[j++] = now; data[j++] = kind; data[j++] = Math.random() * TAU;
      geometry.instanceCount = Math.min(max, geometry.instanceCount + 1);
    },
    /** Upload new decals (once per frame). */
    update: flush,
    dispose,
  };
}
