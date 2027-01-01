// Ring buffers of particles that the vertex shader moves: fire, lit smoke, sparks and ripples.
import type { Uniforms } from './toolkit.ts';
import type { Quad } from './quads.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { FX } from '../../config/index.ts';
import {
  ADD, PREMUL, CAPSULE_FRAG, FOG_PREMUL, GLSL_CAPSULE, GLSL_MOTION, GROUND_QUAD, QUAD, RING_AGE, RING_ATTRS, RING_LAYOUT, STRIP, withFog,
} from './glsl.ts';
import { createSlotQuads } from './quads.ts';

type Defines = Record<string, string | number | undefined>;
export type Ring = ReturnType<typeof createRing>;

const SP = FX.sprite;

// Billboards (fire, smoke). With FX_LIGHTS defined (smoke) each sprite also gathers the pooled effect lights (uFxLP: xyz
// position, w reach; uFxLC: colour × level) at its centre, so blasts and fires light the smoke around them.
const BILLBOARD_VERT = `
${RING_ATTRS}
uniform vec2 uNearFade; uniform float uSoft;
varying vec2 vUv; varying vec4 vC; varying float vK; varying vec4 vRot; varying float vFade; varying float vH; varying float vSoftK; varying float vAge;
#ifdef FX_LIGHTS
uniform vec4 uFxLP[FX_LIGHTS]; uniform vec3 uFxLC[FX_LIGHTS];
varying vec3 vLit;
#endif
#include <fog_pars_vertex>
${GLSL_MOTION}
void main() {
  ${RING_AGE}
  vec3 p = motion(iP.xyz, iV.xyz, iS.z, iS.w, age);
  p.y = max(p.y, iR.z); // falling dust and droplets come to rest on their floor
  float size = max(mix(iS.x, iS.y, 1.0 - (1.0 - k) * (1.0 - k)), 0.01);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  float depth = -mvPosition.z;
  mvPosition.xy += position.xy * size * vec2(1.0, 1.0 + iR.w);
  gl_Position = projectionMatrix * mvPosition;
  float a = iR.x + iR.y * age;
  vRot = vec4(cos(a), sin(a), fract(iR.x * 0.1591), fract(iR.x * 0.7310));
  vUv = position.xy; vC = iC; vK = k; vAge = age;
  vFade = smoothstep(uNearFade.x, uNearFade.y, depth / size);
  vH = p.y + (position.x * viewMatrix[1][0] + position.y * (1.0 + iR.w) * viewMatrix[1][1]) * size - iR.z;
  vSoftK = 1.0 / (size * uSoft);
#ifdef FX_LIGHTS
  vLit = vec3(0.0);
  for (int i = 0; i < FX_LIGHTS; i++) {
    float f = clamp(1.0 - length(uFxLP[i].xyz - p) / max(uFxLP[i].w, 1.0), 0.0, 1.0);
    vLit += uFxLC[i] * f * f;
  }
#endif
  #include <fog_vertex>
}`;
const BILLBOARD_PARS = `
uniform sampler2D uNoise;
varying vec2 vUv; varying vec4 vC; varying float vK; varying vec4 vRot; varying float vFade; varying float vH; varying float vSoftK; varying float vAge;
#include <fog_pars_fragment>`;

// Fire: two noise layers (the second domain-warped by the first and licking upward with time, DETAIL only) shape a
// turbulent flame; its temperature follows density, falls with age and toward the top, and maps onto a blackbody ramp
// from soot through deep red, orange and yellow to white. Cold soot covers what is behind it (premultiplied), so a
// burnt-out fireball darkens into smoke instead of fading to nothing.
const FIRE_FRAG = `
${BILLBOARD_PARS}
uniform float uCover; uniform vec2 uHeatGain;
vec3 blackbody(float t) {
  vec3 c = mix(vec3(0.04, 0.03, 0.025), vec3(0.45, 0.06, 0.01), smoothstep(0.1, 0.28, t));
  c = mix(c, vec3(1.0, 0.32, 0.05), smoothstep(0.24, 0.46, t));
  c = mix(c, vec3(1.0, 0.68, 0.28), smoothstep(0.42, 0.72, t));
  return mix(c, vec3(1.0, 0.93, 0.8), smoothstep(0.78, 1.0, t)) * (uHeatGain.x + uHeatGain.y * t);
}
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  vec2 q = mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * vUv;
  vec4 n = texture2D(uNoise, q * 0.42 + vRot.zw + vec2(0.0, vK * 0.35));
  float nd = n.r;
#ifdef DETAIL
  vec4 m = texture2D(uNoise, vUv * 0.85 + vRot.wz + (n.gb - 0.5) * 0.5 + vec2(0.0, -vAge * 0.9));
  nd = n.r * 0.62 + m.r * 0.5 - 0.06;
#endif
  float dens = (1.0 - smoothstep(0.1, 1.0, r + (n.a - 0.5) * 0.45)) * (0.4 + 0.85 * nd);
  float burn = vK * 0.75;
  float a = smoothstep(burn, burn + 0.36, dens) * smoothstep(0.0, 0.05, vK + 0.02);
  float t = clamp(dens * 1.3 - vK * 1.45 - vUv.y * 0.12, 0.0, 1.0);
  float soft = clamp(vH * vSoftK, 0.0, 1.0);
  float k = a * vFade * soft;
  float glow = 1.0 - smoothstep(0.55, 1.0, vK); // embers die out inside the soot rather than glittering to the end
  gl_FragColor = vec4(vC.rgb * blackbody(t * glow) * k * glow, k * uCover * (0.55 + 0.45 * smoothstep(0.0, 0.4, t)));
  ${FOG_PREMUL}
}`;

// Smoke: a lit volume on a sprite. Density from noise (DETAIL: a second, counter-rotating layer that boils with age),
// edges that erode as it thins out; a bulged normal for wrapped key light, self-shadowed by density, a forward-scatter
// rim when backlit, hemisphere ambient occluded in the thick core, the pooled effect lights, and its own heat from
// below while young. vC.w packs opacity (floor / 255) and heat (fract), see the toolkit's smokePuff.
const SMOKE_FRAG = `
${BILLBOARD_PARS}
uniform vec3 uLight; uniform vec3 uLightCol; uniform vec3 uSky; uniform vec3 uGround; uniform vec3 uUp; uniform vec3 uHeatCol;
uniform float uOpacity; uniform float uShadow; uniform float uScatter; uniform float uOcclusion; uniform float uFxGain; uniform float uFxFloor; uniform float uHeatK;
#ifdef FX_LIGHTS
varying vec3 vLit;
#endif
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  mat2 rot = mat2(vRot.x, vRot.y, -vRot.y, vRot.x);
  vec2 q = rot * vUv;
  vec4 n = texture2D(uNoise, q * 0.3 + vRot.zw + vec2(0.0, vK * 0.12));
  float nd = n.r;
  vec2 slope = 0.5 - n.gb;
#ifdef DETAIL
  vec4 m = texture2D(uNoise, (vUv * rot) * 0.62 + vRot.wz - vec2(vK * 0.2, 0.0));
  nd = n.r * 0.68 + m.r * 0.32;
  slope = slope * 0.68 + (0.5 - m.gb) * 0.32;
#endif
  float dens = (1.0 - smoothstep(0.15, 1.0, r + (n.a - 0.5) * 0.45)) * (0.3 + 0.95 * nd);
  float erode = 0.05 + vK * vK * 0.3;
  float op = floor(vC.w + 0.001) / 255.0;
  float heat = fract(vC.w + 0.001);
  float life = smoothstep(0.0, 0.08, vK) * (1.0 - smoothstep(0.5, 1.0, vK));
  float a = smoothstep(erode, erode + 0.62, dens) * life * uOpacity * op * vFade * clamp(vH * vSoftK, 0.0, 1.0);
  if (a < 0.003) discard;
  vec2 g = mat2(vRot.x, -vRot.y, vRot.y, vRot.x) * slope * 2.0;
  vec3 N = vec3(g * 0.6 + vUv * 0.9, 1.0);
  N *= inversesqrt(dot(N, N));
  float diff = clamp((dot(N, uLight) + 0.35) / 1.35, 0.0, 1.0) * (1.0 - uShadow * dens * (1.0 - dot(N, uLight) * 0.5));
  float back = clamp(-uLight.z, 0.0, 1.0);
  float rim = uScatter * back * back * back * (1.0 - smoothstep(0.1, 0.7, dens));
  float up = clamp(dot(N, uUp) * 0.5 + 0.5, 0.0, 1.0);
  vec3 amb = mix(uGround, uSky, up) * (1.0 - uOcclusion * dens);
  vec3 col = vC.rgb * (amb + uLightCol * (max(diff, 0.0) + rim));
#ifdef FX_LIGHTS
  col += max(vC.rgb, vec3(uFxFloor)) * vLit * uFxGain * (0.6 + 0.4 * (1.0 - up));
#endif
  col += uHeatCol * heat * (1.0 - smoothstep(0.0, uHeatK, vK)) * dens * (0.5 + 0.5 * (1.0 - up));
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;

const SPARK_VERT = `
${RING_ATTRS}
uniform vec3 uCool;
varying vec3 vCol; varying float vTail;
#include <fog_pars_vertex>
${GLSL_MOTION}
${GLSL_CAPSULE}
void main() {
  ${RING_AGE}
  vec3 h = motion(iP.xyz, iV.xyz, iS.z, iS.w, age);
  vec3 t = motion(iP.xyz, iV.xyz, iS.z, iS.w, max(age - iC.w, 0.0));
  h.y = max(h.y, iR.z); t.y = max(t.y, iR.z);
  float f = 1.0 - k;
  vCol = iC.rgb * f * mix(uCool, vec3(1.0), max(f, iR.w));
  vTail = 0.0;
  capsule(t, h, mix(iS.x, iS.y, k), 0.0);
}`;

// ring-buffer layout as the particles; iS.x/y = radius start/end, iC.w = alpha, iR.w = band width (fraction of radius)
const RIPPLE_VERT = `
${RING_ATTRS}
varying vec2 vUv; varying vec4 vC; varying float vK; varying float vBand;
#include <fog_pars_vertex>
void main() {
  ${RING_AGE}
  float size = max(mix(iS.x, iS.y, 1.0 - (1.0 - k) * (1.0 - k)), 0.01);
  vec3 p = iP.xyz + iV.xyz * age + vec3(position.x, 0.0, position.z) * size;
  vUv = position.xz; vC = iC; vK = k; vBand = clamp(iR.w, 0.02, 0.9);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const RIPPLE_FRAG = `
varying vec2 vUv; varying vec4 vC; varying float vK; varying float vBand;
#include <fog_pars_fragment>
void main() {
  float r = length(vUv);
  if (r >= 1.0) discard;
  float band = smoothstep(1.0 - vBand, 1.0 - vBand * 0.5, r) * (1.0 - smoothstep(0.93, 1.0, r));
  float inner = (1.0 - smoothstep(0.0, 1.0 - vBand, r)) * 0.18 * (1.0 - smoothstep(0.0, 0.3, vK));
  float f = 1.0 - vK;
  gl_FragColor = vec4(vC.rgb, (band + inner) * f * f * vC.w);
  #include <fog_fragment>
}`;

/** Ring buffer of particles; only slots that can still be alive are drawn. */
function createRing(scene: Three.Scene, max: number, material: Three.Material, quad: Quad, order: number) {
  const quads = createSlotQuads(scene, max, RING_LAYOUT, material, quad, order);
  const { geometry, data } = quads;
  let now = 0;
  return {
    /** Spawn at three (x,y,z) with velocity, colour (r,g,b) + extra w, size s0→s1, gravity, drag, life, delay, rotation, spin, floor y, vertical stretch. */
    emit(
      posX: number, posY: number, posZ: number, vx: number, vy: number, vz: number, red: number, green: number,
      blue: number, width: number, s0: number, s1: number, grav: number, drag: number, life: number,
      delay: number, rot: number, spin: number, floor: number, stretch = 0
    ) {
      if (!Number.isFinite(posX + posY + posZ + vx + vy + vz + red + green + blue + width + s0 + s1 + grav + drag + delay + floor + stretch) || !(life > 0)) return;
      const t0 = now + delay;
      let offset = quads.next(t0 + life);
      data[offset++] = posX; data[offset++] = posY; data[offset++] = posZ; data[offset++] = t0;
      data[offset++] = vx; data[offset++] = vy; data[offset++] = vz; data[offset++] = life;
      data[offset++] = red; data[offset++] = green; data[offset++] = blue; data[offset++] = width;
      data[offset++] = s0; data[offset++] = s1; data[offset++] = grav; data[offset++] = drag;
      data[offset++] = rot; data[offset++] = spin; data[offset++] = floor; data[offset++] = stretch;
    },
    /** Upload new slots and advance the clock. */
    update(time: number) {
      now = time;
      geometry.instanceCount = quads.live(time - SP.deadMargin);
      quads.flush();
    },
    dispose: quads.dispose,
  };
}

const billboards = (
  scene: Three.Scene, max: number, fragmentShader: string, uniforms: Uniforms, defines: Defines,
  blend: Three.ShaderMaterialParameters, order: number
) => createRing(scene, max, new THREE.ShaderMaterial({
  uniforms: withFog(uniforms), vertexShader: BILLBOARD_VERT, fragmentShader, fog: true, defines, ...blend,
}), QUAD, order);

/** Fire sprites. defines: { DETAIL } for the second noise layer. */
export const createFire = (scene: Three.Scene, max: number, uniforms: Uniforms, defines: Defines) => billboards(scene, max, FIRE_FRAG, {
  ...uniforms, uCover: { value: SP.fireCover }, uHeatGain: { value: new THREE.Vector2(...SP.fireHeat) },
}, defines, PREMUL, 3);

/** Smoke sprites; uniforms include the light's (createSmokeLight) and, with FX_LIGHTS defined, the pooled lights'. */
export const createSmoke = (scene: Three.Scene, max: number, uniforms: Uniforms, defines: Defines) => billboards(scene, max, SMOKE_FRAG, uniforms, defines,
  { transparent: true, depthWrite: false }, 2);

/** Hot streaks that cool as they die; iR.w 1: they fade without changing colour. */
export const createSparks = (scene: Three.Scene, max: number, uniforms: Uniforms) => createRing(scene, max, new THREE.ShaderMaterial({
  uniforms: withFog({ ...uniforms, uCool: { value: new THREE.Color(SP.sparkCool) } }), vertexShader: SPARK_VERT,
  fragmentShader: CAPSULE_FRAG, fog: true, ...ADD,
}), STRIP, 4);

/** Flat expanding rings: wakes, splashes, rain on puddles. */
export const createRipples = (scene: Three.Scene, max: number, uniforms: Uniforms) => createRing(scene, max, new THREE.ShaderMaterial({
  uniforms: withFog(uniforms), vertexShader: RIPPLE_VERT, fragmentShader: RIPPLE_FRAG, fog: true, transparent: true, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
}), GROUND_QUAD, 1);
