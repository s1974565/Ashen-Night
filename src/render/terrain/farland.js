// The land beyond the height grid, out to the horizon.
import { CAPITAL, RENDER, SURFACE_ID } from '../../config/index.js';
import { gapAt } from '../../core/capital.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm, ridged, valueNoise } from '../../core/noise.js';
import { plateauAt } from '../../core/plateau.js';
import { gridBounds, valleyCutter } from '../../core/valley.js';
import { finishGeometry } from '../geometry.js';
import { armLayers } from '../groundglsl.js';
import { GIVES_WAY, givingWay } from './aloft.js';
import { downriverHeightFn, downriverRings } from './downriver.js';
import { FAR_ROADS, FAR_ROADS_NOW, armFarRoads } from './farroads.js';
import { buildFarWoods } from './farwoods.js';
import { PLAIN_AIR, PLAIN_LAND, armPlain, hillsAt, plainMap, plainUniforms } from './plain.js';
import { snowlandMaterial } from './snowland.js';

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

/**
 * Height of the land at (x, y): the height grid inside it, and beyond it the grid's edge height rising into the biome's far
 * relief over F.edgeBlend, then climbing into a last ridge that meets the sky's mountain rings. passes: map.passes, open to the horizon; capital: map.capital,
 * toward which the land lies low; plateau: map.plateau, around which it is a plain as far as one can see (plain.js). Where a river runs out of the field it is downriver.js that says.
 */
export function farHeightFn(grid, hAt, look, map) {
  if (map.outflow) return downriverHeightFn(grid, hAt, map);
  const { passes = [], capital = null, plateau = null } = map;
  const { amp, style } = look.B.relief, bounds = gridBounds(grid), { x0, y0, x1, y1 } = bounds, cut = valleyCutter(passes, hAt, bounds);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  return (x, y) => {
    const bx = clamp(x, x0, x1), by = clamp(y, y0, y1), d = Math.hypot(x - bx, y - by), edge = hAt(bx, by);
    if (d <= 0) return edge;
    if (plateau) return lerp(edge, plateauAt(plateau, x, y) + amp * F.plain.relief * farProfile(style, x, y) + hillsAt(plateau, x, y, d), smoothstep(0, F.edgeBlend, d));
    const open = gapAt(capital, Math.atan2(y - my, x - mx), CAPITAL.gap.land);
    const relief = open * (amp * farProfile(style, x, y) * (1 + smoothstep(F.reach * 0.5, F.reach, d) * F.rise) + smoothstep(F.reach * 0.6, F.reach, d) * amp * 0.25);
    return cut(x, y, lerp(edge, Math.max(edge * 0.6, relief), smoothstep(0, F.edgeBlend, d)));
  };
}

/**
 * Height of the land beyond the grid as its rings of triangles (buildFarTerrain) show it, which are few and lie higher or lower in between than the land they follow: whoever stands out there is seen to stand on them.
 * pos: their corners, `seg` + 1 to a ring, over a grid around (cx, cy), half as wide and high as hw, hh. Nearer than the second ring it is that of the land itself.
 */
function onRings(pos, rings, seg, { cx, cy, hw, hh }, farH) {
  const last = rings.length - 1, high = (r, i) => pos[(r * (seg + 1) + i) * 3 + 1];
  return (x, y) => {
    const ex = x - cx, ey = y - cy, k = Math.min(hw / Math.abs(ex), hh / Math.abs(ey)), bx = ex * k, by = ey * k, d = Math.hypot(ex, ey) * (1 - k); // (bx, by): where the ray from the middle leaves the grid
    if (!(d > rings[1]) || d >= rings[last]) return farH(x, y);
    const on = Math.abs(by) >= hh - 1e-6 ? (by < 0 ? bx + hw : 2 * hw + 2 * hh + hw - bx) : bx > 0 ? 2 * hw + by + hh : 4 * hw + 2 * hh + hh - by;
    const t = (on / (4 * (hw + hh))) * seg, i = Math.min(seg - 1, Math.floor(t)), u = t - i;
    let r = 1;
    while (rings[r + 1] < d) r++;
    const v = (d - rings[r]) / (rings[r + 1] - rings[r]), a = high(r, i), b = high(r, i + 1), a2 = high(r + 1, i), b2 = high(r + 1, i + 1);
    return u + v < 1 ? a + (b - a) * u + (a2 - a) * v : b2 + (a2 - b2) * (1 - u) + (b - b2) * (1 - v);
  };
}

/**
 * Rings of land around the height grid: the first sits just inside the grid edge (under the ground skirts), the rest rise
 * from the edge height into the biome's far relief and settle toward the horizon. Vertex-coloured, fogged by the haze.
 * Yields every few vertices (each one samples fractal noise).
 */
export function* buildFarTerrain(ctx, map, hAt, farH, pal, look, set) {
  const { THREE, materials, quality: Q } = ctx, grid = map.height, river = !!map.outflow, plain = !river && !!map.plateau;
  const R = look.B.relief, { x0, y0, x1, y1 } = gridBounds(grid);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
  const count = Q.farRings || F.rings.length, some = plain ? F.plain.rings.filter((_, i, all) => Q.farRings > 5 || i % 2 === 0 || i === all.length - 1) : river ? downriverRings(count) : Array.from({ length: count }, (_, i) => F.rings[Math.round((i * (F.rings.length - 1)) / (count - 1))]);
  const rings = some.map((d, i) => (i === 0 ? -F.tuck.in : d));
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
      c.copy(edgeCol).lerp(rockCol, Math.max(plain ? 0 : t * 0.6, k)).lerp(peakCol, smoothstep(R.amp * 0.7, R.amp, z) * 0.4);
      const snow = river ? 0 : smoothstep(R.snowline, R.snowline + F.snowline.rise,
        z + (valueNoise(x * 0.003, y * 0.003, 9) - 0.5) * F.snowline.wobble) * F.snowline.amount;
      c.lerp(snowCol, snow);
      col.push(c.r, c.g, c.b);
      mix.push(river ? farH.wet(x, y) : Math.max(plain ? 0 : t * 0.6, k), snow, d);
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
  geo.setAttribute('fmix', new THREE.Float32BufferAttribute(mix, 3));
  geo.setIndex(index);
  yield;
  yield* finishGeometry(THREE, geo);
  const textured = set && (Q.groundTex || 1) > 1;
  const mat = materials.keep(`${river ? 'snowland' : plain ? 'far-plain' : 'far-terrain'}${textured ? '' : '-bare'}`, () => (river ? snowlandMaterial : farMaterial)(THREE, textured, plain));
  if (textured) {
    const u = mat.userData.uniforms;
    armLayers(set, [lowland, 'rock', 'snow'].map((n) => T.texture.layer[n]), 6,
      { map: u.gTexA, detail: u.gTexD, layer: u.fLayer, scale: u.fScale, mean: u.fMean }, F.texture.scale);
  }
  armFarRoads(map);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'far-terrain';
  mesh.userData.heightAt = onRings(pos, rings, seg, { cx, cy, hw, hh }, farH);
  mesh.receiveShadow = true;
  if (plain) {
    const picture = yield* plainMap(THREE, map.plateau, grid), woods = materials.keep('far-woods', () => farMaterial(THREE, false, true, true));
    for (const m of [mat, woods]) armPlain(m.userData.plain, map, picture);
    geo.addEventListener('dispose', () => picture.texture.dispose());
    mesh.add(buildFarWoods(ctx, map, farH, woods));
  }
  return mesh;
}

/** The light that lies under the lamps of a road, as the sky draws it too (linear). */
const lampLight = (THREE) => new THREE.Color(RENDER.sky.capital.warm).multiplyScalar(RENDER.sky.capital.land.lamps).toArray();

/**
 * Vertex-coloured material of the far land; `textured` adds library textures at a coarse scale (low ground, rock and snow
 * layers mixed by the vertex weights in `fmix`), so distant hills read as rock and turf. For eyes high above it its outer part gives way to the
 * land that the sky draws as far as the capital (sky/capital/material.js): hence the blending, though it is drawn among the opaque things.
 * plain: the land of plain.js, in its colours and its haze; standing: what stands on it, in the same haze.
 */
function farMaterial(THREE, textured, plain, standing = false) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, ...givingWay(THREE),
  });
  const own = plain ? (mat.userData.plain = plainUniforms(THREE)) : {}, key = `${plain ? (standing ? '-woods' : '-land') : ''}`;
  const f1 = (x) => x.toFixed(1), f4 = (x) => x.toFixed(4), givesWay = (sh) => {
    Object.assign(sh.uniforms, own, standing ? {} : FAR_ROADS_NOW);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fmix;\nvarying vec3 vFMix, vFAt;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvFMix = fmix;\nvFAt = (modelMatrix * ${standing ? 'instanceMatrix * ' : ''}vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFMix, vFAt;')
      .replace('void main() {', `${GIVES_WAY}\n${standing ? '' : FAR_ROADS}\n${plain ? PLAIN_AIR : ''}\n${plain && !standing ? PLAIN_LAND : ''}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>${plain && !standing ? '\ndiffuseColor.rgb = plainLand(diffuseColor.rgb, vFAt, vFMix.z);' : ''}${standing ? '' : `
        float roadShine;
        vec4 road = farRoads(vFAt.xz, roadShine);
        diffuseColor.rgb = mix(diffuseColor.rgb, road.rgb, road.a);`}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${standing ? '' : `\ntotalEmissiveRadiance += vec3(${lampLight(THREE).map(f4).join(', ')}) * roadShine;`}`)
      .replace('#include <fog_fragment>', `vec3 bare = gl_FragColor.rgb;\n#include <fog_fragment>${plain ? '\ngl_FragColor.rgb = mix(gl_FragColor.rgb, bare, clearAir(vFAt, vFMix.z));' : ''}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float low = 1.0 - smoothstep(${F.aloft.high.map(f1).join(', ')}, vFAt.y), gone = 1.0 - pow(1.0 - clamp(vFMix.z / ${f1(F.aloft.from)}, 0.0, 1.0), 4.0);
        gl_FragColor = vec4(gl_FragColor.rgb, 1.0) * (1.0 - max(hzH.w * max(gone * low, smoothstep(${F.aloft.end.map(f1).join(', ')}, vFMix.z)), givesWay(vFAt.xz, vFMix.z)));`);
  };
  if (!textured) {
    mat.onBeforeCompile = givesWay;
    mat.customProgramCacheKey = () => `ash-far-bare-v4${key}`;
    return mat;
  }
  const uniforms = (mat.userData.uniforms = {
    gTexA: { value: null }, gTexD: { value: null }, fLayer: { value: [0, 0, 0] }, fScale: { value: [1, 1, 1] }, fMean: { value: new Float32Array(9) },
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    givesWay(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace(GIVES_WAY, `${GIVES_WAY}
        uniform highp sampler2DArray gTexA, gTexD;
        uniform float fLayer[3], fScale[3];
        uniform vec3 fMean[3];
        vec3 farTex(float layer, float s, vec3 mean) { return min(texture(gTexA, vec3(vFAt.xz * s, layer)).rgb / mean, vec3(3.0)); }`)
      .replace('#include <map_fragment>', `
        vec3 fT = mix(farTex(fLayer[0], fScale[0], fMean[0]), farTex(fLayer[1], fScale[1], fMean[1]), vFMix.x);
        fT = mix(fT, farTex(fLayer[2], fScale[2], fMean[2]), vFMix.y);
        diffuseColor.rgb *= mix(vec3(1.0), fT, ${F.texture.amount.toFixed(2)});`);
  };
  mat.customProgramCacheKey = () => `ash-far-v10${key}`;
  return mat;
}
