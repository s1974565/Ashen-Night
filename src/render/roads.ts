// Roads from map.roads: ribbons that follow the ground with per-kind paint in the shader (highway lanes and edge lines,
// street centre dashes and raised sidewalks behind a curb, dirt ruts with a grass median, rail ballast) plus rail sleepers and
// rails. Ribbons stop over water and over bridge decks, which are props.
import * as swatch from '../theme/materials.ts';
import type { GameMap, Box } from '../sim/terrain.ts';
import type { Point, Arena } from '../core/math.ts';
import type { RenderContext, HeightAt, GroundUniforms, GroundSet } from './types.ts';
import type * as Three from 'three';
import { RENDER, ROAD_KINDS, SURFACE_ID } from '../config/index.ts';
import { clamp, segDist } from '../core/math.ts';
import { Grow, finishGeometry, indexAttribute } from './geometry.ts';
import { GROUND_COMMON, armLayers } from './groundglsl.ts';
import { channels } from './look.ts';
import { ribbonLeft } from './terrain/farroads.ts';

type Road = GameMap['roads'][number];
type SurfaceAt = (posX: number, posY: number) => number;
type Broken = (posX: number, posY: number) => boolean;
interface RoadOptions {
  hAt: HeightAt; sAt: SurfaceAt; env: GroundUniforms; texSet: GroundSet;
  arena: Arena; broken: Broken;
}
type RoadLook = typeof roadsLook.kinds.rail & { curb: typeof roadsLook.kinds.street.curb };
type Section = Point & { v: number; seg: number; tx: number; ty: number; miter: number };
type SegmentGrid = Map<number, { ri: number; ax: number; ay: number; bx: number; by: number; reach: number }[]>;
interface Rails { pos: Grow<Float32Array>; index: Grow<Uint32Array>; uv?: Grow<Float32Array>; info?: Grow<Float32Array> }
type Ribbon = Required<Rails>;
type Sleepers = (Point & { z: number; a: number })[];

const roadsLook = RENDER.roads;
const LAYERS = ['asphalt', 'concreteFlat', 'dirt', 'gravel']; // library textures the road shader reads
const SKIP = new Set([SURFACE_ID.bridge, SURFACE_ID.water, SURFACE_ID.shallow]);
const hex3 = (hex: number) => `vec3(${channels(hex).map((channel) => ((channel / 255) ** 2.2).toFixed(4)).join(', ')})`;

/**
 * Step generator: the group of road meshes for one map. helpers: { hAt, sAt, env, texSet, arena, broken } (ground height, surface id, shared
 * ground uniforms, ground texture arrays or null, the battlefield { w, h }, is the paving at (x, y) gone).
 */
export function* buildRoads(ctx: RenderContext, roads: Road[], { hAt, sAt, env, texSet, arena, broken }: RoadOptions) {
  const { THREE, materials } = ctx;
  const group = new THREE.Group() as Three.Group & { regrade(box: Box): void };
  group.name = 'roads';
  const ribbon = { pos: new Grow(Float32Array), uv: new Grow(Float32Array), info: new Grow(Float32Array), index: new Grow(Uint32Array) };
  const rails = { pos: new Grow(Float32Array), index: new Grow(Uint32Array) };
  const sleepers: Sleepers = [];
  const segs = yield* segmentGrid(roads);
  for (const [ri, road] of roads.entries()) {
    const style = (roadsLook.kinds[road.kind as keyof typeof roadsLook.kinds] || roadsLook.kinds.dirt) as RoadLook;
    yield (ri / roads.length) * 0.6;
    for (const strip of samplePath(road, sAt, Math.max(roadsLook.step, ctx.quality.terrainCell / 2))) {
      yield* addRibbon(ribbon, strip, road, style, (point) => junctionFactor(segs, ri, point, road.half), hAt, (point) => ribbonLeft(road, arena, point.x, point.y), broken);
      if (road.kind === 'rail') { yield* addRails(rails, strip, style, hAt); addSleepers(sleepers, strip, style, hAt); }
    }
  }
  yield 0.6;
  let paving: Three.BufferGeometry | null = null;
  /** The ground in this box has given way (map.regraded): the paving that went with it is gone. */
  group.regrade = (box) => {
    if (!paving) return;
    const { position: { array }, rinfo: { array: values } } = paving.attributes;
    for (let index = 0; index < array.length; index += 3) {
      if (array[index] < box.x0 || array[index] > box.x1 || array[index + 2] < box.y0 || array[index + 2] > box.y1) continue;
      values[(index / 3) * 4 + 3] = +!broken(array[index], array[index + 2]);
    }
    paving.attributes.rinfo.needsUpdate = true;
  };
  const add = (mesh: Three.Mesh, name: string) => {
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  if (ribbon.index.length) {
    const roadMaterials = armRoads(ctx, texSet, env);
    paving = yield* buildGeometry(THREE, ribbon);
    for (const geo of yield* splitByTile(THREE, paving, roadsLook.tile)) {
      add(new THREE.Mesh(geo, roadMaterials), 'road-ribbons').renderOrder = -1.5;
    }
  }
  if (rails.index.length) add(new THREE.Mesh(yield* buildGeometry(THREE, rails), materials.metalLight), 'rails');
  if (sleepers.length) {
    const sleeperLook = roadsLook.kinds.rail.sleeper;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(sleeperLook.length, sleeperLook.height, sleeperLook.width), materials.wood, sleepers.length);
    const m4 = new THREE.Matrix4(), rotation = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), vector = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    sleepers.forEach((sleeper, index) => inst.setMatrixAt(index, m4.compose(vector.set(sleeper.x, sleeper.z, sleeper.y), rotation.setFromAxisAngle(up, -sleeper.a), one)));
    add(inst, 'sleepers');
  }
  return group;
}

/**
 * Resample a road polyline every `step` units into strips of {x, y, tx, ty, v, miter}, broken where the centre crosses a
 * bridge deck or water.
 */
function samplePath(road: Road, sAt: SurfaceAt, step: number) {
  const pts = road.pts, strips: Section[][] = [];
  let cur: Section[] = [], travelled = 0;
  for (let stepIndex = 0; stepIndex < pts.length - 1; stepIndex++) {
    const [ax, ay] = pts[stepIndex], [bx, by] = pts[stepIndex + 1];
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 1e-3) continue;
    const count = Math.max(1, Math.ceil(len / step));
    for (let sample = stepIndex === 0 ? 0 : 1; sample <= count; sample++) {
      const fraction = sample / count, posX = ax + (bx - ax) * fraction, posY = ay + (by - ay) * fraction;
      const vv = travelled + len * fraction;
      if (SKIP.has(sAt(posX, posY))) {
        if (cur.length > 1) strips.push(cur);
        cur = [];
        continue;
      }
      cur.push({ x: posX, y: posY, v: vv, seg: stepIndex } as Section);
    }
    travelled += len;
  }
  if (cur.length > 1) strips.push(cur);
  // tangents averaged at the joints, with a clamped miter so corners keep their width
  for (const strip of strips) strip.forEach((point, index) => {
    const previous = strip[Math.max(0, index - 1)], next = strip[Math.min(strip.length - 1, index + 1)];
    let tx = next.x - previous.x, ty = next.y - previous.y;
    const distance = Math.hypot(tx, ty) || 1;
    tx /= distance; ty /= distance;
    const [sx, sy] = pts[point.seg], [ex, ey] = pts[point.seg + 1];
    const sl = Math.hypot(ex - sx, ey - sy) || 1;
    const dot = Math.abs(tx * (ex - sx) / sl + ty * (ey - sy) / sl);
    Object.assign(point, { tx, ty, miter: 1 / clamp(dot, 0.5, 1) });
  });
  return strips;
}

const SEG_CELL = 256;

/** Every road segment bucketed by the grid cells its padded bounds touch, for fast "is another road near" queries. */
function* segmentGrid(roads: Road[]) {
  const cells: SegmentGrid = new Map();
  for (const [ri, object] of roads.entries()) {
    yield;
    const pad = object.half * (1 + roadsLook.junction) + 60;
    for (let step = 0; step < object.pts.length - 1; step++) {
      const [ax, ay] = object.pts[step], [bx, by] = object.pts[step + 1];
      const seg = { ri, ax, ay, bx, by, reach: object.half * (1 + roadsLook.junction) };
      for (let cy = Math.floor((Math.min(ay, by) - pad) / SEG_CELL); cy <= Math.floor((Math.max(ay, by) + pad) / SEG_CELL); cy++) {
        for (let cx = Math.floor((Math.min(ax, bx) - pad) / SEG_CELL); cx <= Math.floor((Math.max(ax, bx) + pad) / SEG_CELL); cx++) {
          const key = cx * 65536 + cy;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key)!.push(seg);
        }
      }
    }
  }
  return cells;
}

/** 1 where another road crosses or joins (paint stops there), easing to 0 just outside. */
function junctionFactor(cells: SegmentGrid, self: number, point: Point, half: number) {
  let best = 0;
  for (const segment of cells.get(Math.floor(point.x / SEG_CELL) * 65536 + Math.floor(point.y / SEG_CELL)) || []) {
    if (segment.ri === self) continue;
    const reach = segment.reach + half * 0.3, distance = segDist(point.x, point.y, segment.ax, segment.ay, segment.bx, segment.by);
    if (distance < reach + 30) best = Math.max(best, clamp((reach + 30 - distance) / 30, 0, 1));
  }
  return best;
}

/** Cross-section columns (in half widths) and their extra height per kind. */
function profile(road: Road, style: RoadLook) {
  const width = 1 + style.shoulder;
  if (road.kind === 'rail') return [[-width, 0], [-1, style.ballast * 0.4], [-0.7, style.ballast], [0, style.ballast], [0.7, style.ballast], [1, style.ballast * 0.4], [width, 0]];
  if (road.kind === 'street') {
    // raised sidewalks: the curb face is part of the ribbon, with doubled columns so its normals stay crisp
    const kerb = style.curb, edgeSlope = kerb.slope / road.half;
    return [[-width, kerb.height], [-1 - edgeSlope, kerb.height], [-1 - edgeSlope, kerb.height], [-1, 0], [-1, 0], [-0.5, 0], [0, 0], [0.5, 0], [1, 0], [1, 0],
      [1 + edgeSlope, kerb.height], [1 + edgeSlope, kerb.height], [width, kerb.height]];
  }
  return [[-width, 0], [-1, 0], [-0.5, 0], [0, 0], [0.5, 0], [1, 0], [width, 0]];
}

/** Cross-sections along a strip, joined into a ribbon; junction(p) fades the paint, left(p) all of it, and it breaks off where it is broken(x, y). Yields every few points. */
function* addRibbon(buf: Ribbon, strip: Section[], road: Road, style: RoadLook, junction: (point: Point) => number, hAt: HeightAt, left: (point: Point) => number, broken: Broken) {
  const prof = profile(road, style), cols = prof.length, kind = ROAD_KINDS.indexOf(road.kind);
  const lift = roadsLook.lift + Math.max(0, kind) * 0.05;
  for (const [index, point] of strip.entries()) {
    const base = buf.pos.length / 3, nx = -point.ty, ny = point.tx, junc = junction(point), rest = left(point);
    for (const [progress, dz] of prof) {
      const off = progress * road.half * point.miter, posX = point.x + nx * off, posY = point.y + ny * off;
      buf.pos.push(posX, hAt(posX, posY) + lift + dz, posY);
      buf.uv.push(progress, point.v);
      buf.info.push(kind, junc, rest, +!broken(posX, posY));
    }
    if (index) for (let column = 0; column < cols - 1; column++) { // columns run along (-ty, tx): this winding faces up
      const previous = base - cols + column, current = base + column;
      buf.index.push(previous, previous + 1, current, previous + 1, current + 1, current);
    }
    if (index % 16 === 0) yield;
  }
}

/** Two steel rails on the ballast: top and both sides of a thin box swept along the strip. Yields every few points. */
function* addRails(buf: Rails, strip: Section[], style: RoadLook, hAt: HeightAt) {
  const RL = style.rail, top = style.ballast + style.sleeper.height + RL.height;
  for (const side of [-1, 1]) {
    for (const [index, point] of strip.entries()) {
      const base = buf.pos.length / 3, nx = -point.ty, ny = point.tx;
      for (const [object, dz] of [[-RL.width, top - RL.height], [-RL.width, top], [RL.width, top], [RL.width, top - RL.height]]) {
        const off = side * style.gauge + object, posX = point.x + nx * off, posY = point.y + ny * off;
        buf.pos.push(posX, hAt(point.x, point.y) + roadsLook.lift + dz, posY);
      }
      if (index) for (let column = 0; column < 3; column++) {
        const previous = base - 4 + column, current = base + column;
        buf.index.push(previous, previous + 1, current, current, previous + 1, current + 1);
      }
      if (index % 32 === 0) yield;
    }
  }
}

function addSleepers(out: Sleepers, strip: Section[], style: RoadLook, hAt: HeightAt) {
  const sleeperLook = style.sleeper;
  let next = strip[0].v;
  for (const point of strip) {
    if (point.v < next) continue;
    next = point.v + sleeperLook.every;
    out.push({ x: point.x, y: point.y, z: hAt(point.x, point.y) + roadsLook.lift + style.ballast + sleeperLook.height / 2, a: Math.atan2(point.ty, point.tx) + Math.PI / 2 });
  }
}

/**
 * Cut an indexed geometry into square ground tiles so that only roads in view are drawn: geometries that share its vertex
 * attributes, each with the triangles whose first corner lies in its tile.
 */
function* splitByTile(THREE: typeof Three, geo: Three.BufferGeometry, tile: number) {
  const point = geo.attributes.position.array, idx = geo.index!.array, tiles = new Map<string, { index: Grow<Uint32Array>; box: Three.Box3 }>();
  for (let index = 0; index < idx.length; index += 3) {
    if (index % (3 * 4096) === 0) yield;
    const posX = point[idx[index] * 3], posZ = point[idx[index] * 3 + 2], key = `${Math.floor(posX / tile)},${Math.floor(posZ / tile)}`;
    if (!tiles.has(key)) tiles.set(key, { index: new Grow(Uint32Array), box: new THREE.Box3() });
    const roadTile = tiles.get(key)!;
    for (let slot = 0; slot < 3; slot++) {
      const at = idx[index + slot] * 3;
      roadTile.box.min.set(Math.min(roadTile.box.min.x, point[at]), Math.min(roadTile.box.min.y, point[at + 1]), Math.min(roadTile.box.min.z, point[at + 2]));
      roadTile.box.max.set(Math.max(roadTile.box.max.x, point[at]), Math.max(roadTile.box.max.y, point[at + 1]), Math.max(roadTile.box.max.z, point[at + 2]));
    }
    roadTile.index.push(idx[index], idx[index + 1], idx[index + 2]);
  }
  const parts = [];
  for (const { index, box } of tiles.values()) {
    const cut = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geo.attributes)) cut.setAttribute(name, attribute);
    cut.setIndex(indexAttribute(THREE, index, point.length / 3));
    cut.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    parts.push(cut);
    yield;
  }
  return parts;
}

/** Step generator: a smooth-shaded geometry from filled buffers (ruv and rinfo only where the buffers carry them). */
function* buildGeometry(THREE: typeof Three, buf: Rails) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(buf.pos.trimmed(), 3));
  if (buf.uv) geo.setAttribute('ruv', new THREE.BufferAttribute(buf.uv.trimmed(), 2));
  if (buf.info) geo.setAttribute('rinfo', new THREE.BufferAttribute(buf.info.trimmed(), 4));
  yield;
  geo.setIndex(indexAttribute(THREE, buf.index, buf.pos.length / 3));
  yield;
  yield* finishGeometry(THREE, geo);
  return geo;
}

/** The road material (made once per renderer), pointed at the texture library. */
function armRoads(ctx: RenderContext, set: GroundSet, env: GroundUniforms) {
  const mat = ctx.materials.keep('roads', () => roadMaterial(ctx.THREE, env));
  const uniforms = mat.userData.uniforms;
  armLayers(set, LAYERS, 5, { map: uniforms.gTexA, detail: uniforms.gTexD, layer: uniforms.rLayer, scale: uniforms.rScale, mean: uniforms.rMean });
  mat.defines = { STANDARD: '', ...(set ? {} : { R_NOTEX: '' }) };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Road paint and wear per kind on the library's asphalt / concrete / dirt / gravel textures (repair patches, polished wheel
 * paths, paint worn off the aggregate, kerbs); shares wetness, puddles, rain rings, snow and sky sheen with the ground.
 */
function roadMaterial(THREE: typeof Three, env: GroundUniforms) {
  const highwayLook = roadsLook.kinds.highway, St = roadsLook.kinds.street, Dt = roadsLook.kinds.dirt, Rl = roadsLook.kinds.rail, wearLook = roadsLook.wear;
  const [TA, TC, TD, TG] = LAYERS.map((_, index) => index);
  const uniforms = { gTexA: { value: null }, gTexD: { value: null }, rLayer: { value: [0, 0, 0, 0] }, rScale: { value: [1, 1, 1, 1] },
    rMean: { value: new Float32Array(12).fill(1) } };
  const mat = new THREE.MeshStandardMaterial({ color: swatch.white, roughness: 1, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, env, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>',
        '#include <common>\nattribute vec2 ruv;\nattribute vec4 rinfo;\nvarying vec2 vRUv;\nvarying vec4 vRInfo;\nvarying vec3 vRPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRUv = ruv;\nvRInfo = rinfo;\nvRPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRUv;
        varying vec4 vRInfo;
        varying vec3 vRPos;
        uniform highp sampler2DArray gTexA, gTexD;
        ${GROUND_COMMON}
        // how much of a pixel lies between a and b, w: how wide it is there; so lines pale with the distance instead of breaking up into dots
        float bandOf(float x, float a, float b, float w) { return clamp((min(x + w * 0.5, b) - max(x - w * 0.5, a)) / w, 0.0, 1.0); }
        float band(float x, float a, float b) { return bandOf(x, a, b, max(0.012, fwidth(x))); }
        float dashes(float v, float on, float every) {
          float w = max(1.0, fwidth(v)), at = mod(v, every);
          return mix(max(bandOf(at, 0.0, on, w), bandOf(at - every, 0.0, on, w)), on / every, smoothstep(0.4, 1.0, w / every));
        }
        uniform float rLayer[${LAYERS.length}], rScale[${LAYERS.length}]; // texture layer, tiles per unit
        uniform vec3 rMean[${LAYERS.length}];
        // a ground texture (index into LAYERS) at world p: albedo / its mean (a = height), detail (normal xy, roughness, ao)
        vec4 rTex(int i, vec2 p, out vec4 det) {
          #ifdef R_NOTEX
            det = vec4(0.5, 0.5, 0.85, 1.0);
            return vec4(1.0, 1.0, 1.0, 0.5);
          #else
            det = texture(gTexD, vec3(p * rScale[i], rLayer[i]));
            vec4 a = texture(gTexA, vec3(p * rScale[i], rLayer[i]));
            return vec4(min(a.rgb / rMean[i], vec3(3.0)), a.a);
          #endif
        }`)
      .replace('#include <map_fragment>', `
        float u = vRUv.x, au = abs(u), v = vRUv.y;
        int kind = int(vRInfo.x + 0.5);
        float paintOk = 1.0 - clamp(vRInfo.y, 0.0, 1.0);
        vec2 p = vRPos.xz;
        float n1 = gNoise(p * 0.07), n2 = gNoise(p * 0.45 + 3.0);
        float near = 1.0 - smoothstep(400.0, 2400.0, length(vViewPosition));
        vec4 td;
        vec4 ta = rTex(${TA}, p, td);
        // repair patches: rectangles of darker, smoother fresh asphalt along the carriageway
        vec2 pc = vec2(v / ${wearLook.patch[0].toFixed(1)}, u * ${wearLook.patch[1].toFixed(2)});
        vec2 pf = abs(fract(pc) - 0.5);
        float patchM = step(${(1 - wearLook.patchChance).toFixed(3)}, gHash(floor(pc) + 3.1)) * (1.0 - smoothstep(0.36, 0.4, max(pf.x * 0.9, pf.y))) * (1.0 - smoothstep(0.2, 0.7, fwidth(v) / ${wearLook.patch[0].toFixed(1)}));
        vec3 c = vec3(0.3);
        float rough = 0.85, alpha = 1.0, porous = 1.0, rut = 0.0, clean = 0.0;
        vec2 tilt = vec2(0.0);
        float edge = 1.0 + (n1 - 0.5) * 0.18;
        if (kind == 0) {
          c = ${hex3(highwayLook.color)} * ta.rgb * mix(1.0, td.a, 0.7);
          float lane = fract(au * ${highwayLook.lanes.toFixed(1)});
          float laneW = max(0.012, fwidth(au) * ${highwayLook.lanes.toFixed(1)}), wheel = (bandOf(lane, 0.2, 0.32, laneW) + bandOf(lane, 0.68, 0.8, laneW)) * step(au, 1.0);
          c *= (1.0 - wheel * ${wearLook.wheelDark.toFixed(2)} * ${highwayLook.wear.toFixed(2)}) * (1.0 - patchM * ${wearLook.patchDark.toFixed(2)});
          rough = ${highwayLook.rough.toFixed(2)} + (td.b - 0.85) * 0.8 - wheel * 0.15 - patchM * 0.08;
          rut = wheel * 0.6;
          tilt += (td.rg * 2.0 - 1.0) * ${wearLook.normal.toFixed(2)} * near * (1.0 - patchM * 0.6);
          float crack = (1.0 - smoothstep(0.0, 0.03, abs(gNoise(p * 0.04) - 0.5))) * smoothstep(0.45, 0.7, gNoise(p * 0.011)) * (1.0 - patchM);
          c *= 1.0 - crack * 0.5;
          // paint flakes off the aggregate's high points and fades where traffic runs over it
          float wear = clamp(smoothstep(0.25, 0.75, gNoise(p * 0.09 + 11.0)) * ${highwayLook.wear.toFixed(2)} + (1.0 - smoothstep(0.3, 0.55, ta.a)) * ${wearLook.paintFlake.toFixed(2)} + patchM, 0.0, 1.0);
          float paint = band(au, 0.86, 0.91);
          float dash = dashes(v, ${highwayLook.dash[0].toFixed(1)}, ${(highwayLook.dash[0] + highwayLook.dash[1]).toFixed(1)});
          for (float k = 1.0; k < ${highwayLook.lanes.toFixed(1)}; k += 1.0) paint += band(au, k / ${highwayLook.lanes.toFixed(1)} - 0.02, k / ${highwayLook.lanes.toFixed(1)} + 0.02) * dash;
          float yel = band(au, 0.015, 0.05);
          paint *= paintOk * (1.0 - wear * 0.7);
          yel *= paintOk * (1.0 - wear * 0.6);
          c = mix(c, ${hex3(highwayLook.edge)}, paint * 0.85);
          c = mix(c, ${hex3(highwayLook.centre)}, yel * 0.85);
          rough = mix(rough, 0.6, max(paint, yel));
          // gravel shoulder
          float sh = smoothstep(0.98, 1.02, au);
          vec4 tg; vec4 gr = rTex(${TG}, p, tg);
          c = mix(c, vec3(0.11, 0.105, 0.1) * gr.rgb, sh);
          alpha = 1.0 - smoothstep(edge * (1.0 + ${highwayLook.shoulder.toFixed(2)} * 0.5), 1.0 + ${highwayLook.shoulder.toFixed(2)}, au);
        } else if (kind == 1) {
          c = ${hex3(St.color)} * ta.rgb * mix(1.0, td.a, 0.7) * (1.0 - patchM * ${wearLook.patchDark.toFixed(2)});
          rough = ${St.rough.toFixed(2)} + (td.b - 0.85) * 0.8 - patchM * 0.08;
          tilt += (td.rg * 2.0 - 1.0) * ${wearLook.normal.toFixed(2)} * near * step(au, 1.0);
          float dash = dashes(v, ${St.dash[0].toFixed(1)}, ${(St.dash[0] + St.dash[1]).toFixed(1)});
          float paint = band(au, 0.0, 0.035) * dash * paintOk * (1.0 - smoothstep(0.4, 0.8, gNoise(p * 0.1)) * 0.6) * smoothstep(0.3, 0.55, ta.a) * (1.0 - patchM);
          c = mix(c, ${hex3(St.centre)}, paint * 0.8);
          float gutter = band(au, 0.86, 1.0);
          c *= 1.0 - gutter * 0.25;
          rut = gutter;
          // sidewalk slabs past the curb
          float walk = step(1.0, au);
          vec2 sg = vec2((au - 1.0) * 8.0, v / 14.0);
          vec2 sf = abs(fract(sg) - 0.5);
          float joint = smoothstep(0.44, 0.5, sf.y) * (1.0 - smoothstep(0.2, 0.6, fwidth(sg.y)));
          vec4 tw; vec4 cw = rTex(${TC}, p, tw);
          vec3 wc = ${hex3(St.walk)} * cw.rgb * mix(1.0, tw.a, 0.6) * (0.88 + 0.2 * gHash(floor(sg))) * (1.0 - joint * 0.35);
          c = mix(c, wc, walk);
          c = mix(c, ${hex3(St.kerb)} * cw.rgb, band(au, 0.985, 1.05)); // kerb stones along the edge
          tilt += (tw.rg * 2.0 - 1.0) * ${wearLook.normal.toFixed(2)} * near * walk;
          rough = mix(rough, 0.9, walk);
          porous = mix(1.0, 0.8, walk);
          alpha = 1.0 - smoothstep(1.0 + ${St.shoulder.toFixed(2)} * 0.85, 1.0 + ${St.shoulder.toFixed(2)}, au);
        } else if (kind == 2) {
          float ruts = band(au, 0.32, 0.6);
          float median = 1.0 - smoothstep(0.08, 0.22, au + (n2 - 0.5) * 0.1);
          vec4 tdd; vec4 dd = rTex(${TD}, p, tdd);
          c = ${hex3(Dt.color)} * dd.rgb * (0.9 + 0.2 * n2);
          c = mix(c, ${hex3(Dt.rut)} * dd.rgb, ruts * 0.8);
          tilt += (tdd.rg * 2.0 - 1.0) * ${wearLook.normal.toFixed(2)} * near;
          c = mix(c, ${hex3(Dt.median)} * (0.8 + 0.4 * n2), median * 0.75);
          rough = ${Dt.rough.toFixed(2)};
          rut = ruts;
          alpha = (1.0 - smoothstep(0.75 * edge, 1.0 + ${Dt.shoulder.toFixed(2)} * edge, au)) * (0.75 + 0.25 * n1);
        } else {
          vec4 tb; vec4 bal = rTex(${TG}, p, tb);
          c = ${hex3(Rl.color)} * bal.rgb * mix(1.0, tb.a, 0.7);
          c *= 1.0 - smoothstep(0.5, 0.85, gNoise(p * 0.05)) * 0.35; // oil and rust stains
          rough = 0.95;
          porous = 0.5;
          tilt += (tb.rg * 2.0 - 1.0) * ${wearLook.normal.toFixed(2)} * near;
          alpha = 1.0 - smoothstep(1.0, 1.0 + ${Rl.shoulder.toFixed(2)} * edge, au);
        }
        // rain: darker, glossier, puddles in wheel ruts and gutters
        float rWet = gEnv.x * porous;
        float rPud = 0.0;
        if (gEnv.x > 0.01) rPud = smoothstep(0.55, 0.75, rut * 0.6 + gNoise(p * 0.035) * 0.55 + gNoise(p * 0.11) * 0.25 - (1.0 - gEnv.x) * 0.6 + (0.5 - ta.a) * 0.3 + patchM * 0.1) * porous;
        c *= (1.0 - 0.5 * rWet) * (1.0 - 0.25 * rPud);
        rough = mix(rough, 0.3, rWet * 0.7);
        rough = mix(rough, 0.04, rPud);
        // snow: settles everywhere except the wheel paths
        if (gEnv.y > 0.01) {
          float sn = smoothstep(0.3, 0.6, gEnv.y * 0.75 - rut * 0.35 + (gNoise(p * 0.03) - 0.5) * 0.4);
          c = mix(c, gSnowCol, sn);
          rough = mix(rough, 0.75, sn);
          rPud *= 1.0 - sn;
        }
        diffuseColor.rgb = c;
        diffuseColor.a = clamp(alpha, 0.0, 1.0) * smoothstep(0.0, 1.0, vRInfo.z);
        if (vRInfo.w < 0.2 + 0.6 * gHash(floor(p / ${wearLook.shards.toFixed(1)}))) discard; // it broke off with the wall, in shards`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = gApplyNormal(normal, tilt, rPud, vRPos, near);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gSheen(normal, vViewPosition, rPud, rWet);');
  };
  mat.customProgramCacheKey = () => 'ash-roads-v8';
  return mat;
}
