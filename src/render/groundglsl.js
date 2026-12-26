// What the ground, road, far terrain and water shaders share: GLSL (wetness, puddle rain rings, snow, sky sheen) and the
// uniforms that point them at the texture library.

/**
 * Points a shader's uniforms {map, detail, layer, scale, mean} at the library's ground arrays (set, or null without a library):
 * per name its layer, tiles per world unit (`digits` decimals; stretch: tile size multiplier) and mean albedo.
 */
export function armLayers(set, names, digits, u, stretch = 1) {
  u.map.value = set?.map || null;
  u.detail.value = set?.detail || null;
  if (!set) return;
  const layers = names.map((name) => Math.max(0, set.layers.indexOf(name)));
  u.layer.value = layers;
  u.scale.value = layers.map((l) => +(1 / (set.size[l] * stretch)).toFixed(digits));
  // never 0: shaders divide by it
  u.mean.value = Float32Array.from(layers.flatMap((l) => [0, 1, 2].map((k) => +Math.max(0.004, set.mean[l * 3 + k]).toFixed(4))));
}

/** GLSL `float name(vec2)`: a stable pseudo-random 0..1 per point. */
export const hashGLSL = (name) => `float ${name}(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`;

/**
 * GLSL shared by the ground and roads: hash/noise helpers, `gRipple` (rain rings in puddles) and the uniforms gEnv
 * (x wet, y snow, z rain, w time), gSnowCol, gSkyRefl.
 */
export const GROUND_COMMON = `
  uniform vec4 gEnv;
  uniform vec3 gSnowCol, gSkyRefl;
  ${hashGLSL('gHash')}
  float gNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // expanding raindrop rings: returns a world-xz normal tilt
  vec2 gRipple(vec2 p, float t) {
    vec2 acc = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 q = p / 7.0 + float(k) * vec2(0.37, 0.71);
      vec2 cell = floor(q);
      vec2 f = fract(q) - 0.5;
      float life = fract(t * 1.3 + gHash(cell + float(k) * 13.1));
      vec2 dv = f - (vec2(gHash(cell + 3.7), gHash(cell + 9.1)) - 0.5) * 0.5;
      float d = length(dv);
      float e = (d - life * 0.45) * 28.0;
      acc += (d > 1e-4 ? dv / d : vec2(0.0)) * exp(-e * e) * (1.0 - life);
    }
    return acc;
  }
  // view-space normal: flattened toward up in puddles, tilted by world-xz detail and rain rings
  vec3 gApplyNormal(vec3 n, vec2 tilt, float pud, vec3 wpos, float near) {
    if (gEnv.z > 0.01 && pud > 0.01) tilt += gRipple(wpos.xz, gEnv.w) * gEnv.z * 0.9 * near * pud;
    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    n = mix(n, up, pud * 0.9) + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz;
    return n * inversesqrt(max(dot(n, n), 1e-6));
  }
  // faint sky reflection on wet ground and puddles (fresnel without pow)
  vec3 gSheen(vec3 n, vec3 viewPos, float pud, float wet) {
    vec3 v = viewPos * inversesqrt(max(dot(viewPos, viewPos), 1e-6));
    float f = 1.0 - clamp(dot(n, v), 0.0, 1.0);
    float f5 = f * f * f * f * f;
    return gSkyRefl * (pud * (0.12 + 0.88 * f5) + wet * 0.1 * f5);
  }`;
