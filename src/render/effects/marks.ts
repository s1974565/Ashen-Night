import type { Color, Uniforms } from './toolkit.ts';
import type * as Three from 'three';
import * as THREE from 'three';
import { ADD, FOG_FADE, GROUND_QUAD, withFog } from './glsl.ts';
import { createFrameQuads } from './quads.ts';

export const MARK = { DISC: 0, STRIP: 1, RING: 2, GLOW: 3, DASH_CIRCLE: 4 };
const MARK_VERT = `
attribute vec4 aM0; attribute vec4 aM1; attribute vec4 aM2; attribute vec4 aM3;
varying vec2 vUv; varying vec4 vM1; varying vec4 vM2; varying vec4 vM3;
#include <fog_pars_vertex>
void main() {
  vec2 l = position.xz * aM1.xy;
  float c = cos(aM0.w), s = sin(aM0.w);
  vec3 p = vec3(aM0.x + l.x * c - l.y * s, aM0.y, aM0.z + l.x * s + l.y * c);
  vUv = position.xz; vM1 = aM1; vM2 = aM2; vM3 = aM3;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const MARK_FRAG = `
uniform float uTime;
varying vec2 vUv; varying vec4 vM1; varying vec4 vM2; varying vec4 vM3;
#include <fog_pars_fragment>
// thin band just inside the unit edge: inner falloff over e, crisp outer edge
float rimBand(float r, float e) { return smoothstep(1.0 - e, 1.0 - e * 0.45, r) * (1.0 - smoothstep(0.985, 1.0, r)); }
void main() {
  float prog = vM1.z; int shape = int(vM1.w + 0.5);
  float e = max(vM3.x, 0.004);
  float urgent = smoothstep(0.7, 1.0, prog);
  float pulse = 0.72 + 0.28 * sin(uTime * vM3.y * (1.0 + urgent * 1.5));
  float r = length(vUv);
  float ang = r > 1e-4 ? fract(atan(vUv.y, vUv.x) / 6.2831853 + 0.25) : 0.0;
  float a = 0.0;
  if (shape == 0) { // danger disc: crisp rim, warning hatch, a fill that grows to the rim at impact
    if (r > 1.0) discard;
    float inside = 1.0 - smoothstep(prog - 0.012, prog, r);
    float front = smoothstep(prog - e * 2.5, prog, r) * inside;
    float hatch = step(0.5, fract((vUv.x + vUv.y) * vM1.x * vM3.z - uTime * 0.7)) * (1.0 - inside);
    a = rimBand(r, e) * pulse * (1.0 + urgent) + inside * (0.16 + 0.6 * front) + hatch * 0.1 + 0.04;
  } else if (shape == 1) { // danger strip along +x: rims, end caps, fill along the length, moving chevrons ahead of it
    float u = vUv.x * 0.5 + 0.5; float v = abs(vUv.y);
    float ec = max(vM3.z, 0.002);
    float rim = smoothstep(1.0 - e, 1.0 - e * 0.45, v);
    float ends = (1.0 - smoothstep(0.0, ec, u)) + smoothstep(1.0 - ec, 1.0, u);
    float chev = step(0.5, fract(u * vM3.w - v * 0.5 - uTime * 1.5)) * 0.16 * step(prog, u);
    float fill = (1.0 - smoothstep(prog - 0.004, prog, u)) * (0.2 + 0.55 * smoothstep(prog - 0.06, prog, u));
    a = (rim + ends) * pulse * (1.0 + urgent) + fill + chev + 0.04;
  } else if (shape == 2) { // ring with an arc that fills clockwise with prog
    if (r > 1.0) discard;
    a = rimBand(r, e) * (ang <= prog ? 1.0 : 0.18) * (vM3.y > 0.0 ? pulse : 1.0);
  } else if (shape == 3) { // soft glow
    if (r > 1.0) discard;
    float f = 1.0 - r * r;
    a = f * f * (vM3.y > 0.0 ? pulse : 1.0);
  } else { // dashed circle with a faint fill
    if (r > 1.0) discard;
    float dash = step(0.45, fract(ang * vM3.z + uTime * 0.25));
    a = rimBand(r, e) * dash + smoothstep(0.9, 1.0, r) * 0.08;
  }
  gl_FragColor = vec4(vM2.rgb * a * vM2.a, 1.0);
  ${FOG_FADE}
}`;

/** Flat additive ground markings, redrawn every frame (telegraphs, beacon rings, strike areas, shockwaves, field glows). */
export function createMarks(scene: Three.Scene, max: number, uniforms: Uniforms) {
  const mat = new THREE.ShaderMaterial({
    uniforms: withFog(uniforms), vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, fog: true, ...ADD,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const { data, next, begin, end, dispose } = createFrameQuads(scene, max, { aM0: 4, aM1: 4, aM2: 4, aM3: 4 }, mat, GROUND_QUAD, 1);
  return {
    begin, end, dispose,
    /** Mark at three (x, y, z), yaw rot, half sizes hx/hz, progress 0..1, colour c × alpha k, edge (fraction), pulse rate, p3/p4 shape params. */
    add(shape: number, posX: number, posY: number, posZ: number, rot: number, hx: number, hz: number, prog: number, color: Color, gain: number, edge = 0.08, pulse = 0, p3 = 0, p4 = 0) {
      if (!Number.isFinite(posX + posY + posZ + rot + prog + edge + pulse + p3 + p4) || !(hx > 0 && hz > 0 && hx < Infinity && hz < Infinity)
        || !(gain > 0 && gain < Infinity)) return;
      let offset = next();
      if (offset < 0) return;
      data[offset++] = posX; data[offset++] = posY; data[offset++] = posZ; data[offset++] = rot;
      data[offset++] = hx; data[offset++] = hz; data[offset++] = prog; data[offset++] = shape;
      data[offset++] = color[0]; data[offset++] = color[1]; data[offset++] = color[2]; data[offset++] = gain;
      data[offset++] = edge; data[offset++] = pulse; data[offset++] = p3; data[offset++] = p4;
    },
  };
}
