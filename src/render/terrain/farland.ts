import type * as Three from 'three';
import type { RenderContext, ResolvedLook, HeightAt } from '../types.ts';
import type { GameMap, Grid } from '../../sim/terrain.ts';
import type { SurfacePalette, GroundLayers } from './splat.ts';
// The land beyond the height grid, out to the horizon.
import { CAPITAL, RENDER, SURFACE_ID } from '../../config/index.ts';
import { gapAt } from '../../core/world/capital.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm, ridged, valueNoise } from '../../core/noise.ts';
import { plateauAt } from '../../core/world/plateau.ts';
import { gridBounds, valleyCutter } from '../../core/world/valley.ts';
import { finishGeometry } from '../geometry.ts';
import { armLayers } from '../groundglsl.ts';
import { GIVES_WAY, givingWay } from './aloft.ts';
import { downriverHeightFn, downriverRings } from './downriver.ts';
import { FAR_ROADS, FAR_ROADS_NOW, armFarRoads } from './farroads.ts';
import { buildFarWoods } from './farwoods.ts';
import { PLAIN_AIR, PLAIN_LAND, armPlain, hillsAt, plainMap, plainUniforms } from './plain.ts';
import { snowlandMaterial } from './snowland.ts';

const terrain = RENDER.terrain, far = terrain.far;
const LOWLAND = { mesa: 'sand', peaks: 'rock' }; // surface of the low ground per relief style; the others are grass

/** Relief height (0..1) of the far land for a biome style at world (x, y). */
function farProfile(style: string, posX: number, posY: number) {
  const scale = far.scale;
  if (style === 'mesa') {
    const count = fbm(posX * scale, posY * scale, 31, 3);
    const step = Math.round(count * 4) / 4;
    return lerp(count, step, 0.75) * 0.9 + fbm(posX * scale * 4, posY * scale * 4, 33, 2) * 0.08;
  }
  if (style === 'peaks') return Math.pow(ridged(posX * scale, posY * scale, 35, 4), 2) * 1.1;
  if (style === 'hills') return Math.pow(fbm(posX * scale * 0.8, posY * scale * 0.8, 37, 3), 1.4);
  return Math.pow(ridged(posX * scale * 0.8, posY * scale * 0.8, 39, 3), 1.6) * 0.6 + fbm(posX * scale, posY * scale, 41, 3) * 0.4;
}

/**
 * Height of the land at (x, y): the height grid inside it, and beyond it the grid's edge height rising into the biome's far
 * relief over F.edgeBlend, then climbing into a last ridge that meets the sky's mountain rings. passes: map.passes, open to the horizon; capital: map.capital,
 * toward which the land lies low; plateau: map.plateau, around which it is a plain as far as one can see (plain.ts). Where a river runs out of the field it is downriver.ts that says.
 */
export function farHeightFn(grid: Grid, hAt: HeightAt, look: ResolvedLook, map: GameMap) {
  if (map.outflow) return downriverHeightFn(grid, hAt, map);
  const { passes = [], capital = null, plateau = null } = map;
  const { amp, style } = look.B.relief, bounds = gridBounds(grid), { x0, y0, x1, y1 } = bounds, cut = valleyCutter(passes, hAt, bounds);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  return (posX: number, posY: number) => {
    const bx = clamp(posX, x0, x1), by = clamp(posY, y0, y1), distance = Math.hypot(posX - bx, posY - by), edge = hAt(bx, by);
    if (distance <= 0) return edge;
    if (plateau) return lerp(
      edge,
      plateauAt(plateau, posX, posY) + amp * far.plain.relief * farProfile(style, posX, posY) + hillsAt(plateau, posX, posY, distance),
      smoothstep(0, far.edgeBlend, distance)
    );
    const open = gapAt(capital, Math.atan2(posY - my, posX - mx), CAPITAL.gap.land);
    const relief = open * (amp * farProfile(style, posX, posY) * (1 + smoothstep(far.reach * 0.5, far.reach, distance) * far.rise) + smoothstep(far.reach * 0.6, far.reach, distance) * amp * 0.25);
    return cut(posX, posY, lerp(edge, Math.max(edge * 0.6, relief), smoothstep(0, far.edgeBlend, distance)));
  };
}

/**
 * Height of the land beyond the grid as its rings of triangles (buildFarTerrain) show it, which are few and lie higher or lower in between than the land they follow: whoever stands out there is seen to stand on them.
 * pos: their corners, `seg` + 1 to a ring, over a grid around (cx, cy), half as wide and high as hw, hh. Nearer than the second ring it is that of the land itself.
 */
function onRings(pos: number[], rings: readonly number[], seg: number, { cx, cy, hw, hh }: { cx: number; cy: number; hw: number; hh: number }, farH: HeightAt) {
  const last = rings.length - 1, high = (ringIndex: number, index: number) => pos[(ringIndex * (seg + 1) + index) * 3 + 1];
  return (posX: number, posY: number) => {
    const ex = posX - cx, ey = posY - cy, offset = Math.min(hw / Math.abs(ex), hh / Math.abs(ey)), bx = ex * offset, by = ey * offset, distance = Math.hypot(ex, ey) * (1 - offset); // (bx, by): where the ray from the middle leaves the grid
    if (!(distance > rings[1]) || distance >= rings[last]) return farH(posX, posY);
    const on = Math.abs(by) >= hh - 1e-6 ? (by < 0 ? bx + hw : 2 * hw + 2 * hh + hw - bx) : bx > 0 ? 2 * hw + by + hh : 4 * hw + 2 * hh + hh - by;
    const progress = (on / (4 * (hw + hh))) * seg, index = Math.min(seg - 1, Math.floor(progress)), along = progress - index;
    let ringIndex = 1;
    while (rings[ringIndex + 1] < distance) ringIndex++;
    const across = (distance - rings[ringIndex]) / (rings[ringIndex + 1] - rings[ringIndex]), firstHeight = high(ringIndex, index), secondHeight = high(ringIndex, index + 1), a2 = high(ringIndex + 1, index), b2 = high(ringIndex + 1, index + 1);
    return along + across < 1 ? firstHeight + (secondHeight - firstHeight) * along + (a2 - firstHeight) * across : b2 + (a2 - b2) * (1 - along) + (secondHeight - b2) * (1 - across);
  };
}

/**
 * Rings of land around the height grid: the first sits just inside the grid edge (under the ground skirts), the rest rise
 * from the edge height into the biome's far relief and settle toward the horizon. Vertex-coloured, fogged by the haze.
 * Yields every few vertices (each one samples fractal noise).
 */
export function* buildFarTerrain(ctx: RenderContext, map: GameMap, hAt: HeightAt, farH: HeightAt & { wet?: HeightAt }, pal: SurfacePalette, look: ResolvedLook, set: GroundLayers) {
  const { THREE, materials, quality } = ctx, grid = map.height, river = !!map.outflow, plain = !river && !!map.plateau;
  const relief = look.B.relief, { x0, y0, x1, y1 } = gridBounds(grid);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
  const count = quality.farRings || far.rings.length, some = plain ? far.plain.rings.filter((_, inputIndex, all) => quality.farRings > 5 || inputIndex % 2 === 0 || inputIndex === all.length - 1) : river ? downriverRings(count) : Array.from({ length: count }, (_, inputIndex) => far.rings[Math.round((inputIndex * (far.rings.length - 1)) / (count - 1))]);
  const rings = some.map((depth, index) => {
    if (!index) return -far.tuck.in;
    const distance = index === some.length - 1 ? far.reach : depth;
    if (!map.reservoir) return distance;
    const { stretchFrom, reach } = far.highland;
    const t = Math.max(0, (distance - stretchFrom) / (far.reach - stretchFrom));
    return distance + t * t * (reach - far.reach);
  });
  const perim = 4 * (hw + hh);
  const seg = Math.max(far.segments, Math.ceil(perim / (quality.terrainCell * 2)));
  // border point and outward ray for perimeter parameter t in [0, 1)
  const border = (progress: number) => {
    let along = progress * perim;
    const sides: [number, (distance: number) => number[]][] = [
      [2 * hw, (inputAlong: number) => [x0 + inputAlong, y0]],
      [2 * hh, (inputAlong: number) => [x1, y0 + inputAlong]],
      [2 * hw, (inputAlong: number) => [x1 - inputAlong, y1]],
      [2 * hh, (inputAlong: number) => [x0, y1 - inputAlong]]
    ];
    for (const [length, factor] of sides) { if (along <= length) return factor(along); along -= length; }
    return [x0, y0];
  };
  const lowland = LOWLAND[relief.style as keyof typeof LOWLAND] ?? 'grass';
  const edgeCol = new THREE.Color(pal[SURFACE_ID[lowland]].a), rockCol = new THREE.Color(pal[SURFACE_ID.rock].a);
  const peakCol = new THREE.Color(far.peak), snowCol = new THREE.Color(far.snow);
  const pos = [], col = [], mix = [], index = [], color = new THREE.Color();
  for (let ringIndex = 0; ringIndex < rings.length; ringIndex++) {
    const distance = rings[ringIndex];
    for (let localIndex = 0; localIndex <= seg; localIndex++) {
      const [bx, by] = border((localIndex % seg) / seg);
      const dx = bx - cx, dy = by - cy, dl = Math.hypot(dx, dy) || 1;
      const posX = bx + (dx / dl) * distance, posY = by + (dy / dl) * distance;
      const progress = smoothstep(0, far.edgeBlend, distance);
      const posZ = distance < 0 ? hAt(bx, by) - far.tuck.down : farH(posX, posY);
      pos.push(posX, posZ, posY);
      const offset = smoothstep(relief.amp * 0.25, relief.amp * 0.75, posZ);
      color.copy(edgeCol).lerp(rockCol, Math.max(plain ? 0 : progress * 0.6, offset)).lerp(peakCol, smoothstep(relief.amp * 0.7, relief.amp, posZ) * 0.4);
      const snow = river ? 0 : smoothstep(relief.snowline, relief.snowline + far.snowline.rise,
        posZ + (valueNoise(posX * 0.003, posY * 0.003, 9) - 0.5) * far.snowline.wobble) * far.snowline.amount;
      color.lerp(snowCol, snow);
      col.push(color.r, color.g, color.b);
      mix.push(river ? farH.wet!(posX, posY) : Math.max(plain ? 0 : progress * 0.6, offset), snow, distance);
      if (localIndex % 64 === 0) yield (ringIndex + localIndex / seg) / rings.length;
    }
  }
  const stride = seg + 1;
  for (let ringIndex = 0; ringIndex < rings.length - 1; ringIndex++) for (let localIndex = 0; localIndex < seg; localIndex++) {
    const left = ringIndex * stride + localIndex, right = left + 1, a2 = left + stride, b2 = right + stride;
    index.push(left, right, a2, right, b2, a2);
  }
  yield;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('fmix', new THREE.Float32BufferAttribute(mix, 3));
  geo.setIndex(index);
  yield;
  yield* finishGeometry(THREE, geo);
  const textured = set && (quality.groundTex || 1) > 1;
  const mat = materials.keep(`${river ? 'snowland' : plain ? 'far-plain' : 'far-terrain'}${textured ? '' : '-bare'}`, () => (river ? snowlandMaterial : farMaterial)(THREE, textured, plain));
  if (textured) {
    const uniforms = mat.userData.uniforms;
    armLayers(set, [lowland, 'rock', 'snow'].map((inputCount) => terrain.texture.layer[inputCount as keyof typeof terrain.texture.layer]), 6,
      { map: uniforms.gTexA, detail: uniforms.gTexD, layer: uniforms.fLayer, scale: uniforms.fScale, mean: uniforms.fMean }, far.texture.scale);
  }
  armFarRoads(map);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'far-terrain';
  mesh.userData.heightAt = onRings(pos, rings, seg, { cx, cy, hw, hh }, farH);
  mesh.receiveShadow = true;
  if (plain) {
    const picture = yield* plainMap(THREE, map.plateau!, grid), woods = materials.keep('far-woods', () => farMaterial(THREE, false, true, true));
    for (const material of [mat, woods]) armPlain(material.userData.plain, map, picture);
    geo.addEventListener('dispose', () => picture.texture.dispose());
    mesh.add(buildFarWoods(ctx, map, farH, woods));
  }
  return mesh;
}

/** The light that lies under the lamps of a road, as the sky draws it too (linear). */
const lampLight = (THREE: typeof Three) => new THREE.Color(RENDER.sky.capital.warm).multiplyScalar(RENDER.sky.capital.land.lamps).toArray();

/**
 * Vertex-coloured material of the far land; `textured` adds library textures at a coarse scale (low ground, rock and snow
 * layers mixed by the vertex weights in `fmix`), so distant hills read as rock and turf. For eyes high above it its outer part gives way to the
 * land that the sky draws as far as the capital (sky/capital/material.ts): hence the blending, though it is drawn among the opaque things.
 * plain: the land of plain.ts, in its colours and its haze; standing: what stands on it, in the same haze.
 */
function farMaterial(THREE: typeof Three, textured: boolean | null, plain: boolean, standing = false) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, ...givingWay(THREE),
  });
  const own = plain ? (mat.userData.plain = plainUniforms(THREE)) : {}, key = `${plain ? (standing ? '-woods' : '-land') : ''}`;
  const f1 = (posX: number) => posX.toFixed(1), f4 = (posX: number) => posX.toFixed(4), givesWay = (sh: Three.WebGLProgramParametersWithUniforms) => {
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
      .replace(
        '#include <fog_fragment>',
        `vec3 bare = gl_FragColor.rgb;\n#include <fog_fragment>${plain ? '\ngl_FragColor.rgb = mix(gl_FragColor.rgb, bare, clearAir(vFAt, vFMix.z));' : ''}`
      )
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float low = 1.0 - smoothstep(${far.aloft.high.map(f1).join(', ')}, vFAt.y), gone = 1.0 - pow(1.0 - clamp(vFMix.z / ${f1(far.aloft.from)}, 0.0, 1.0), 4.0);
        gl_FragColor = vec4(gl_FragColor.rgb, 1.0) * (1.0 - max(hzH.w * max(gone * low, smoothstep(${far.aloft.end.map(f1).join(', ')}, vFMix.z)), givesWay(vFAt.xz, vFMix.z)));`);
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
        diffuseColor.rgb *= mix(vec3(1.0), fT, ${far.texture.amount.toFixed(2)});`);
  };
  mat.customProgramCacheKey = () => `ash-far-v10${key}`;
  return mat;
}
