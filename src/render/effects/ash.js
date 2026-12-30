import * as THREE from 'three';
import { FX } from '../../config/index.js';
import { clamp, lerp } from '../../core/math.js';
import { ADD } from './glsl.js';

const ASH_VERT = `
uniform vec3 uCam; uniform vec2 uBlown; uniform float uTime; uniform float uBox; uniform float uFocal; uniform vec3 uDrift; uniform float uSize; uniform float uMaxPx;
attribute float aSeed;
varying float vA; varying float vEmber;
void main() {
  vec3 p = position + vec3(uBlown.x, 0.0, uBlown.y) + uDrift * uTime + vec3(sin(uTime * 0.7 + aSeed * 40.0), 0.0, cos(uTime * 0.5 + aSeed * 30.0)) * 6.0;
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
      uTime: { value: 0 }, uFocal: uniforms.uFocal, uCam: { value: new THREE.Vector3() }, uBox: { value: A.box }, uBlown: { value: new THREE.Vector2() },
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
  const gust = new THREE.Vector2(), blown = mat.uniforms.uBlown.value;
  return {
    /** still: 0..1, how much of its motion a hush over the field has taken. */
    update(cam, dt, still) {
      mat.uniforms.uCam.value.copy(cam);
      mat.uniforms.uTime.value += dt * lerp(1, A.hush, still);
      blown.addScaledVector(gust, dt);
      gust.multiplyScalar(Math.exp(-dt * 1.6));
    },
    /** A blow of air: it takes the flakes along at (x, z) units a second, less and less. */
    gust(x, z) { gust.set(x, z); },
    /** Share 0..1 of the flakes drawn (weather and biome decide how much ash falls). */
    setDensity(f) {
      geo.setDrawRange(0, Math.round(count * clamp(f, 0, 1)));
      points.visible = f > 0;
    },
    dispose() { scene.remove(points); geo.dispose(); mat.dispose(); },
  };
}
