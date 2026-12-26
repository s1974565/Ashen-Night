// The land beyond the height grid, out to the horizon.
import { RENDER, SURFACE_ID } from '../../config/index.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm, ridged, valueNoise } from '../../core/noise.js';
import { finishGeometry } from '../geometry.js';
import { armLayers } from '../groundglsl.js';
import { gridBounds } from './grid.js';

const T = RENDER.terrain, F = T.far;
const LOWLAND = { mesa: 'sand', peaks: 'rock' }; // surface of the low ground per relief style; the others are grass

/** Relief height (0..1) of the far land for a biome style at world (x, y). */
function farProfile(style, x, y) {
  const s = F.scale;
  if (style === 'mesa') {
    const n = fbm(x * s, y * s, 31, 3);
    const step = Math.round(n * 4) / 4;
    return lerp(n, step, 0.75) * 0.9 + fbm(x * s * 4, y * s * 4, 33, 2) * 0.08;
  }
  if (style === 'peaks') return Math.pow(ridged(x * s, y * s, 35, 4), 2) * 1.1;
  if (style === 'hills') return Math.pow(fbm(x * s * 0.8, y * s * 0.8, 37, 3), 1.4);
  return Math.pow(ridged(x * s * 0.8, y * s * 0.8, 39, 3), 1.6) * 0.6 + fbm(x * s, y * s, 41, 3) * 0.4;
}

/** The valleys beyond the map's passes, each with the height of its floor (that of the grid's edge where it leaves it): (x, y, height) -> the height with them cut in. */
function valleyCutter(passes, hAt, { x0, y0, x1, y1 }) {
  const V = F.valley, valleys = passes.map(({ x, y, dx, dy }) => {
    const out = Math.min(...[[x0, x1, x, dx], [y0, y1, y, dy]].map(([from, to, at, d]) => (d ? ((d > 0 ? to : from) - at) / d : Infinity)));
    return { x, y, dx, dy, floor: hAt(x + dx * out, y + dy * out) };
  });
  return (x, y, height) => {
    for (const v of valleys) {
      const ex = x - v.x, ey = y - v.y;
      if (ex * v.dx + ey * v.dy > 0) height = lerp(Math.min(v.floor, height), height, smoothstep(V.half, V.side, Math.abs(ex * v.dy - ey * v.dx)));
    }
    return height;
  };
}

/**
 * Height of the land at (x, y): the height grid inside it, and beyond it the grid's edge height rising into the biome's far
 * relief over F.edgeBlend, then climbing into a last ridge that meets the sky's mountain rings. passes: map.passes, open to the horizon.
 */
export function farHeightFn(grid, hAt, look, passes = []) {
  const { amp, style } = look.B.relief, bounds = gridBounds(grid), { x0, y0, x1, y1 } = bounds, cut = valleyCutter(passes, hAt, bounds);
  return (x, y) => {
    const bx = clamp(x, x0, x1), by = clamp(y, y0, y1), d = Math.hypot(x - bx, y - by), edge = hAt(bx, by);
    if (d <= 0) return edge;
    const relief = amp * farProfile(style, x, y) * (1 + smoothstep(F.reach * 0.5, F.reach, d) * F.rise) + smoothstep(F.reach * 0.6, F.reach, d) * amp * 0.25;
    return cut(x, y, lerp(edge, Math.max(edge * 0.6, relief), smoothstep(0, F.edgeBlend, d)));
  };
}

/**
 * Rings of land around the height grid: the first sits just inside the grid edge (under the ground skirts), the rest rise
 * from the edge height into the biome's far relief and settle toward the horizon. Vertex-coloured, fogged by the haze.
 * Yields every few vertices (each one samples fractal noise).
 */
export function* buildFarTerrain(ctx, grid, hAt, farH, pal, look, set) {
  const { THREE, materials, quality: Q } = ctx;
  const R = look.B.relief, { x0, y0, x1, y1 } = gridBounds(grid);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
  const rings = F.rings.slice(0, Math.max(3, Q.farRings || F.rings.length)).map((d, i) => (i === 0 ? -F.tuck.in : d));
  rings[rings.length - 1] = F.reach;
  const perim = 4 * (hw + hh);
  const seg = Math.max(F.segments, Math.ceil(perim / (Q.terrainCell * 2)));
  // border point and outward ray for perimeter parameter t in [0, 1)
  const border = (t) => {
    let s = t * perim;
    const sides = [[2 * hw, (u) => [x0 + u, y0]], [2 * hh, (u) => [x1, y0 + u]], [2 * hw, (u) => [x1 - u, y1]], [2 * hh, (u) => [x0, y1 - u]]];
    for (const [l, f] of sides) { if (s <= l) return f(s); s -= l; }
    return [x0, y0];
  };
  const lowland = LOWLAND[R.style] ?? 'grass';
  const edgeCol = new THREE.Color(pal[SURFACE_ID[lowland]].a), rockCol = new THREE.Color(pal[SURFACE_ID.rock].a);
  const peakCol = new THREE.Color(F.peak), snowCol = new THREE.Color(F.snow);
  const pos = [], col = [], mix = [], index = [], c = new THREE.Color();
  for (let r = 0; r < rings.length; r++) {
    const d = rings[r];
    for (let i = 0; i <= seg; i++) {
      const [bx, by] = border((i % seg) / seg);
      const dx = bx - cx, dy = by - cy, dl = Math.hypot(dx, dy) || 1;
      const x = bx + (dx / dl) * d, y = by + (dy / dl) * d;
      const t = smoothstep(0, F.edgeBlend, d);
      const z = d < 0 ? hAt(bx, by) - F.tuck.down : farH(x, y);
      pos.push(x, z, y);
      const k = smoothstep(R.amp * 0.25, R.amp * 0.75, z);
      c.copy(edgeCol).lerp(rockCol, Math.max(t * 0.6, k)).lerp(peakCol, smoothstep(R.amp * 0.7, R.amp, z) * 0.4);
      const snow = smoothstep(R.snowline, R.snowline + F.snowline.rise,
        z + (valueNoise(x * 0.003, y * 0.003, 9) - 0.5) * F.snowline.wobble) * F.snowline.amount;
      c.lerp(snowCol, snow);
      col.push(c.r, c.g, c.b);
      mix.push(Math.max(t * 0.6, k), snow);
      if (i % 64 === 0) yield (r + i / seg) / rings.length;
    }
  }
  const W = seg + 1;
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) {
    const a = r * W + i, b = a + 1, a2 = a + W, b2 = b + W;
    index.push(a, b, a2, b, b2, a2);
  }
  yield;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('fmix', new THREE.Float32BufferAttribute(mix, 2));
  geo.setIndex(index);
  yield;
  yield* finishGeometry(THREE, geo);
  const textured = set && (Q.groundTex || 1) > 1;
  const mat = materials.keep(textured ? 'far-terrain' : 'far-terrain-plain', () => farMaterial(THREE, textured));
  if (textured) {
    const u = mat.userData.uniforms;
    armLayers(set, [lowland, 'rock', 'snow'].map((n) => T.texture.layer[n]), 6,
      { map: u.gTexA, detail: u.gTexD, layer: u.fLayer, scale: u.fScale, mean: u.fMean }, F.texture.scale);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'far-terrain';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Vertex-coloured material of the far land; `textured` adds library textures at a coarse scale (low ground, rock and snow
 * layers mixed by the vertex weights in `fmix`), so distant hills read as rock and turf.
 */
function farMaterial(THREE, textured) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  if (!textured) return mat;
  const uniforms = (mat.userData.uniforms = {
    gTexA: { value: null }, gTexD: { value: null }, fLayer: { value: [0, 0, 0] }, fScale: { value: [1, 1, 1] }, fMean: { value: new Float32Array(9) },
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fmix;\nvarying vec2 vFMix;\nvarying vec3 vFPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFMix = fmix;\nvFPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray gTexA, gTexD;
        uniform float fLayer[3], fScale[3];
        uniform vec3 fMean[3];
        varying vec2 vFMix;
        varying vec3 vFPos;
        vec3 farTex(float layer, float s, vec3 mean) { return min(texture(gTexA, vec3(vFPos.xz * s, layer)).rgb / mean, vec3(3.0)); }`)
      .replace('#include <map_fragment>', `
        vec3 fT = mix(farTex(fLayer[0], fScale[0], fMean[0]), farTex(fLayer[1], fScale[1], fMean[1]), vFMix.x);
        fT = mix(fT, farTex(fLayer[2], fScale[2], fMean[2]), vFMix.y);
        diffuseColor.rgb *= mix(vec3(1.0), fT, ${F.texture.amount.toFixed(2)});`);
  };
  mat.customProgramCacheKey = () => 'ash-far-v6';
  return mat;
}
