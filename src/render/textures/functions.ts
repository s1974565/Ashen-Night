// GLSL functions the texture generators are written with. withFunctions() prepends only the ones a shader calls, so every
// program stays small: shader compilers (D3D in particular) take their time over code that is never run.

// Every noise is periodic on an integer lattice: it takes uv in [0, 1) and integer frequencies, so tiles wrap seamlessly.
// A function may only call the ones above it.
const FUNCTIONS: Record<string, string> = {
  pcg2: `uvec2 pcg2(uvec2 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
    return v;
  }`,
  hash2: `vec2 hash2(vec2 c, float s) { uvec2 h = pcg2(uvec2(ivec2(c) + 4096) + uvec2(uint(s) * 7919u, uint(s) * 104729u)); return vec2(h) * (1.0 / 4294967295.0); }`,
  hash1: `float hash1(vec2 c, float s) { return hash2(c, s).x; }`,
  grad: `vec2 grad(vec2 c, vec2 per, float s) { float a = hash1(mod(c, per), s) * 6.2831853; return vec2(cos(a), sin(a)); }`,
  // gradient noise in 0..1, period per (integer lattice cells)
  gnoise: `float gnoise(vec2 p, vec2 per, float s) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = dot(grad(i, per, s), f), b = dot(grad(i + vec2(1.0, 0.0), per, s), f - vec2(1.0, 0.0));
    float c = dot(grad(i + vec2(0.0, 1.0), per, s), f - vec2(0.0, 1.0)), d = dot(grad(i + vec2(1.0), per, s), f - vec2(1.0));
    return clamp(0.5 + 0.75 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y), 0.0, 1.0);
  }`,
  fbm: `float fbm(vec2 uv, vec2 f, int oct, float s) {
    float v = 0.0, a = 0.5, w = 0.0;
    for (int i = 0; i < 7; i++) {
      if (i >= oct) break;
      v += a * gnoise(uv * f, f, s + float(i) * 13.0);
      w += a; f *= 2.0; a *= 0.5;
    }
    return v / w;
  }`,
  ridged: `float ridged(vec2 uv, vec2 f, int oct, float s) {
    float v = 0.0, a = 0.5, w = 0.0;
    for (int i = 0; i < 6; i++) {
      if (i >= oct) break;
      float n = 1.0 - abs(gnoise(uv * f, f, s + float(i) * 7.0) * 2.0 - 1.0);
      v += a * n * n;
      w += a; f *= 2.0; a *= 0.5;
    }
    return v / w;
  }`,
  // cellular noise: x = distance to the nearest feature point, y = F2 - F1 (0 on cell borders), z = cell hash, w = second hash
  voronoi: `vec4 voronoi(vec2 uv, vec2 n, float s, float jitter) {
    vec2 p = uv * n, i = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), c = mod(i + g, n);
      vec2 r = g + 0.5 + (hash2(c, s) - 0.5) * jitter - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = hash2(c, s + 5.0); } else if (d < d2) d2 = d;
    }
    d1 = sqrt(d1); d2 = sqrt(d2);
    return vec4(d1, d2 - d1, id);
  }`,
  // thin dark lines along cell borders, broken up by a mask (cracks)
  cracks: `float cracks(vec2 uv, vec2 n, float s, float width, float amount) {
    vec4 v = voronoi(uv + (vec2(fbm(uv, vec2(6.0), 3, s + 2.0), fbm(uv, vec2(6.0), 3, s + 9.0)) - 0.5) * 0.08, n, s, 0.9);
    float line = 1.0 - smoothstep(0.0, width, v.y);
    return line * smoothstep(1.0 - amount, 1.0 - amount + 0.15, fbm(uv, vec2(4.0), 3, s + 4.0));
  }`,
  // drips running down a wall (v up): x = streak strength
  streaks: `float streaks(vec2 uv, float cols, float s) {
    float n = gnoise(vec2(uv.x * cols, uv.y * 2.0), vec2(cols, 2.0), s);
    return smoothstep(0.64, 0.9, n) * (0.6 + 0.4 * gnoise(uv * vec2(cols * 2.0, 8.0), vec2(cols * 2.0, 8.0), s + 3.0));
  }`,
  bricks: `float bricks(vec2 uv, out vec2 cell, out vec2 local) {
    float rows = 48.0, cols = 16.0;
    float r = floor(uv.y * rows);
    float x = uv.x * cols + mod(r, 2.0) * 0.5;
    cell = vec2(mod(floor(x), cols), r);
    local = vec2(fract(x), fract(uv.y * rows));
    vec2 e = min(local, 1.0 - local) * vec2(1.0 / cols * 40.0, 1.0 / rows * 40.0); // edge distance in units (tile = 40)
    return smoothstep(0.04, 0.12, min(e.x, e.y));
  }`,
  roofTiles: `float roofTiles(vec2 uv, out vec2 cell, out vec2 local) {
    float rows = 14.0, cols = 10.0;
    float r = floor(uv.y * rows);
    float x = uv.x * cols + mod(r, 2.0) * 0.5;
    cell = vec2(mod(floor(x), cols), r);
    local = vec2(fract(x), fract(uv.y * rows));
    float arch = sin(local.x * 3.14159);
    return (0.25 + 0.55 * sqrt(max(arch, 0.0))) * (0.55 + 0.45 * local.y) * smoothstep(0.0, 0.06, 1.0 - local.y + 0.02);
  }`,
  planks: `float planks(vec2 uv, float rows, out vec2 cell, out float along) {
    float r = floor(uv.y * rows);
    float off = hash1(vec2(r, 1.0), 31.0);
    float x = uv.x * 2.0 + off;
    cell = vec2(mod(floor(x), 2.0), r);
    along = fract(x);
    float t = fract(uv.y * rows);
    float gap = smoothstep(0.0, 0.05, t) * smoothstep(0.0, 0.05, 1.0 - t) * smoothstep(0.0, 0.006, along) * smoothstep(0.0, 0.006, 1.0 - along);
    return gap;
  }`,
  // grass blades (top-down): coverage and tone of the top blade in two staggered layers
  blades: `vec2 blades(vec2 uv, float n, float s) {
    vec2 p = uv * n, i = floor(p), f = fract(p);
    float cov = 0.0, tone = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), c = mod(i + g, vec2(n));
      vec2 h = hash2(c, s), h2 = hash2(c, s + 3.0);
      vec2 b = g + h - f;
      float a = h2.x * 6.2831853;
      vec2 d = vec2(cos(a), sin(a));
      float len = 0.9 + h2.y * 0.9;
      float t = clamp(dot(-b, d) / len, 0.0, 1.0);
      float dist = length(-b - d * t * len);
      float w = 0.11 * (1.0 - t * 0.85);
      float k = (1.0 - smoothstep(w * 0.6, w, dist)) * (0.45 + 0.55 * t);
      if (k > cov) { cov = k; tone = hash1(c, s + 11.0); }
    }
    return vec2(cov, tone);
  }`,
  // leaves: pointed ellipses at random angles; x = coverage, y = leaf hash, z = across-leaf coordinate (-1..1), w = along (0..1)
  leafLayer: `vec4 leafLayer(vec2 uv, float n, float s) {
    vec2 p = uv * n, i = floor(p), f = fract(p);
    vec4 best = vec4(0.0);
    float top = -1.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), c = mod(i + g, vec2(n));
      vec2 h = hash2(c, s);
      vec2 q = f - (g + 0.5 + (h - 0.5) * 0.8);
      float a = hash1(c, s + 2.0) * 6.2831853;
      vec2 ax = vec2(cos(a), sin(a));
      float L = 0.62 + 0.25 * hash1(c, s + 4.0);
      float al = dot(q, ax) / L, ac = dot(q, vec2(-ax.y, ax.x));
      float w = 0.42 * L * max(1.0 - al * al * 4.0, 0.0);
      float inside = step(abs(al), 0.5) * (1.0 - smoothstep(w * 0.85, w + 1e-4, abs(ac)));
      float z = hash1(c, s + 6.0);
      if (inside > 0.5 && z > top) { top = z; best = vec4(1.0, hash1(c, s + 8.0), ac / max(w, 1e-3), al + 0.5); }
    }
    return best;
  }`,
  stones: `float stones(vec2 uv, float n, float s, out vec4 v) {
    v = voronoi(uv, vec2(n), s, 0.8);
    float r = 0.42 + 0.12 * v.z;
    return sqrt(max(1.0 - (v.x / r) * (v.x / r), 0.0)) * smoothstep(0.0, 0.08, v.y);
  }`,
};

/** `code` preceded by the library functions it calls, directly or through one another. */
export function withFunctions(code: string) {
  const used = new Set<string>();
  const collect = (source: string) => {
    for (const name of Object.keys(FUNCTIONS)) {
      if (used.has(name) || !new RegExp(`\\b${name}\\(`).test(source)) continue;
      used.add(name);
      collect(FUNCTIONS[name]);
    }
  };
  collect(code);
  return [...Object.keys(FUNCTIONS).filter((name) => used.has(name)).map((name) => FUNCTIONS[name]), code].join('\n');
}
