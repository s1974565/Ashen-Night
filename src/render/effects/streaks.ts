import type { Color, Uniforms } from './toolkit.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ADD, CAPSULE_FRAG, GLSL_CAPSULE, STRIP, withFog } from './glsl.ts';
import { createFrameQuads } from './quads.ts';

export type Streaks = ReturnType<typeof createStreaks>;

const STREAK_VERT = `
attribute vec4 aA; attribute vec4 aB; attribute vec4 aCol;
varying vec3 vCol; varying float vTail;
#include <fog_pars_vertex>
${GLSL_CAPSULE}
void main() {
  vCol = aCol.rgb;
  vTail = aCol.w;
  capsule(aA.xyz, aB.xyz, aA.w, aB.w);
}`;

/**
 * Per-frame capsule streaks: tracers, bolts, beams, light pillars, shell trails; a zero-length streak is a glow dot.
 * fromShip: what comes down from the ship. The air doesn't swallow it, and it lies as deep in the picture as the ship is drawn.
 */
export function createStreaks(scene: Three.Scene, max: number, uniforms: Uniforms, fromShip = false) {
  const mat = new THREE.ShaderMaterial({
    uniforms: withFog(uniforms), vertexShader: STREAK_VERT, fragmentShader: CAPSULE_FRAG, fog: !fromShip,
    defines: fromShip ? { FROM_SHIP: '' } : {}, ...ADD
  });
  const { data, next, begin, end, dispose } = createFrameQuads(scene, max, { aA: 4, aB: 4, aCol: 4 }, mat, STRIP, 5);
  /** Tail (ax,ay,az) → head (bx,by,bz) in three coords, half width w, colour c × intensity k; tail brightness 0..1. */
  function add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, color: Color, gain: number, tail = 0, fogFloor = 0) {
    if (!Number.isFinite(ax + ay + az + bx + by + bz + width) || !(gain < Infinity && gain > 0)) return;
    let offset = next();
    if (offset < 0) return;
    data[offset++] = ax; data[offset++] = ay; data[offset++] = az; data[offset++] = width;
    data[offset++] = bx; data[offset++] = by; data[offset++] = bz; data[offset++] = fogFloor;
    data[offset++] = color[0] * gain; data[offset++] = color[1] * gain; data[offset++] = color[2] * gain; data[offset++] = tail;
  }
  return {
    begin, add, end, dispose,
    /** Round glow of radius size at (x,y,z). */
    glow: (posX: number, posY: number, posZ: number, size: number, color: Color, gain: number, fogFloor = 0) => add(posX, posY, posZ, posX, posY, posZ, size, color, gain, 1, fogFloor),
  };
}
