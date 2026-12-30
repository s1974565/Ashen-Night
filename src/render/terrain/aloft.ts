import type * as Three from 'three';
// Seen from high up the ground around the field and that of the field itself give way to the land that the sky draws as far as the capital (sky/capital/material.ts), along a border so ragged that nobody sees where the map ends.
import { RENDER } from '../../config/index.ts';

const aloft = RENDER.terrain.far.aloft, f1 = (posX: number) => posX.toFixed(1);

/** Blending of a material that gives way, though it is drawn among the opaque things: its colour has to be multiplied by what is left of it. */
export const givingWay = (THREE: typeof Three) => ({ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

/** GLSL: how much of the ground at p (world x, z), `beyond` units outside the height grid (less than 0: inside it), the eye sees replaced; needs the haze's uniforms (sky/haze.ts). */
export const GIVES_WAY = `
  float awayHash(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float awayNoise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(awayHash(i), awayHash(i + vec2(1.0, 0.0)), f.x), mix(awayHash(i + vec2(0.0, 1.0)), awayHash(i + 1.0), f.x), f.y);
  }
  float givesWay(vec2 p, float beyond) {
    float up = hzH.w * smoothstep(${aloft.eye.map(f1).join(', ')}, cameraPosition.y);
    if (up <= 0.0 || beyond < ${f1(aloft.border[0] - aloft.ragged * 0.5)}) return 0.0;
    return up * smoothstep(${aloft.border.map(f1).join(', ')}, beyond + (awayNoise(p / ${f1(aloft.ragged)}) * 0.6 + awayNoise(p / ${f1(aloft.ragged * 0.27)}) * 0.4 - 0.5) * ${f1(aloft.ragged)});
  }`;
