import type { Color, Uniforms } from './toolkit.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ADD, fadeWithFloor, withFog } from './glsl.ts';
import { prefixUploader } from '../geometry.ts';

export const DOME = { SHIELD: 0, CRACKLE: 1, SHOCK: 2 };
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
  if (style == 0) { // shield: shimmering energy cells
    float n = texture2D(uNoise, uv + vec2(uTime * 0.05, uTime * 0.03)).r;
    float cells = smoothstep(0.52, 0.6, n) * (1.0 - smoothstep(0.6, 0.7, n));
    a = fres * 1.4 + 0.05 + cells * (0.35 + 0.25 * sin(uTime * 3.0 + vLocal.y * 9.0));
  } else if (style == 1) { // emp: crackling filaments
    float n = texture2D(uNoise, uv * 4.0 + vec2(uTime * 0.9, -uTime * 0.6)).a;
    float fil = smoothstep(0.485, 0.5, n) * (1.0 - smoothstep(0.5, 0.515, n));
    a = fres * 1.3 + 0.03 + fil * 1.6 * step(0.35, fract(uTime * 13.0 + vW.y));
  } else { // shockwave shell
    a = fres * 2.2;
  }
  float left = texture2D(uNoise, uv * 1.3).r * 0.6 + (1.0 - clamp(vLocal.y, 0.0, 1.0)) * 0.4; // a dome that tears goes in shreds, from the top down
  float edge = vW.z * 1.12, whole = smoothstep(edge - 0.12, edge, left);
  a = a * whole + whole * (1.0 - whole) * 3.0;
  gl_FragColor = vec4(vV.rgb * a * vV.a, 1.0);
  ${fadeWithFloor('vW.w')}
}`;

/** Instanced additive fresnel domes, rewritten every frame. */
export function createDomes(scene: Three.Scene, max: number, uniforms: Uniforms) {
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
  const matrix = new THREE.Matrix4();
  let count = 0;
  return {
    begin() { count = 0; },
    /** At three (x, y, z) with radius r and height h, colour c × alpha k, DOME style; torn: 0 whole .. 1 gone. */
    add(posX: number, posY: number, posZ: number, radius: number, height: number, color: Color, gain: number, style: number, seed = 0, torn = 0, fogFloor = 0) {
      if (count >= max || !Number.isFinite(posX + posY + posZ + radius + height + gain + seed + torn) || !(radius > 0 && height > 0 && gain > 0)) return;
      matrix.makeScale(radius, height, radius).setPosition(posX, posY, posZ);
      matrix.toArray(mesh.instanceMatrix.array, count * 16);
      const offset = count * 4;
      col.array[offset] = color[0]; col.array[offset + 1] = color[1]; col.array[offset + 2] = color[2]; col.array[offset + 3] = gain;
      sty.array[offset] = style; sty.array[offset + 1] = seed; sty.array[offset + 2] = torn; sty.array[offset + 3] = fogFloor;
      count++;
    },
    end() {
      mesh.count = count;
      mesh.visible = count > 0;
      upload(count);
    },
    dispose() { scene.remove(mesh); mesh.dispose(); geometry.dispose(); mat.dispose(); },
  };
}
