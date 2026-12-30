import type * as Three from 'three';
import type { PropTextures, Grown } from './shader.ts';
// Fragment side of the prop shader: texture layers, procedural patterns, weathering, then cover, wetness, damage and normals.
import { PROPS } from '../../config/index.ts';
import { commonPars, glslFloat, v3 } from './commonglsl.ts';
import { facadeGlsl } from './facadeglsl.ts';
import { BOARD_SPAN, GLOW_FIRST, GLOW_STEPS, PAT } from './patterns.ts';

export function fragmentPars(THREE: typeof Three, tex: PropTextures | null) {
  const pattern = PROPS.pattern, windows = pattern.windows, WX = PROPS.weather, TX = PROPS.textures;
  const win = (key: keyof typeof windows) => `vec4(${windows[key].slice(0, 4).map(glslFloat).join(', ')})`;
  const sill = (key: keyof typeof windows) => glslFloat(windows[key][4]);
  const replace = TX.replace.map((value) => `pat == ${PAT[value]}`).join(' || ');
  return /* glsl */`
uniform float uPTime; uniform float uPLit; uniform vec4 uPCover; uniform float uPWet; uniform float uPMoss; uniform float uPAsh;
uniform vec3 uPKey; uniform vec3 uPKeyCol;
#ifdef P_GROWN
uniform sampler2D uPGrowth; uniform vec4 uPGrowAt;
#endif
varying vec3 vPW; varying vec3 vPN; varying vec2 vPUv; varying vec4 vPMat; varying vec4 vPS; varying vec3 vPRM; varying vec3 vPHeat;
${commonPars(tex)}
#ifdef P_LOW
float pFbm(vec3 p) { return pN3(p); }
#else
float pFbm(vec3 p) { return pN3(p) * 0.55 + pN3(p * 2.03 + 7.1) * 0.3 + pN3(p * 4.1 + 3.3) * 0.15; }
#endif
float pEdge(vec2 q, vec2 size) { vec2 e = min(q, 1.0 - q) * size; return min(e.x, e.y); }
// how visible a pattern feature of size world units still is (fades to 0 when it shrinks below a few pixels)
float pAA(vec2 uv, float size) { vec2 w = fwidth(uv); return 1.0 - smoothstep(0.12, 0.45, max(w.x, w.y) / size); }
// texture layer state for the normal pass: tangent normal, its strength, the uv it was sampled at
vec3 pTN = vec3(0.0, 0.0, 1.0); float pTNk = 0.0; vec2 pTUv = vec2(0.0);
// object and piece ids quantized first: interpolated 'constant' varyings wobble in the last bits, and hashes amplify that
float pObjId() { return floor(vPS.w + 0.5) * 0.37 + floor(vPMat.w * 255.0 + 0.5) * 0.173; }
// how much of the fragment keeps the texture normal and the fake bevel (glass and glows set it to 0)
float pNMask = 1.0;
bool pTriplanar = false;

/** Library texture on a surface: relative albedo detail, roughness and AO (amount k: 1 = replaces the pattern). */
void pTexture(float layer, vec2 uv, vec3 wp, vec3 n, float k, inout vec3 col, inout float rough) {
#ifdef P_TEX
  if (layer < 0.5) return;
  float L = layer - 1.0;
  float s = P_TSCALE[int(L)];
  k *= P_TSTRENGTH[int(L)];
  vec4 a; vec4 sf;
  vec3 mean = textureLod(uPTexA, vec3(0.5, 0.5, L), 14.0).rgb;
  vec4 meanS = textureLod(uPTexS, vec3(0.5, 0.5, L), 14.0);
  if (pTriplanar) {
    vec3 w = abs(n); w = w * w * w; w /= max(w.x + w.y + w.z, 1e-4);
    vec2 ux = wp.zy * s, uy = wp.xz * s, uz = wp.xy * s;
    a = texture(uPTexA, vec3(ux, L)) * w.x + texture(uPTexA, vec3(uy, L)) * w.y + texture(uPTexA, vec3(uz, L)) * w.z;
    pTUv = w.y > max(w.x, w.z) ? uy : w.x > w.z ? ux : uz;
    sf = texture(uPTexS, vec3(pTUv, L));
  } else {
    pTUv = uv * s;
    a = texture(uPTexA, vec3(pTUv, L));
    sf = texture(uPTexS, vec3(pTUv, L));
  }
  vec3 rel = clamp(a.rgb / max(mean, vec3(0.03)), 0.0, 2.5);
  col *= mix(vec3(1.0), rel, k);
  rough = clamp(rough * mix(1.0, sf.b / max(meanS.b, 0.05), k * 0.8), 0.04, 1.0);
  col *= mix(1.0, sf.a / max(meanS.a, 0.2), 0.7 * k);
  vec2 txy = sf.xy * 2.0 - 1.0;
  pTN = vec3(txy, sqrt(max(0.0, 1.0 - dot(txy, txy))));
  pTNk = ${glslFloat(TX.normal)} * (0.5 + 0.5 * k);
#endif
}

${facadeGlsl(THREE)}/** Every pattern: edits albedo, roughness, metalness; returns bump height; adds emission. */
float pShade(inout vec3 col, inout float rough, inout float metal, inout vec3 emit, vec3 n) {
  int pat = int(vPMat.x + 0.5);
  float hu = floor(vPMat.y + 0.5), prm = floor(vPMat.z + 0.5), seed = vPMat.w, dmg = vPS.x, layer = floor(vPRM.z + 0.5);
  vec2 uv = vPUv; vec3 wp = vPW;
  float hb = wp.y - vPS.z;
  bool side = abs(n.y) < 0.6;
  float h = 0.0;
  if (pat >= ${GLOW_FIRST}) {
    pNMask = 0.0;
    float k = prm / ${GLOW_STEPS}.0;
    if (pat == ${PAT.neon}) k *= (seed < 0.3 || dmg > 0.3) ? step(0.12 + dmg * 0.4, pN3(vec3(uPTime * 11.0, seed * 91.0, 0.0))) * 0.9 + 0.1 : 1.0;
    else if (pat == ${PAT.blink}) k *= fract(uPTime / ${glslFloat(PROPS.blink.period)}) < ${glslFloat(PROPS.blink.on)} ? 1.0 : 0.05;
    else if (pat == ${PAT.pulse}) k *= 0.55 + 0.45 * sin(uPTime * ${glslFloat(PROPS.cache.pulse * 6.2832)} + seed * 6.0);
    else if (pat == ${PAT.traffic}) {
      float ph = fract(uPTime / ${glslFloat(PROPS.traffic.period)} + seed);
      float on = prm < 0.5 ? step(0.5, ph) : prm < 1.5 ? step(0.5 - ${glslFloat(PROPS.traffic.amber)}, ph) * step(ph, 0.5) : step(ph, 0.5 - ${glslFloat(PROPS.traffic.amber)});
      k = 4.0 * (0.04 + 0.96 * on);
    }
    k *= 1.0 - step(0.9, dmg);
    emit += col * k;
    col *= 0.04;
    rough = 0.4;
    return 0.0;
  }
  bool replaced = false;
  // the tops of wall-patterned boxes are flat roofs: tar membrane, not brick or siding
  if (!side && (pat == ${PAT.brick} || pat == ${PAT.siding})) {
    col *= 0.5 + 0.25 * pFbm(wp * 0.08);
    rough = 0.95; metal = 0.0;
    return 0.0;
  }
#ifdef P_TEX
  bool roofTop = !side && pat >= ${PAT.winPlaster} && pat <= ${PAT.curtain};
  if (layer > 0.5 && pat != ${PAT.leaf} && !roofTop) {
    replaced = ${replace};
    pTriplanar = pat == ${PAT.rock};
    pTexture(layer, uv, wp, n, replaced ? 1.0 : ${glslFloat(TX.detail)}, col, rough);
  }
#endif
  if (pat == ${PAT.plain}) {
    if (!replaced) col *= 0.88 + 0.24 * pFbm(wp * 0.05);
  } else if (pat == ${PAT.brick}) {
    if (!replaced) { h = pBrick(uv, col, seed); rough = mix(0.98, rough, h); }
  } else if (pat == ${PAT.siding}) {
    if (!replaced) {
      float q = fract(uv.y / ${glslFloat(pattern.siding)});
      h = q;
      col *= (0.72 + 0.28 * smoothstep(0.0, 0.3, q)) * (0.92 + 0.12 * pH3(vec3(floor(uv.y / ${glslFloat(pattern.siding)}), seed, 2.0)));
    }
  } else if (pat == ${PAT.grate}) { // bars one looks through into the dark, seen on edge a plate
      vec2 cell = uv / vec2(${pattern.grate.map(glslFloat).join(', ')}), w = fwidth(cell), at = abs(fract(cell) - 0.5);
      float bar = max(mix(smoothstep(0.3 - w.x, 0.3 + w.x, at.x), 0.45, smoothstep(0.25, 0.7, w.x)), mix(smoothstep(0.42 - w.y, 0.42 + w.y, at.y), 0.16, smoothstep(0.25, 0.7, w.y)));
      col *= 0.12 + 0.88 * bar;
  } else if (pat == ${PAT.corrugated} || pat == ${PAT.metal}) {
    if (!replaced) {
      if (pat == ${PAT.corrugated}) { h = 0.5 + 0.5 * sin(uv.x * ${glslFloat(6.2832 / pattern.rib)}); col *= 0.82 + 0.28 * h; }
      else { float s = fract(uv.x / 46.0 + 0.5); h = smoothstep(0.0, 0.03, s) * (1.0 - smoothstep(0.97, 1.0, s)); col *= 0.7 + 0.3 * h; }
      col *= 0.86 + 0.14 * pN3(vec3(uv.x * 0.3, uv.y * 0.012, seed * 7.0));
    }
    float r = smoothstep(0.55, 0.85, pFbm(vec3(uv.x * 0.07, uv.y * 0.03, seed * 3.0))) * (1.0 - smoothstep(4.0, 40.0, hb)) + smoothstep(0.7, 0.95, pFbm(wp * 0.04));
    col = mix(col, vec3(0.2, 0.08, 0.035), clamp(r, 0.0, 1.0) * 0.7);
    rough = mix(rough, 0.9, clamp(r, 0.0, 1.0));
  } else if (pat == ${PAT.panel}) {
    h = pPanel(uv, vec2(${glslFloat(pattern.panel[0])}, ${glslFloat(pattern.panel[1])}), col, seed);
  } else if (pat == ${PAT.shingle}) {
    float row = floor(uv.y / ${glslFloat(pattern.shingle[1])});
    float uu = uv.x / ${glslFloat(pattern.shingle[0])} + 0.5 * mod(row, 2.0);
    float q = fract(uv.y / ${glslFloat(pattern.shingle[1])});
    float gap = smoothstep(0.0, 0.08, fract(uu)) * (1.0 - smoothstep(0.92, 1.0, fract(uu)));
    h = q * gap;
    col *= (0.6 + 0.4 * q) * (0.8 + 0.35 * pH3(vec3(floor(uu), row, seed))) * (0.75 + 0.25 * gap);
  } else if (pat == ${PAT.tile}) {
    if (!replaced) {
      float s = abs(sin(uv.x * ${glslFloat(Math.PI / pattern.tile[0])}));
      float q = fract(uv.y / ${glslFloat(pattern.tile[1])});
      h = s * 0.6 + q * 0.4;
      col *= (0.62 + 0.38 * s) * (0.72 + 0.28 * q) * (0.88 + 0.24 * pH3(vec3(floor(uv.x / ${glslFloat(pattern.tile[0])}), floor(uv.y / ${glslFloat(pattern.tile[1])}), seed)));
    }
  } else if (pat == ${PAT.plank}) {
    if (!replaced) {
      float q = fract(uv.x / ${glslFloat(pattern.plank)});
      float gap = smoothstep(0.0, 0.07, q) * (1.0 - smoothstep(0.93, 1.0, q));
      h = gap;
      col *= (0.55 + 0.45 * gap) * (0.82 + 0.3 * pN3(vec3(uv.x * 0.5, uv.y * 0.05, seed * 5.0))) * (0.85 + 0.25 * pH3(vec3(floor(uv.x / ${glslFloat(pattern.plank)}), seed, 1.0)));
    }
  } else if (pat == ${PAT.stone}) {
    h = pStone(uv, col, seed);
  } else if (pat == ${PAT.rust}) {
    if (!replaced) {
      float r = pFbm(wp * 0.08);
      col = mix(col, col * vec3(1.25, 0.75, 0.5), r);
      h = pFbm(wp * 0.25) * 0.6;
    }
  } else if (pat >= ${PAT.winPlaster} && pat <= ${PAT.curtain}) {
    if (!side) {
      col *= 0.5 + 0.25 * pFbm(wp * 0.08);
      rough = 0.95; metal = 0.0;
    } else {
      vec4 W; float sl; float wall = 1.0; float kind = 0.0;
      if (pat == ${PAT.winPlaster}) { W = ${win('winPlaster')}; sl = ${sill('winPlaster')}; if (!replaced) col *= 0.88 + 0.24 * pFbm(wp * 0.05); }
      else if (pat == ${PAT.winBrick}) { W = ${win('winBrick')}; sl = ${sill('winBrick')}; if (!replaced) wall = pBrick(uv, col, seed); }
      else if (pat == ${PAT.winStone}) { W = ${win('winStone')}; sl = ${sill('winStone')}; wall = pStone(uv, col, seed); }
      else if (pat == ${PAT.winPanel}) { W = ${win('winPanel')}; sl = ${sill('winPanel')}; wall = pPanel(uv + vec2(W.x * 0.5, 0.0), W.xy, col, seed); }
      else if (pat == ${PAT.winOffice}) { W = ${win('winOffice')}; sl = ${sill('winOffice')}; kind = 1.0; if (!replaced) col *= 0.9 + 0.15 * pFbm(wp * 0.04); }
      else { W = ${win('curtain')}; sl = ${sill('curtain')}; kind = 3.0; }
      h = pFacade(uv, hu, prm, W, sl, seed, kind, dmg, n, col, rough, metal, emit) * wall;
    }
  } else if (pat == ${PAT.litwin} || pat == ${PAT.shopfront}) {
    float H2 = max(prm, 1.0);
    bool shop = pat == ${PAT.shopfront};
    float ex = hu - abs(uv.x), ey = min(uv.y, H2 - uv.y);
    float frame = 1.0 - step(1.3, min(ex, ey));
    float hsh = pH3(vec3(pObjId(), 0.71, floor(uv.x / 30.0)));
    float lit = step(hsh, shop ? min(1.0, uPLit + 0.3) : uPLit) * step(dmg * 1.2, fract(hsh * 5.3));
    if (frame > 0.5) { col = col * 0.9 + 0.05; rough = 0.5; metal = 0.2; h = 1.0; }
    else {
      vec2 q = vec2(uv.x, uv.y - 1.3), hs = vec2(hu - 1.3, H2 - 2.6);
      col = vec3(0.3, 0.28, 0.25);
      pPane(q, hs, vec4(hs.x + 6.0, -9.0, hs.y + 8.0, ${glslFloat(pattern.room.depth)}), hsh, lit, shop ? 2.0 : 0.0, dmg, n, col, rough, metal, emit);
      float mull = shop ? 1.0 - step(0.6, abs(fract(uv.x / 18.0 + 0.5) - 0.5) * 18.0)
                        : max((1.0 - step(0.5, abs(uv.x))) * step(4.5, hu), 1.0 - step(0.45, abs(uv.y - H2 * 0.6)));
      if (mull > 0.5) { col = vec3(0.6, 0.58, 0.54) * 0.5; rough = 0.5; metal = 0.2; emit *= 0.0; h = 1.0; }
    }
  } else if (pat == ${PAT.billboard}) {
    pNMask = 0.0;
    float style = floor(prm / ${BOARD_SPAN}.0), H2 = max(prm - style * ${BOARD_SPAN}.0, 1.0);
    vec2 q = vec2(uv.x / max(hu, 1.0), uv.y / H2);
    vec3 g;
    if (style < 0.5) {
      g = mix(vec3(0.9, 0.35, 0.12), vec3(0.95, 0.75, 0.2), q.y);
      g = mix(g, vec3(0.08, 0.1, 0.2), step(0.55, q.x) * step(q.y, 0.85) * step(0.15, q.y));
      g = mix(g, vec3(0.98, 0.95, 0.9), (1.0 - step(0.32, length((q - vec2(-0.45, 0.5)) * vec2(1.0, H2 / max(hu, 1.0))))) );
      g = mix(g, vec3(0.97), step(0.62, q.x) * step(abs(fract(q.y * 6.0) - 0.5), 0.12) * step(q.x, 0.92) * step(0.25, q.y) * step(q.y, 0.75));
    } else if (style < 1.5) {
      float s = step(0.5, fract((uv.x + uv.y) / 9.0));
      float border = 1.0 - step(0.12, min(1.0 - abs(q.x), min(q.y, 1.0 - q.y)) * 2.0);
      g = mix(vec3(0.05), mix(vec3(0.02), vec3(0.95, 0.7, 0.05), s), border);
      vec2 c = vec2(q.x * max(hu, 1.0) / H2, q.y - 0.42);
      float tri = step(abs(c.x) * 1.7 + c.y * 1.0, 0.36) * step(-0.28, c.y);
      g = mix(g, vec3(0.95, 0.2, 0.08), tri);
      g = mix(g, vec3(0.02), tri * step(abs(c.x), 0.035) * step(-0.18, c.y) * step(c.y, 0.12));
    } else {
      g = mix(vec3(0.02, 0.06, 0.16), vec3(0.04, 0.14, 0.3), q.y);
      float r = length(vec2(q.x * max(hu, 1.0) / H2 + 0.55, q.y - 0.5));
      g = mix(g, vec3(0.3, 0.9, 1.0), step(abs(r - 0.28), 0.045) + step(r, 0.08));
      g = mix(g, vec3(0.75, 0.9, 1.0), step(-0.05, q.x) * step(q.x, 0.85) * step(abs(fract(q.y * 4.0) - 0.5), 0.1) * step(0.2, q.y) * step(q.y, 0.8));
    }
    float grime = pFbm(wp * 0.12);
    col = g * (0.75 + 0.25 * grime);
    emit += col * 0.7 * (1.0 - step(0.7, dmg) * step(0.5, pN3(vec3(uPTime * 13.0, seed * 33.0, 0.0))));
    rough = 0.55;
  } else if (pat == ${PAT.stripes}) {
    col = mix(vec3(0.02), col, step(0.5, fract((uv.x + uv.y) / 10.0)));
  } else if (pat == ${PAT.canvas}) {
    if (!replaced) { h = 0.5 + 0.5 * sin(uv.x * 0.35 + sin(uv.y * 0.2 + seed * 6.0) * 2.0); col *= 0.8 + 0.25 * h; }
  } else if (pat == ${PAT.sandbag}) {
    float row = floor(uv.y / 6.5);
    float uu = uv.x / 16.0 + 0.5 * mod(row, 2.0);
    float b = sin(fract(uv.y / 6.5) * 3.14159) * sin(fract(uu) * 3.14159);
    h = b;
    col *= (0.55 + 0.5 * b) * (0.85 + 0.25 * pH3(vec3(floor(uu), row, seed)));
  } else if (pat == ${PAT.rock}) {
    float n1 = pFbm(wp * 0.035);
    if (!replaced) col *= 0.72 + 0.5 * n1;
    col *= 0.9 + 0.1 * sin(wp.y * 0.22 + pN3(wp * 0.015) * 5.0);
    float lich = smoothstep(0.5, 0.72, pN3(wp * 0.23 + 13.0)) * smoothstep(0.45, 0.75, pFbm(wp * 0.04 + 4.0))
      * smoothstep(-0.2, 0.7, n.y) * step(0.3, rough);
    col = mix(col, col * vec3(1.12, 1.22, 0.78) + vec3(0.012, 0.014, 0.0), lich * (0.35 + uPMoss));
    h = replaced ? 0.0 : pFbm(wp * 0.14);
  } else if (pat == ${PAT.bark}) {
    if (!replaced) { h = pN3(vec3(uv.x * 0.8, uv.y * 0.05, seed * 3.0)); col *= 0.6 + 0.55 * h; }
    col = mix(col, vec3(0.2, 0.24, 0.13), smoothstep(0.62, 0.8, pN3(wp * 0.12)) * uPMoss * smoothstep(40.0, 0.0, hb));
  } else if (pat == ${PAT.birch}) {
    float mk = step(0.72, pN3(vec3(uv.x * 0.45, uv.y * 0.4, seed * 3.0)));
    col = mix(col * (0.9 + 0.1 * pN3(wp * 0.3)), vec3(0.03), mk);
    h = 1.0 - mk;
  } else if (pat == ${PAT.leaf} || pat == ${PAT.needle}) {
    bool needle = pat == ${PAT.needle};
#ifdef P_CUTOUT
    if (pLeafMask(uv, seed, needle, layer) < 0.5) discard;
#endif
#ifdef P_TEX
    if (layer > 0.5 && !needle) {
      vec3 la = texture(uPTexA, vec3(uv * ${glslFloat(TX.leafRepeat)}, layer - 1.0)).rgb, lm = textureLod(uPTexA, vec3(0.5, 0.5, layer - 1.0), 14.0).rgb;
      col *= mix(vec3(1.0), clamp(la / max(lm, vec3(0.03)), 0.0, 2.5), 0.7);
    }
#endif
    col *= 0.7 + 0.5 * pN3(vec3(uv * 6.0, seed * 13.0));
    col *= 0.75 + 0.35 * smoothstep(-0.6, 0.8, n.y);
    vec3 V = cameraPosition - wp;
    V *= inversesqrt(max(dot(V, V), 1e-6));
    emit += col * uPKeyCol * 0.35 * pow(max(dot(-V, uPKey), 0.0), 3.0);
    emit += col * 0.03;
    pNMask = 0.0;
  } else if (pat == ${PAT.foliage} || pat == ${PAT.crop}) {
    float nz = pFbm(wp * (pat == ${PAT.crop} ? 0.18 : 0.085));
    col *= 0.62 + 0.62 * nz;
    if (pat == ${PAT.crop}) col *= 0.8 + 0.35 * smoothstep(0.0, 26.0, hb);
    emit += col * 0.04;
    h = nz;
  } else if (pat == ${PAT.hay}) {
    h = pN3(vec3(uv.x * 1.3, uv.y * 0.25, wp.y * 0.4));
    col *= 0.7 + 0.4 * h;
  } else if (pat == ${PAT.chainlink}) {
    vec2 g = vec2(uv.x + uv.y, uv.x - uv.y) / 4.0;
    float w = max(0.09, fwidth(g.x) * 0.7);
    vec2 q = abs(fract(g) - 0.5);
    float wire = step(0.5 - w, max(q.x, q.y));
    #ifdef P_CUTOUT
    if (wire < 0.5) discard;
    #endif
  }
  // weathering on walls and solid props: ground dirt, height AO, streaks from the top, eave shade, worn edges, moss
  bool glazing = pat >= ${PAT.litwin} && pat <= ${PAT.billboard};
  if (side && pat < ${PAT.rock} && !glazing) {
    float top = max(prm, 1.0), tall = smoothstep(15.0, 40.0, top);
    float streaks = smoothstep(0.55, 0.9, pN3(vec3(uv.x * 0.35, uv.y * 0.006, seed * 11.0)));
#ifdef P_LOW
    col *= mix(0.68, 1.0, smoothstep(0.0, min(${glslFloat(WX.dirt[0])}, max(4.0, top * 0.6)), hb));
    col *= 1.0 - ${glslFloat(WX.streaks)} * tall * streaks;
#else
    float dh = min(${glslFloat(WX.dirt[0])}, max(4.0, top * 0.6)) * (0.5 + 0.9 * pN3(vec3(uv.x * 0.06, seed * 5.0, 2.0)));
    float dirt = (1.0 - smoothstep(0.0, dh, hb)) * ${glslFloat(WX.dirt[1])};
    col = mix(col, col * 0.5 + ${v3(THREE, WX.dirtColor)} * 0.18 + uPCover.rgb * 0.08, dirt);
    col *= mix(${glslFloat(WX.ao[1])}, 1.0, smoothstep(0.0, min(${glslFloat(WX.ao[0])}, max(12.0, top * 2.0)), hb));
    float fromTop = clamp(1.0 - (top - uv.y) / 90.0, 0.0, 1.0);
    col *= 1.0 - ${glslFloat(WX.streaks)} * tall * streaks * (0.5 + 0.5 * fromTop);
    col *= mix(${glslFloat(WX.eave[1])}, 1.0, 1.0 - tall * (1.0 - smoothstep(0.0, min(${glslFloat(WX.eave[0])}, top * 0.12), top - uv.y)));
    float edge = hu - abs(uv.x);
    if (hu > 0.5) col = mix(col, col * 1.18 + 0.02, ${glslFloat(WX.edgeWear)} * (1.0 - smoothstep(0.2, 1.8, edge)) * step(0.45, pN3(vec3(uv * 0.7, seed))));
    if (pat == ${PAT.brick} || pat == ${PAT.stone} || pat == ${PAT.winBrick} || pat == ${PAT.winStone} || pat == ${PAT.plank})
      col = mix(col, vec3(0.13, 0.16, 0.08), uPMoss * 0.6 * smoothstep(0.55, 0.8, pFbm(wp * 0.06)) * (1.0 - smoothstep(0.0, 45.0, hb)));
#endif
  } else if (!side && pat < ${PAT.rock} && pat != ${PAT.plain}) {
    float g = pN3(wp * 0.05 + 3.0);
    col *= 0.82 + 0.22 * g;
    if (pat == ${PAT.shingle} || pat == ${PAT.tile}) col = mix(col, vec3(0.16, 0.18, 0.09), uPMoss * 0.55 * smoothstep(0.55, 0.8, g));
  }
  return h;
}
`;
}

const COOK = PROPS.collapse.cook;

/** Cover, wet, damage and heat after the pattern (albedo/roughness/emission); `flash` is the light of a hit `since` seconds ago; grown: see overgrowth. */
export const finish = (flash: string, grown: Grown | null = null) => /* glsl */`
{
  vec3 pn = vPN * inversesqrt(max(dot(vPN, vPN), 1e-8));
  int pat = int(vPMat.x + 0.5);
  if (pat < ${GLOW_FIRST}) {
    float hb = vPW.y - vPS.z;
    float up = smoothstep(0.45, 0.85, pn.y);
    float cn = pFbm(vPW * 0.06);
    float cover = clamp(up * uPCover.a * (0.6 + 0.8 * cn) + (1.0 - up) * uPCover.a * 0.55 * (1.0 - smoothstep(0.0, 9.0, hb)) * cn, 0.0, 1.0);
    if (uPAsh > 0.0) { // ash that has settled: thick, so it hangs over edges, lies up against the foot of walls and ends in a torn rim; nothing of the tiles or boards under it stands out
      up = smoothstep(${glslFloat(PROPS.settled.slope[0])}, ${glslFloat(PROPS.settled.slope[1])}, pn.y);
      float foot = (1.0 - up) * smoothstep(0.0, 0.25, 1.0 - hb / ${glslFloat(PROPS.settled.foot)} - (1.0 - cn) * 0.9);
      float down = vPMat.z - vPUv.y, hang = min(${glslFloat(PROPS.settled.lip)}, vPMat.z * 0.45) * (0.25 + 1.3 * pN3(vec3(vPUv.x * 0.11, vPS.w, vPMat.w * 9.0)));
      float lip = abs(pn.y) < 0.6 && vPMat.y > 0.5 && vPMat.z > 1.5 && vPMat.z < ${glslFloat(PROPS.settled.below)} && pat < ${PAT.rock} ? 1.0 - smoothstep(hang * 0.8, hang + 0.4, down) : 0.0;
      cover = clamp(max(smoothstep(0.3, 0.55, up * (uPAsh * 1.05 + (cn - 0.5) * 0.9)), max(foot, lip) * min(1.0, uPAsh * 1.5)), 0.0, 1.0);
      pHgt = pHgt * (1.0 - cover) + cover * ${glslFloat(PROPS.settled.relief)};
      pNMask *= 1.0 - 0.9 * cover;
    }
    if (pat == ${PAT.grate}) cover *= ${glslFloat(PROPS.pattern.grateCover)}; // snow falls through
    diffuseColor.rgb = mix(diffuseColor.rgb, uPCover.rgb, cover);
    pRough = mix(pRough, 0.92, cover);
    pMetal *= 1.0 - cover;
    float wet = uPWet * (0.6 + 0.4 * up) * (pat >= ${PAT.bark} ? 0.3 : 1.0);
    diffuseColor.rgb *= 1.0 - 0.28 * wet;
    pRough = mix(pRough, pRough * 0.4, wet);
    float dmg = vPS.x;
    if (dmg > 0.01) {
      float n = pFbm(vPW * 0.045);
      float charK = smoothstep(0.2, 0.65, dmg * 1.1 + (n - 0.5) * 0.9 - smoothstep(0.0, 300.0, hb) * 0.25);
      diffuseColor.rgb *= mix(1.0, 0.08, charK);
      pRough = mix(pRough, 0.97, charK);
      pMetal *= 1.0 - charK;
      float cr = pN3(vPW * 0.12) * 0.7 + pN3(vPW * 0.41) * 0.3;
      float mask = smoothstep(0.74 - dmg * 0.16, 0.84 - dmg * 0.16, pN3(vPW * 0.025 + 5.0));
      float crack = (1.0 - smoothstep(0.0, 0.028, abs(cr - 0.5))) * mask * smoothstep(0.2, 0.5, dmg);
      diffuseColor.rgb *= 1.0 - crack * 0.85;
      pHgt -= crack * 0.8;
      if (dmg > 0.6) pEmit += vec3(1.0, 0.3, 0.05) * crack * smoothstep(0.6, 1.0, dmg) * 1.0 * exp(-max(vPS.y, 0.0) / 12.0) * (0.5 + 0.5 * pN3(vec3(uPTime * 6.0, vPW.x * 0.05, vPW.z * 0.05)));
    }
  }
${grown ? overgrowth(grown) : ''}
  if (vPHeat.x > 0.0 && vPRM.y > 0.05 && pat < ${GLOW_FIRST}) { // steel about to go off
    float hot = pow(vPHeat.x, ${glslFloat(COOK.ease)}) * mix(${glslFloat(COOK.far)}, 1.0, vPHeat.y * vPHeat.y) * exp(-abs(vPHeat.z - ${glslFloat(COOK.at)}) * ${glslFloat(COOK.fall)})
      * (1.0 - ${glslFloat(COOK.blotch)} * pN3(vPW * 0.09));
    diffuseColor.rgb *= 1.0 - ${glslFloat(COOK.scorch)} * smoothstep(0.0, 0.5, hot);
    pEmit += mix(vec3(${COOK.dull.map(glslFloat).join(', ')}), vec3(${COOK.hot.map(glslFloat).join(', ')}), hot) * smoothstep(0.0, 0.35, hot) * (0.35 + 0.65 * hot);
  }
  float since = vPS.y;
  if (since >= 0.0 && since < 0.5) pEmit += ${flash};
}
`;

/**
 * What the swarm grows over walls, rock and wrecks in a land it has taken (map.growth): strands that creep up from the ground, then a skin between them, the higher the farther
 * the land is gone. look: RENDER.places[place].overgrown.
 */
const overgrowth = ({ colors, strand, glow, gain, climb }: Grown) => /* glsl */`
  if (pat < ${GLOW_FIRST} && pat != ${PAT.leaf} && pat != ${PAT.needle} && pat != ${PAT.foliage} && pat != ${PAT.crop} && pat != ${PAT.chainlink} && pat != ${PAT.drift}) {
    float g = texture2D(uPGrowth, (vPW.xz - uPGrowAt.xy) * uPGrowAt.zw).r;
    if (g > 0.03) {
      float n1 = pFbm(vPW * 0.034 + 9.0), high = max(vPW.y - vPS.z, 0.0);
      float reach = 1.0 - smoothstep(0.3, 1.0, (high + (n1 - 0.5) * 50.0) / (mix(${glslFloat(climb[0])}, ${glslFloat(climb[1])}, g * g) * (0.45 + 1.1 * pN3(vec3(vPW.xz * 0.012, floor(vPS.w + 0.5))))));
      float cov = smoothstep(-0.05, 0.1, reach * (0.18 + 0.85 * g) - n1 * 0.72);
      float s = min(abs(pN3(vPW * vec3(0.036, 0.017, 0.036) + 3.0) - 0.5), abs(pN3(vPW * vec3(0.06, 0.03, 0.06) + 17.0) - 0.5) * 1.2);
      float rope = (1.0 - smoothstep(0.012, 0.05, s)) * smoothstep(0.0, 0.3, reach) * smoothstep(0.03, 0.22, g);
      vec3 flesh = mix(${lin(colors[0])}, ${lin(colors[1])}, clamp(n1 * 1.6 - 0.3, 0.0, 1.0));
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, flesh, cov * 0.92), ${lin(strand)}, rope * 0.85);
      pRough = mix(pRough, 0.5, max(cov, rope));
      pMetal *= 1.0 - max(cov, rope);
      pNMask *= 1.0 - 0.7 * cov;
      pHgt += rope * 1.6 + cov * n1 * 0.8;
      pEmit *= 1.0 - max(cov, rope);
      pEmit += ${lin(glow)} * ${glslFloat(gain)} * rope * rope * rope * cov * smoothstep(0.35, 0.9, g) * (0.6 + 0.4 * sin(uPTime * 0.9 + vPW.x * 0.021 + vPW.z * 0.017));
    }
  }`;
/** A sRGB hex colour as a linear GLSL literal. */
const lin = (hex: number) => `vec3(${[16, 8, 0].map((side) => glslFloat((((hex >> side) & 255) / 255) ** 2.2)).join(', ')})`;


/**
 * Normals: library normal map through a derivative tangent frame, fake rounded vertical / top edges on box faces, then the
 * pattern bump via screen derivatives (fades with distance). Every normalize is guarded.
 */
export const NORMALS = /* glsl */`
{
  int pat = int(vPMat.x + 0.5);
  if (pat == ${PAT.leaf} || pat == ${PAT.needle}) normal *= faceDirection; // card normals point out of the crown on both sides
#ifdef P_TEX
  if (pTNk > 0.0 && pNMask > 0.0) {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(pTUv), st1 = dFdy(pTUv);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B));
    float sc = det > 1e-24 ? faceDirection * inversesqrt(det) : 0.0;
    vec3 tn = mix(vec3(0.0, 0.0, 1.0), pTN, pTNk * pNMask);
    vec3 nn = T * (tn.x * sc) + B * (tn.y * sc) + normal * tn.z;
    float l2 = dot(nn, nn);
    if (l2 > 1e-12) normal = nn * inversesqrt(l2);
  }
#endif
#ifndef P_LOW
  vec3 wn = vPN * inversesqrt(max(dot(vPN, vPN), 1e-8));
  if (pNMask > 0.0 && abs(wn.y) < 0.6 && vPMat.y > 0.5 && pat < ${PAT.rock}) {
    float tl = wn.x * wn.x + wn.z * wn.z;
    vec3 T = vec3(wn.z, 0.0, -wn.x) * inversesqrt(max(tl, 1e-6));
    float bw = max(${glslFloat(PROPS.pattern.bevel)}, fwidth(vPUv.x) * 1.5);
    float kx = 1.0 - smoothstep(0.0, bw, vPMat.y - abs(vPUv.x));
    float ky = vPMat.z > 4.0 ? 1.0 - smoothstep(0.0, bw, vPMat.z - vPUv.y) : 0.0;
    vec3 bend = T * (vPUv.x >= 0.0 ? 1.0 : -1.0) * kx * 0.7 + vec3(0.0, 1.0, 0.0) * ky * 0.7;
    vec3 bn = normal + (viewMatrix * vec4(bend, 0.0)).xyz;
    float l2 = dot(bn, bn);
    if (l2 > 1e-12) normal = bn * inversesqrt(l2);
  }
  float pFade = 1.0 - smoothstep(300.0, 1400.0, length(vViewPosition));
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det2 = dot(sx, r1) * faceDirection;
  float k = ${glslFloat(PROPS.pattern.bump)} * pFade;
  vec3 grad = sign(det2) * (clamp(dFdx(pHgt), -0.3, 0.3) * k * r1 + clamp(dFdy(pHgt), -0.3, 0.3) * k * r2);
  vec3 bn2 = abs(det2) * normal - grad;
  float l3 = dot(bn2, bn2);
  if (l3 > 1e-12 && pFade > 0.0) normal = bn2 * inversesqrt(l3);
#endif
}
`;

/** Cutout shadow pass: discard where the leaf / fence mask is empty. */
export const DEPTH_CUT = /* glsl */`
{
  int pat = int(vPMat.x + 0.5);
  if (pat == ${PAT.leaf} || pat == ${PAT.needle}) { if (pLeafMask(vPUv, vPMat.w, pat == ${PAT.needle}, floor(vPRM.z + 0.5)) < 0.5) discard; }
  else if (pat == ${PAT.chainlink}) {
    vec2 g = vec2(vPUv.x + vPUv.y, vPUv.x - vPUv.y) / 4.0;
    vec2 q = abs(fract(g) - 0.5);
    if (max(q.x, q.y) < 0.4) discard;
  }
}
`;
