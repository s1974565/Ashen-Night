// How each library texture is painted: `height` returns the height field (0..1) at uv; `look` sets col (sRGB), rough, metal and
// alpha from uv, that height h and the cavity depth cav (0 open .. 1 deep). Both may call the functions in functions.ts; look
// may also read the shared noises big, mid and fine. Height is a pass of its own so normals and AO can sample it cheaply.

const CONCRETE_HEIGHT = `
    float h = 0.55 + 0.25 * fbm(uv, vec2(12.0), 5, 1.0) + 0.1 * gnoise(uv * 160.0, vec2(160.0), 2.0);
    vec4 pv = voronoi(uv, vec2(70.0), 3.0, 0.9);
    h -= 0.45 * step(0.72, pv.z) * (1.0 - smoothstep(0.08, 0.18, pv.x));`;
const CONCRETE_LOOK = `
    col = vec3(0.58, 0.57, 0.55) * (0.86 + 0.2 * big) * (0.93 + 0.1 * fine);
    col *= 1.0 - 0.18 * smoothstep(0.55, 0.8, mid);
    col = mix(col, col * vec3(0.8, 0.78, 0.74), streaks(uv, 24.0, 73.0) * 0.4);
    col = mix(col, vec3(0.66, 0.65, 0.62), smoothstep(0.7, 0.9, fbm(uv, vec2(6.0), 3, 74.0)) * 0.4);
    rough = 0.86 + 0.1 * fine - 0.1 * streaks(uv, 24.0, 73.0);`;

export const GENERATORS = {
  // cast walls: form ties and panel seams
  concrete: {
    height: `${CONCRETE_HEIGHT}
      vec2 tie = abs(fract(uv * 2.0) - 0.5) - vec2(0.25);
      h -= 0.7 * (1.0 - smoothstep(0.006, 0.01, length(tie)));
      float seam = min(min(uv.y, 1.0 - uv.y), min(uv.x, 1.0 - uv.x));
      h -= 0.35 * (1.0 - smoothstep(0.002, 0.006, seam));
      return h;`,
    look: CONCRETE_LOOK,
  },
  // the same without them, for the ground
  concreteFlat: {
    height: `${CONCRETE_HEIGHT}
      return h;`,
    look: CONCRETE_LOOK,
  },
  brick: {
    height: `
      vec2 cell, local;
      float b = bricks(uv, cell, local);
      return mix(0.15 + 0.1 * gnoise(uv * 200.0, vec2(200.0), 4.0), 0.75 + 0.2 * fbm(uv, vec2(48.0), 3, 5.0) - 0.25 * step(0.8, fbm(uv, vec2(24.0), 3, 6.0)), b);`,
    look: `
      vec2 cell, local;
      float b = bricks(uv, cell, local);
      vec2 k = hash2(cell, 75.0);
      vec3 brick = mix(vec3(0.5, 0.24, 0.16), vec3(0.62, 0.33, 0.21), k.x);
      brick = mix(brick, vec3(0.3, 0.16, 0.12), step(0.86, k.y));
      brick = mix(brick, vec3(0.55, 0.45, 0.38), step(0.95, k.y) * 0.7);
      brick *= 0.88 + 0.2 * fine * mid;
      vec3 mortar = vec3(0.6, 0.58, 0.53) * (0.85 + 0.2 * fine);
      col = mix(mortar, brick, b);
      col = mix(col, vec3(0.74, 0.72, 0.66), smoothstep(0.68, 0.85, fbm(uv, vec2(5.0), 4, 76.0)) * 0.45); // efflorescence
      col *= 1.0 - 0.3 * streaks(uv, 16.0, 77.0) - 0.15 * smoothstep(0.4, 0.9, big);
      rough = mix(0.95, 0.85, b);`,
  },
  plaster: {
    height: `
      float h = 0.5 + 0.3 * fbm(uv, vec2(24.0), 5, 7.0) + 0.15 * gnoise(uv * 128.0, vec2(128.0), 8.0);
      h -= 0.4 * cracks(uv, vec2(5.0), 9.0, 0.02, 0.35);
      h -= 0.25 * smoothstep(0.66, 0.7, fbm(uv, vec2(5.0), 4, 10.0));
      return h;`,
    look: `
      col = vec3(0.84, 0.82, 0.78) * (0.92 + 0.1 * mid) * (0.96 + 0.06 * fine);
      float flake = smoothstep(0.66, 0.7, fbm(uv, vec2(5.0), 4, 10.0));
      col = mix(col, vec3(0.55, 0.54, 0.51), flake);
      vec4 pv = voronoi(uv, vec2(3.0), 78.0, 1.0);
      col *= mix(1.0, 0.92 + 0.12 * pv.z, step(0.6, pv.w)); // repainted patches
      col *= 1.0 - 0.16 * streaks(uv, 18.0, 79.0) - 0.4 * cracks(uv, vec2(5.0), 9.0, 0.02, 0.35);
      rough = 0.88 + 0.08 * fine;`,
  },
  siding: {
    height: `
      float t = fract(uv.y * 16.0);
      float lip = smoothstep(0.0, 0.04, t);
      float joint = smoothstep(0.0, 0.004, 0.5 - abs(fract(uv.x * 3.0 + hash1(vec2(floor(uv.y * 16.0), 0.0), 12.0)) - 0.5));
      return (0.35 + 0.6 * (1.0 - t) * lip + 0.04 * gnoise(uv * vec2(4.0, 256.0), vec2(4.0, 256.0), 13.0)) * mix(0.75, 1.0, joint);`,
    look: `
      float peel = smoothstep(0.64, 0.68, fbm(uv * vec2(1.0, 1.0), vec2(6.0, 12.0), 4, 80.0));
      float grain = gnoise(uv * vec2(4.0, 256.0), vec2(4.0, 256.0), 13.0);
      col = mix(vec3(0.83, 0.82, 0.79), vec3(0.46, 0.42, 0.37) * (0.85 + 0.3 * grain), peel);
      col *= (0.93 + 0.08 * mid) * (1.0 - 0.14 * streaks(uv, 20.0, 81.0));
      col *= 0.8 + 0.2 * smoothstep(0.0, 0.25, fract(uv.y * 16.0));
      rough = mix(0.62, 0.92, peel);`,
  },
  roofTile: {
    height: `
      vec2 cell, local;
      float h = roofTiles(uv, cell, local);
      return h + 0.05 * gnoise(uv * 160.0, vec2(160.0), 14.0);`,
    look: `
      vec2 cell, local;
      roofTiles(uv, cell, local);
      vec2 k = hash2(cell, 82.0);
      col = mix(vec3(0.46, 0.22, 0.15), vec3(0.58, 0.31, 0.2), k.x) * (0.85 + 0.2 * k.y);
      col = mix(col, vec3(0.33, 0.3, 0.28), step(0.9, k.y) * 0.6);
      float moss = smoothstep(0.55, 0.75, fbm(uv, vec2(6.0), 4, 83.0)) * (0.4 + 0.6 * cav);
      col = mix(col, vec3(0.26, 0.29, 0.17), moss * 0.8);
      col *= 1.0 - 0.25 * streaks(uv, 10.0, 84.0);
      rough = mix(0.78, 0.95, moss);`,
  },
  roofMetal: {
    height: `
      float c = 0.5 + 0.5 * sin(uv.x * 6.2831853 * 16.0);
      float lap = smoothstep(0.0, 0.01, fract(uv.y * 2.0)) * (0.85 + 0.15 * fract(uv.y * 2.0));
      return c * 0.8 * lap + 0.08 * fbm(uv, vec2(8.0), 3, 15.0) - 0.1 * step(0.97, fract(uv.y * 2.0));`,
    look: `
      float rustM = smoothstep(0.68, 0.85, fbm(uv, vec2(6.0, 3.0), 4, 85.0) + streaks(uv, 16.0, 86.0) * 0.2 + step(0.96, fract(uv.y * 2.0)) * 0.25);
      col = mix(vec3(0.62, 0.63, 0.64) * (0.9 + 0.12 * mid), vec3(0.42, 0.22, 0.11) * (0.8 + 0.4 * fine), rustM);
      col *= 1.0 - 0.2 * streaks(uv, 32.0, 87.0);
      metal = mix(0.75, 0.15, rustM);
      rough = mix(0.42 + 0.1 * mid, 0.85, rustM);`,
  },
  asphalt: {
    height: `
      vec4 v;
      float s = stones(uv, 140.0, 16.0, v);
      float h = 0.3 + 0.35 * s * step(0.35, v.w) + 0.15 * fbm(uv, vec2(10.0), 4, 17.0);
      return h - 0.45 * cracks(uv, vec2(4.0), 18.0, 0.03, 0.4);`,
    look: `
      vec4 v;
      float s = stones(uv, 140.0, 16.0, v);
      col = vec3(0.17, 0.17, 0.18) * (0.85 + 0.3 * big);
      col = mix(col, vec3(0.32, 0.31, 0.3) + 0.18 * v.z, s * step(0.35, v.w) * 0.8);
      vec4 pv = voronoi(uv, vec2(6.0), 88.0, 1.0);
      float tarPatch = step(0.9, pv.z) * smoothstep(0.0, 0.03, pv.y);
      col = mix(col, vec3(0.13, 0.13, 0.135), tarPatch * 0.8);
      col *= 1.0 - 0.35 * smoothstep(0.6, 0.85, fbm(uv, vec2(5.0), 4, 89.0)); // oil and soot
      col *= 1.0 - 0.6 * cracks(uv, vec2(4.0), 18.0, 0.03, 0.4);
      rough = mix(0.92, 0.78, tarPatch) - 0.05 * s;`,
  },
  metal: {
    height: `
      return 0.5 + 0.06 * gnoise(uv * vec2(2.0, 400.0), vec2(2.0, 400.0), 19.0) + 0.05 * fbm(uv, vec2(6.0), 3, 20.0);`,
    look: `
      col = vec3(0.6, 0.61, 0.62) * (0.9 + 0.12 * mid) * (0.96 + 0.06 * gnoise(uv * vec2(2.0, 400.0), vec2(2.0, 400.0), 19.0));
      float smudge = smoothstep(0.5, 0.8, fbm(uv, vec2(5.0), 4, 90.0));
      float scratch = 1.0 - smoothstep(0.0, 0.01, abs(gnoise(uv * vec2(24.0, 3.0), vec2(24.0, 3.0), 91.0) - 0.5));
      metal = 1.0;
      rough = 0.34 + 0.14 * smudge - 0.1 * scratch;
      col *= 1.0 - 0.06 * smudge;`,
  },
  paintedMetal: {
    height: `
      float chip = smoothstep(0.62, 0.64, fbm(uv, vec2(10.0), 5, 21.0));
      return 0.6 - 0.25 * chip + 0.03 * gnoise(uv * 96.0, vec2(96.0), 22.0);`,
    look: `
      float chip = smoothstep(0.62, 0.64, fbm(uv, vec2(10.0), 5, 21.0));
      float halo = smoothstep(0.56, 0.62, fbm(uv, vec2(10.0), 5, 21.0)) - chip;
      float bare = step(0.5, gnoise(uv * 40.0, vec2(40.0), 92.0));
      vec3 under = mix(vec3(0.42, 0.2, 0.12), vec3(0.5, 0.5, 0.5), bare);
      col = vec3(0.8, 0.8, 0.78) * (0.92 + 0.08 * mid);
      col = mix(col, vec3(0.5, 0.3, 0.18), halo * 0.35);
      col = mix(col, under, chip);
      col *= 1.0 - 0.12 * streaks(uv, 20.0, 93.0);
      metal = chip * bare * 0.85;
      rough = mix(0.5 + 0.1 * mid, mix(0.85, 0.4, bare), chip);`,
  },
  rust: {
    height: `
      vec4 pv = voronoi(uv, vec2(40.0), 23.0, 0.9);
      return 0.4 + 0.4 * fbm(uv, vec2(8.0), 6, 24.0) - 0.3 * step(0.6, pv.z) * (1.0 - smoothstep(0.1, 0.3, pv.x));`,
    look: `
      col = mix(vec3(0.24, 0.12, 0.07), vec3(0.52, 0.26, 0.11), smoothstep(0.3, 0.7, mid));
      col = mix(col, vec3(0.6, 0.4, 0.2), smoothstep(0.65, 0.85, fine * big) * 0.6);
      col *= 0.8 + 0.3 * h;
      metal = 0.15;
      rough = 0.88 + 0.08 * fine;`,
  },
  wood: {
    height: `
      vec2 cell; float along;
      float g = planks(uv, 8.0, cell, along);
      float grain = gnoise(vec2(uv.x * 3.0, uv.y * 8.0 * 24.0 + fbm(uv, vec2(6.0, 2.0), 3, 25.0) * 6.0), vec2(3.0, 192.0), 26.0);
      return g * (0.65 + 0.12 * grain + 0.1 * fbm(uv, vec2(2.0, 24.0), 3, 27.0));`,
    look: `
      vec2 cell; float along;
      planks(uv, 8.0, cell, along);
      vec2 k = hash2(cell, 94.0);
      float grain = gnoise(vec2(uv.x * 3.0, uv.y * 8.0 * 24.0 + fbm(uv, vec2(6.0, 2.0), 3, 25.0) * 6.0), vec2(3.0, 192.0), 26.0);
      vec3 brown = mix(vec3(0.42, 0.3, 0.2), vec3(0.55, 0.4, 0.27), k.x) * (0.8 + 0.35 * grain);
      vec3 grey = vec3(0.47, 0.45, 0.42) * (0.85 + 0.3 * grain);
      col = mix(brown, grey, smoothstep(0.35, 0.75, k.y * 0.6 + big * 0.6));
      vec4 kv = voronoi(uv, vec2(4.0, 8.0) * 2.0, 95.0, 0.8);
      col *= 1.0 - 0.45 * step(0.85, kv.z) * (1.0 - smoothstep(0.05, 0.12, kv.x));
      col *= 1.0 - 0.2 * smoothstep(0.6, 0.9, mid);
      rough = 0.82 + 0.1 * grain;`,
  },
  bark: {
    height: `
      vec2 q = uv + vec2(0.04 * fbm(uv, vec2(2.0, 4.0), 3, 28.0), 0.0);
      return ridged(q, vec2(9.0, 2.0), 4, 29.0) * 0.75 + 0.25 * fbm(uv, vec2(24.0, 12.0), 3, 30.0);`,
    look: `
      col = mix(vec3(0.2, 0.16, 0.13), vec3(0.42, 0.37, 0.32), h) * (0.9 + 0.15 * fine);
      float lichen = smoothstep(0.65, 0.8, fbm(uv, vec2(4.0, 2.0), 4, 96.0)) * h;
      col = mix(col, vec3(0.46, 0.5, 0.4), lichen * 0.7);
      rough = 0.95;`,
  },
  leaves: {
    height: `
      vec4 a = leafLayer(uv, 5.0, 31.0), b = leafLayer(uv + vec2(0.1, 0.13), 7.0, 32.0);
      vec4 l = a.x > 0.5 ? a : b;
      return l.x * (0.5 + 0.4 * (1.0 - l.z * l.z)) - 0.1 * (1.0 - smoothstep(0.0, 0.08, abs(l.z)));`,
    look: `
      vec4 a = leafLayer(uv, 5.0, 31.0), b = leafLayer(uv + vec2(0.1, 0.13), 7.0, 32.0);
      vec4 l = a.x > 0.5 ? a : b;
      alpha = l.x;
      vec3 g = mix(vec3(0.16, 0.24, 0.09), vec3(0.32, 0.36, 0.14), l.y);
      g = mix(g, vec3(0.42, 0.33, 0.14), step(0.9, l.y) * 0.7); // a few turning leaves
      g *= 0.82 + 0.3 * l.w * (1.0 - 0.5 * abs(l.z));
      g *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.08, abs(l.z))); // midrib
      col = g * (a.x > 0.5 ? 1.0 : 0.78);
      rough = 0.62;`,
  },
  grass: {
    height: `
      vec2 a = blades(uv, 28.0, 33.0), b = blades(uv, 44.0, 34.0);
      return max(a.x, b.x * 0.85) * 0.8 + 0.2 * fbm(uv, vec2(8.0), 3, 35.0);`,
    look: `
      vec2 a = blades(uv, 28.0, 33.0), b = blades(uv, 44.0, 34.0);
      vec2 top = a.x >= b.x * 0.85 ? a : b;
      float cov = max(a.x, b.x * 0.85);
      vec3 g = mix(vec3(0.2, 0.28, 0.12), vec3(0.34, 0.38, 0.17), top.y);
      g = mix(g, vec3(0.5, 0.45, 0.27), step(0.82, top.y) * 0.75 + smoothstep(0.6, 0.85, big) * 0.3); // dry blades
      vec3 soil = vec3(0.17, 0.14, 0.1);
      col = mix(soil, g, smoothstep(0.05, 0.4, cov)) * (0.9 + 0.15 * mid);
      rough = 0.88;`,
  },
  dirt: {
    height: `
      vec4 v;
      float s = stones(uv, 36.0, 36.0, v);
      float h = 0.4 + 0.3 * fbm(uv, vec2(10.0), 5, 37.0) + 0.4 * s * step(0.96, v.w);
      vec4 cv = voronoi(uv, vec2(9.0), 38.0, 0.9);
      return h + 0.15 * (1.0 - smoothstep(0.0, 0.5, cv.x)) - 0.2 * cracks(uv, vec2(6.0), 39.0, 0.03, 0.25);`,
    look: `
      vec4 v;
      float s = stones(uv, 36.0, 36.0, v);
      col = mix(vec3(0.33, 0.26, 0.19), vec3(0.42, 0.34, 0.25), big) * (0.85 + 0.25 * fine);
      col = mix(col, mix(col, vec3(0.38, 0.35, 0.31), 0.5) * (0.85 + 0.25 * v.z), s * step(0.96, v.w));
      col *= 1.0 - 0.35 * cav;
      rough = 0.95 - 0.1 * s;`,
  },
  rock: {
    height: `
      float strata = sin(uv.y * 6.2831853 * 6.0 + fbm(uv, vec2(4.0), 3, 40.0) * 6.0) * 0.5 + 0.5;
      return 0.55 * ridged(uv, vec2(5.0), 5, 41.0) + 0.15 * strata + 0.2 * fbm(uv, vec2(16.0), 4, 42.0) - 0.35 * cracks(uv, vec2(5.0), 43.0, 0.03, 0.55);`,
    look: `
      col = vec3(0.44, 0.43, 0.42) * (0.75 + 0.4 * mid) * (0.9 + 0.15 * fine);
      col = mix(col, vec3(0.5, 0.45, 0.38), smoothstep(0.5, 0.8, big) * 0.5);
      float lichen = smoothstep(0.7, 0.85, fbm(uv, vec2(8.0), 4, 97.0));
      col = mix(col, mix(vec3(0.5, 0.52, 0.42), vec3(0.6, 0.45, 0.25), step(0.5, fine)), lichen * 0.6);
      col *= 1.0 - 0.4 * cav;
      rough = 0.84 + 0.1 * fine;`,
  },
  sand: {
    height: `
      float rip = sin(uv.y * 6.2831853 * 10.0 + fbm(uv, vec2(3.0), 3, 44.0) * 7.0) * 0.5 + 0.5;
      return 0.5 + 0.25 * rip * rip + 0.15 * gnoise(uv * 300.0, vec2(300.0), 45.0) + 0.1 * fbm(uv, vec2(8.0), 3, 46.0);`,
    look: `
      col = vec3(0.64, 0.57, 0.44) * (0.9 + 0.14 * mid) * (0.92 + 0.16 * gnoise(uv * 300.0, vec2(300.0), 45.0));
      col *= 1.0 - 0.35 * step(0.93, gnoise(uv * 260.0, vec2(260.0), 98.0)); // dark mineral grains
      rough = 0.96;`,
  },
  snow: {
    height: `
      return 0.5 + 0.35 * fbm(uv, vec2(5.0), 5, 47.0) + 0.06 * sin(uv.y * 6.2831853 * 7.0 + fbm(uv, vec2(3.0), 2, 48.0) * 5.0);`,
    look: `
      col = mix(vec3(0.9, 0.92, 0.95), vec3(0.74, 0.8, 0.9), cav * 0.8 + (1.0 - h) * 0.25);
      float spark = step(0.985, hash1(floor(uv * 512.0), 99.0));
      rough = mix(0.7, 0.2, spark);`,
  },
  chitin: {
    height: `
      vec4 v;
      v = voronoi(uv, vec2(6.0), 49.0, 0.7);
      float dome = 1.0 - v.x * v.x * 1.2;
      return clamp(dome * smoothstep(0.0, 0.06, v.y) + 0.05 * gnoise(uv * 96.0, vec2(96.0), 50.0) - 0.08 * step(0.85, gnoise(uv * 48.0, vec2(48.0), 51.0)), 0.0, 1.0);`,
    look: `
      vec4 v;
      v = voronoi(uv, vec2(6.0), 49.0, 0.7);
      col = mix(vec3(0.09, 0.07, 0.06), vec3(0.24, 0.15, 0.1), v.z * 0.7 + h * 0.3);
      col = mix(col, vec3(0.36, 0.3, 0.24), (1.0 - smoothstep(0.0, 0.1, v.y)) * 0.5); // worn plate edges
      rough = mix(0.28, 0.65, 1.0 - smoothstep(0.0, 0.1, v.y)) + 0.1 * fine;`,
  },
  fabric: {
    height: `
      vec2 t = uv * 48.0;
      float warp = sin(fract(t.x) * 3.14159), weft = sin(fract(t.y) * 3.14159);
      float over = mod(floor(t.x) + floor(t.y), 2.0);
      return mix(warp * (0.6 + 0.4 * weft), weft * (0.6 + 0.4 * warp), over) * 0.8 + 0.2 * gnoise(uv * 256.0, vec2(256.0), 52.0);`,
    look: `
      col = vec3(0.6, 0.6, 0.57) * (0.85 + 0.2 * h) * (1.0 - 0.25 * smoothstep(0.55, 0.85, fbm(uv, vec2(4.0), 4, 100.0)));
      rough = 0.95;`,
  },
  gravel: {
    height: `
      vec4 v;
      float a = stones(uv, 30.0, 54.0, v);
      vec4 v2; float b = stones(uv + 0.37, 52.0, 55.0, v2);
      return max(a, b * 0.7);`,
    look: `
      vec4 v;
      vec4 v2; float a = stones(uv, 30.0, 54.0, v); stones(uv + 0.37, 52.0, 55.0, v2);
      float tone = a > 0.05 ? v.z : v2.z;
      col = mix(vec3(0.2, 0.19, 0.18), vec3(0.38, 0.37, 0.35) + 0.22 * tone - vec3(0.0, 0.02, 0.04) * step(0.7, tone), smoothstep(0.02, 0.2, h));
      rough = 0.9;`,
  },
  ash: {
    height: `
      vec4 v;
      return 0.45 + 0.3 * fbm(uv, vec2(12.0), 5, 56.0) + 0.15 * stones(uv, 90.0, 57.0, v) * step(0.75, v.w);`,
    look: `
      col = vec3(0.45, 0.45, 0.46) * (0.8 + 0.3 * mid) * (0.92 + 0.12 * fine);
      col *= 1.0 - 0.6 * step(0.86, gnoise(uv * 120.0, vec2(120.0), 103.0)); // char flecks
      rough = 0.97;`,
  },
  mud: {
    height: `
      return 0.4 + 0.45 * fbm(uv, vec2(5.0), 5, 58.0) + 0.1 * gnoise(uv * 64.0, vec2(64.0), 59.0);`,
    look: `
      col = vec3(0.22, 0.18, 0.13) * (0.85 + 0.3 * big);
      rough = mix(0.3, 0.85, smoothstep(0.35, 0.65, h));`,
  },
  ice: {
    height: `
      return 0.6 + 0.1 * fbm(uv, vec2(4.0), 3, 60.0) - 0.4 * cracks(uv, vec2(4.0), 61.0, 0.015, 0.7) - 0.25 * cracks(uv, vec2(11.0), 62.0, 0.012, 0.5);`,
    look: `
      col = vec3(0.62, 0.72, 0.8) * (0.9 + 0.12 * big) + vec3(0.25) * (1.0 - smoothstep(0.3, 0.5, h));
      rough = 0.12 + 0.2 * (1.0 - smoothstep(0.3, 0.55, h));`,
  },
};
