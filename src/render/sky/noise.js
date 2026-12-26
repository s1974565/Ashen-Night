/** GLSL value noise and fbm (OCT octaves) for sky shaders; the hash on fract keeps every input finite. */
export const SKY_NOISE = `
  float skyHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float skyNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float skyFbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < OCT; i++) { v += a * skyNoise(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; }
    return v;
  }`;
