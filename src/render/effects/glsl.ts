// Shared GLSL snippets, blend presets and unit quads for the effect shaders.
//
// Shader safety (real GPUs turn these into NaN and bloom spreads one NaN pixel over the screen): every smoothstep has
// constant or separated edges with edge0 < edge1 (falloffs are written 1 - smoothstep), pow only on clamped bases,
// no normalize of a possibly zero vector (inversesqrt of a clamped length instead), every divisor is clamped away from
// 0, atan is never called at the origin, and the CPU side drops events and lights with non-finite numbers.
import type { Uniforms } from './toolkit.ts';
import * as THREE from 'three';

export const ADD = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false };
// premultiplied: emits its colour and hides part of what is behind, so stacked fire saturates instead of summing to white
export const PREMUL = {
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false, toneMapped: false,
};
/** Leaves main(): nothing of this instance shows. */
export const GLSL_DEAD = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;';

// fog amount (fogF) for custom shaders; additive ones fade to black (nothing added) instead of to the fog colour
const FOG_FACTOR = `
#ifdef FOG_EXP2
  float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#else
  float fogF = smoothstep(fogNear, max(fogFar, fogNear + 1e-3), vFogDepth);
#endif`;
// A large shell spans many fog depths. Keep its rim visible without amplifying its near side.
export const fadeWithFloor = (floor: string) => `
#ifdef USE_FOG
  ${FOG_FACTOR}
  float transmission = 1.0 - fogF;
  gl_FragColor.rgb *= max(transmission, min(${floor}, 64.0 * transmission));
#endif`;
export const FOG_FADE = fadeWithFloor('0.0');
// premultiplied output fades toward the fog colour in proportion to its coverage
export const FOG_PREMUL = `
#ifdef USE_FOG
  ${FOG_FACTOR}
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, fogF);
#endif`;

// closed-form motion with gravity g (>0 falls) and linear drag d (clamped > 0)
export const GLSL_MOTION = `
vec3 motion(vec3 p, vec3 v, float g, float d, float t) {
  d = max(d, 0.01);
  float e = (1.0 - exp(-d * t)) / d;
  float vt = -g / d;
  return p + vec3(v.x * e, vt * t + (v.y - vt) * e, v.z * e);
}`;

// ring-buffer particle attributes: iP (pos, t0) iV (vel, life) iC (rgb, extra) iS (size0, size1, gravity, drag) iR (rot, spin, floor, stretch)
export const RING_LAYOUT = { iP: 4, iV: 4, iC: 4, iS: 4, iR: 4 };
export const RING_ATTRS = `
uniform float uTime;
attribute vec4 iP; attribute vec4 iV; attribute vec4 iC; attribute vec4 iS; attribute vec4 iR;`;
export const RING_AGE = `
  float age = uTime - iP.w;
  float k = age / max(iV.w, 1e-3);
  if (!(k >= 0.0 && k < 1.0)) { ${GLSL_DEAD} }`;

// Screen-space capsule from world point a (tail) to b (head), world half-width w. Clipped against the near plane, so
// tracers flying straight away from the camera stay well-formed; never thinner than uMinPx (energy kept by vGain).
export const GLSL_CAPSULE = `
uniform vec2 uRes; uniform float uFocal; uniform float uNear; uniform float uMinPx;
#ifdef FROM_SHIP
uniform vec2 uShip;
#endif
varying vec2 vP; varying vec3 vL; varying float vGain; varying float vFogFloor;
void capsule(vec3 wa, vec3 wb, float w, float fogFloor) {
  vFogFloor = fogFloor;
  vec3 A = (modelViewMatrix * vec4(wa, 1.0)).xyz;
  vec3 B = (modelViewMatrix * vec4(wb, 1.0)).xyz;
  float zn = -uNear;
  if (A.z > zn && B.z > zn) { ${GLSL_DEAD} }
  if (A.z > zn) A = mix(A, B, (A.z - zn) / (A.z - B.z));
  else if (B.z > zn) B = mix(B, A, (B.z - zn) / (B.z - A.z));
  vec4 ca = projectionMatrix * vec4(A, 1.0);
  vec4 cb = projectionMatrix * vec4(B, 1.0);
  float wA = max(ca.w, uNear), wB = max(cb.w, uNear);
  vec2 sa = ca.xy / wA * 0.5 * uRes, sb = cb.xy / wB * 0.5 * uRes;
  vec2 d = sb - sa;
  float L = length(d);
  vec2 dir = L > 1e-3 ? d / L : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float pa = w * uFocal / wA, pb = w * uFocal / wB;
  float ra = max(pa, uMinPx), rb = max(pb, uMinPx);
  bool head = position.x > 0.5;
  float r = head ? rb : ra;
  vec2 s = (head ? sb + dir * rb : sa - dir * ra) + perp * position.y * r;
  float depth = head ? cb.z / wB : ca.z / wA;
#ifdef FROM_SHIP
  // up there as much nearer as the ship is drawn, so that its hull hides nothing that is in front of it
  float k = mix(1.0, uShip.y, clamp(length(head ? B : A) / uShip.x * 2.5 - 1.0, 0.0, 1.0));
  depth += projectionMatrix[3][2] * (1.0 / k - 1.0) / (head ? wB : wA);
#endif
  gl_Position = vec4(s / (0.5 * uRes), min(depth, 1.0), 1.0); // an end beyond the far plane still shows
  vP = vec2(head ? L + rb : -ra, position.y * r);
  vL = vec3(L, ra, rb);
  vGain = min(1.0, (pa + pb) / max(ra + rb, 1e-3));
#ifdef USE_FOG
  vFogDepth = head ? wB : wA;
#endif
}`;
export const CAPSULE_FRAG = `
varying vec2 vP; varying vec3 vL; varying float vGain; varying float vFogFloor; varying vec3 vCol; varying float vTail;
#include <fog_pars_fragment>
void main() {
  float t = clamp(vP.x / max(vL.x, 1e-3), 0.0, 1.0);
  float r = max(mix(vL.y, vL.z, t), 1e-3);
  float dx = vP.x < 0.0 ? vP.x : max(vP.x - vL.x, 0.0);
  float d = length(vec2(dx, vP.y)) / r;
  if (d >= 1.0) discard;
  float halo = (1.0 - d) * (1.0 - d);
  float core = 1.0 - smoothstep(0.0, 0.45, d);
  float along = mix(mix(vTail, 1.0, t), 1.0, 1.0 - smoothstep(0.0, max(vL.y + vL.z, 1e-3), vL.x));
  vec3 c = vCol * (halo + core) + core * dot(vCol, vec3(0.3)) * 0.7;
  gl_FragColor = vec4(c * along * vGain, 1.0);
  ${fadeWithFloor('vFogFloor')}
}`;

/** Fog uniforms (cloned) merged with shared uniform objects (kept by reference so one update reaches every material). */
export const withFog = (shared: Uniforms) => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared });

// unit quad (−1..1) for billboards; capsules read position.x as tail (0) / head (1)
export const QUAD = { position: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], index: [0, 1, 2, 0, 2, 3] };
export const STRIP = { position: [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], index: [0, 1, 2, 0, 2, 3] };
export const GROUND_QUAD = { position: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], index: [0, 2, 1, 0, 3, 2] };
