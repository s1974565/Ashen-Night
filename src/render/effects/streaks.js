import * as THREE from 'three';
import { ADD, CAPSULE_FRAG, GLSL_CAPSULE, STRIP, withFog } from './glsl.js';
import { createFrameQuads } from './quads.js';

const STREAK_VERT = `
attribute vec4 aA; attribute vec4 aB; attribute vec4 aCol;
varying vec3 vCol; varying float vTail;
#include <fog_pars_vertex>
${GLSL_CAPSULE}
void main() {
  vCol = aCol.rgb * aB.w;
  vTail = aCol.w;
  capsule(aA.xyz, aB.xyz, aA.w);
}`;

/**
 * Per-frame capsule streaks: tracers, bolts, beams, light pillars, shell trails; a zero-length streak is a glow dot.
 * fromShip: what comes down from the ship. The air doesn't swallow it, and it lies as deep in the picture as the ship is drawn.
 */
export function createStreaks(scene, max, uniforms, fromShip = false) {
  const mat = new THREE.ShaderMaterial({ uniforms: withFog(uniforms), vertexShader: STREAK_VERT, fragmentShader: CAPSULE_FRAG, fog: !fromShip, defines: fromShip ? { FROM_SHIP: '' } : {}, ...ADD });
  const { data, next, begin, end, dispose } = createFrameQuads(scene, max, { aA: 4, aB: 4, aCol: 4 }, mat, STRIP, 5);
  /** Tail (ax,ay,az) → head (bx,by,bz) in three coords, half width w, colour c × intensity k; tail brightness 0..1. */
  function add(ax, ay, az, bx, by, bz, w, c, k, tail = 0) {
    if (!Number.isFinite(ax + ay + az + bx + by + bz + w) || !(k < Infinity && k > 0)) return;
    let j = next();
    if (j < 0) return;
    data[j++] = ax; data[j++] = ay; data[j++] = az; data[j++] = w;
    data[j++] = bx; data[j++] = by; data[j++] = bz; data[j++] = k;
    data[j++] = c[0]; data[j++] = c[1]; data[j++] = c[2]; data[j++] = tail;
  }
  return {
    begin, add, end, dispose,
    /** Round glow of radius size at (x,y,z). */
    glow: (x, y, z, size, c, k) => add(x, y, z, x, y, z, size, c, k, 1),
  };
}
