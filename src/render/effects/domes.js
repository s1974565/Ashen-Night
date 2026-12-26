import * as THREE from 'three';
import { ADD, FOG_FADE, withFog } from './glsl.js';
import { prefixUploader } from '../geometry.js';

export const DOME = { BANDS: 0, SHIELD: 1, CRACKLE: 2, SHOCK: 3 };
const DOME_VERT = `
attribute vec4 aV; attribute vec4 aW;
varying vec3 vN; varying vec3 vView; varying vec4 vV; varying vec4 vW; varying vec3 vLocal;
#include <fog_pars_vertex>
void main() {
  vLocal = position;
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalMatrix * mat3(instanceMatrix) * normal;
  vView = -mvPosition.xyz;
  vV = aV; vW = aW;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const DOME_FRAG = `
uniform float uTime; uniform sampler2D uNoise;
varying vec3 vN; varying vec3 vView; varying vec4 vV; varying vec4 vW; varying vec3 vLocal;
#include <fog_pars_fragment>
void main() {
  vec3 N = vN * inversesqrt(max(dot(vN, vN), 1e-8));
  vec3 V = vView * inversesqrt(max(dot(vView, vView), 1e-8));
  float f = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
  float fres = f * f * f;
  int style = int(vW.x + 0.5);
  vec2 uv = vLocal.xz * 0.9 + vLocal.y * 0.4 + vW.y;
  float a;
  if (style == 1) { // shield: shimmering energy cells
    float n = texture2D(uNoise, uv + vec2(uTime * 0.05, uTime * 0.03)).r;
    float cells = smoothstep(0.52, 0.6, n) * (1.0 - smoothstep(0.6, 0.7, n));
    a = fres * 1.4 + 0.05 + cells * (0.35 + 0.25 * sin(uTime * 3.0 + vLocal.y * 9.0));
  } else if (style == 2) { // emp: crackling filaments
    float n = texture2D(uNoise, uv * 4.0 + vec2(uTime * 0.9, -uTime * 0.6)).a;
    float fil = smoothstep(0.485, 0.5, n) * (1.0 - smoothstep(0.5, 0.515, n));
    a = fres * 1.3 + 0.03 + fil * 1.6 * step(0.35, fract(uTime * 13.0 + vW.y));
  } else if (style == 3) { // shockwave shell
    a = fres * 2.2;
  } else { // slow bands (stasis, resonance)
    float bands = 0.5 + 0.5 * sin(vLocal.y * 22.0 - uTime * 2.5);
    a = fres * 1.3 + 0.06 + bands * 0.06 * f;
  }
  float left = texture2D(uNoise, uv * 1.3).r * 0.6 + (1.0 - clamp(vLocal.y, 0.0, 1.0)) * 0.4; // a dome that tears goes in shreds, from the top down
  float edge = vW.z * 1.12, whole = smoothstep(edge - 0.12, edge, left);
  a = a * whole + whole * (1.0 - whole) * 3.0;
  gl_FragColor = vec4(vV.rgb * a * vV.a, 1.0);
  ${FOG_FADE}
}`;

/** Instanced additive fresnel domes, rewritten every frame. */
export function createDomes(scene, max, uniforms) {
  const geometry = new THREE.IcosahedronGeometry(1, 5);
  const mat = new THREE.ShaderMaterial({ uniforms: withFog(uniforms), vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, fog: true, ...ADD });
  const col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const sty = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aV', col);
  geometry.setAttribute('aW', sty);
  const mesh = new THREE.InstancedMesh(geometry, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.count = 0;
  scene.add(mesh);
  const upload = prefixUploader([mesh.instanceMatrix, col, sty]);
  const m = new THREE.Matrix4();
  let n = 0;
  return {
    begin() { n = 0; },
    /** At three (x, y, z) with radius r and height h, colour c × alpha k, DOME style; torn: 0 whole .. 1 gone. */
    add(x, y, z, r, h, c, k, style, seed = 0, torn = 0) {
      if (n >= max || !Number.isFinite(x + y + z + r + h + k + seed + torn) || !(r > 0 && h > 0 && k > 0)) return;
      m.makeScale(r, h, r).setPosition(x, y, z);
      m.toArray(mesh.instanceMatrix.array, n * 16);
      const j = n * 4;
      col.array[j] = c[0]; col.array[j + 1] = c[1]; col.array[j + 2] = c[2]; col.array[j + 3] = k;
      sty.array[j] = style; sty.array[j + 1] = seed; sty.array[j + 2] = torn;
      n++;
    },
    end() {
      mesh.count = n;
      upload(n);
    },
    dispose() { scene.remove(mesh); mesh.dispose(); geometry.dispose(); mat.dispose(); },
  };
}
