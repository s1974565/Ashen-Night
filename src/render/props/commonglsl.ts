import type * as Three from 'three';
import type { PropTextures } from './shader.ts';
import { PROPS } from '../../config/index.ts';

/** GLSL float and (linear) colour literals. */
export const glslFloat = (value: number) => Number(value).toFixed(4);
export const v3 = (THREE: typeof Three, hex: number) => { const color = new THREE.Color(hex); return `vec3(${glslFloat(color.r)}, ${glslFloat(color.g)}, ${glslFloat(color.b)})`; };

/** Noise, hashing and the leaf / needle masks (shared by the lit pass and the cutout shadow pass). */
export function commonPars(tex: PropTextures | null) {
  const count = tex ? tex.scale.length : 0;
  return /* glsl */`
float pH3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float pN3(vec3 p) {
  vec3 i = floor(p), q = fract(p); q = q * q * (3.0 - 2.0 * q);
  return mix(mix(mix(pH3(i), pH3(i + vec3(1, 0, 0)), q.x), mix(pH3(i + vec3(0, 1, 0)), pH3(i + vec3(1, 1, 0)), q.x), q.y),
             mix(mix(pH3(i + vec3(0, 0, 1)), pH3(i + vec3(1, 0, 1)), q.x), mix(pH3(i + vec3(0, 1, 1)), pH3(i + vec3(1, 1, 1)), q.x), q.y), q.z);
}
#ifdef P_TEX
uniform highp sampler2DArray uPTexA;
uniform highp sampler2DArray uPTexS;
const float P_TSCALE[${Math.max(1, count)}] = float[${Math.max(1, count)}](${(tex ? tex.scale : [0.01]).map(glslFloat).join(', ')});
const float P_TSTRENGTH[${Math.max(1, count)}] = float[${Math.max(1, count)}](${(tex ? PROPS.textures.layers.map((layer) => PROPS.textures.strength[layer as keyof typeof PROPS.textures.strength] ?? 1) : [1]).map(glslFloat).join(', ')});
#endif
// Leaf clusters (ellipses in a jittered grid) or a fir frond on a card; far away the card fills in so it stays solid.
float pLeafMask(vec2 uv, float seed, bool needle, float layer) {
  float far = smoothstep(0.06, 0.2, max(fwidth(uv.x), fwidth(uv.y)));
  vec2 c = uv - 0.5;
  if (needle) {
    float x = abs(c.x), y = uv.y;
    float width = 0.5 * (1.0 - y * 0.6);
    float s = abs(fract(y * 15.0 - x * 6.0 + seed * 3.0) - 0.5);
    float strand = step(s, mix(0.17, 0.5, far));
    return step(x, width) * max(strand, step(x, 0.035)) * step(0.02, y) * step(y, 0.985);
  }
  float edge = step(length(c) * 2.0, 0.8 + 0.2 * pN3(vec3(uv * 4.0, seed * 3.0)));
#ifdef P_TEX
  if (layer > 0.5) return max(texture(uPTexA, vec3(uv * ${glslFloat(PROPS.textures.leafRepeat)}, layer - 1.0)).a, far * 0.8) * edge;
#endif
  float m = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 g = uv * 5.0 + float(i) * vec2(0.5, 0.37);
    vec2 id = floor(g), q = fract(g) - 0.5;
    float h = pH3(vec3(id, seed * 7.0 + float(i)));
    float a = h * 6.2832;
    vec2 p = q - (vec2(fract(h * 13.1), fract(h * 7.7)) - 0.5) * 0.3;
    p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
    m = max(m, step(length(p / vec2(0.44, 0.2)), 1.0));
  }
  return max(m, far * 0.8) * edge;
}
`;
}
