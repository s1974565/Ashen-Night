import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { ADD } from './glsl.js';

const ASH_VERT = `
uniform vec3 uCam; uniform float uTime; uniform float uBox; uniform float uFocal; uniform vec3 uDrift; uniform float uSize; uniform float uMaxPx;
attribute float aSeed;
varying float vA; varying float vEmber;
void main() {
  vec3 p = position + uDrift * uTime + vec3(sin(uTime * 0.7 + aSeed * 40.0), 0.0, cos(uTime * 0.5 + aSeed * 30.0)) * 6.0;
  p = mod(p - uCam, uBox) + uCam - uBox * 0.5;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  float d = length(p - uCam) / (uBox * 0.5);
  vA = (1.0 - smoothstep(0.6, 1.0, d)) * smoothstep(0.04, 0.2, d);
  vEmber = step(1.0 - EMBER, aSeed);
  gl_PointSize = min(uMaxPx, uSize * (1.0 + vEmber) * uFocal / max(1.0, -mvPosition.z));
  gl_Position = projectionMatrix * mvPosition;
}`;
const ASH_FRAG = `
uniform vec3 uAsh; uniform vec3 uEmber;
varying float vA; varying float vEmber;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  vec3 c = mix(uAsh * 0.22, uEmber * 1.6, vEmber);
  gl_FragColor = vec4(c * (1.0 - r) * vA, 1.0);
}`;

/** Ash flakes (and a few embers) falling in a box that follows the camera. */
export function createAsh(scene, count, uniforms) {
  const A = FX.ash;
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([Math.random() * A.box, Math.random() * A.box, Math.random() * A.box], i * 3);
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime, uFocal: uniforms.uFocal, uCam: { value: new THREE.Vector3() }, uBox: { value: A.box },
      uDrift: { value: new THREE.Vector3(A.drift, -A.fall, A.drift * 0.4) }, uSize: { value: A.size }, uMaxPx: { value: A.maxPx },
      uAsh: { value: new THREE.Color(A.color) }, uEmber: { value: new THREE.Color(A.emberColor) },
    },
    defines: { EMBER: A.emberShare.toFixed(3) },
    vertexShader: ASH_VERT, fragmentShader: ASH_FRAG, ...ADD,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 7;
  scene.add(points);
  return {
    update(cam) { mat.uniforms.uCam.value.copy(cam); },
    /** Share 0..1 of the flakes drawn (weather and biome decide how much ash falls). */
    setDensity(f) {
      geo.setDrawRange(0, Math.round(count * clamp(f, 0, 1)));
      points.visible = f > 0;
    },
    dispose() { scene.remove(points); geo.dispose(); mat.dispose(); },
  };
}
