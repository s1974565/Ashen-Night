import type { surfacePalette } from '../look.ts';
import type { armLayers } from '../groundglsl.ts';
import type * as Three from 'three';
import type { RenderQuality, ResolvedLook } from '../types.ts';
import type { GameMap, Grid } from '../../sim/terrain.ts';
// The ground look of one map, baked per surface-grid cell into splat textures: biome palette, slope rock, crease shading,
// scorch, wet banks and snowline.
import { RENDER, SURFACE_ID } from '../../config/index.ts';
import { growthLook } from '../../core/world/growth.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm, hash2, valueNoise } from '../../core/noise.ts';
import { heightAt, sampleGrid, surfaceAt } from '../../sim/terrain.ts';
import { channels } from '../look.ts';

export type SurfacePalette = ReturnType<typeof surfacePalette>;
export type GroundLayers = Parameters<typeof armLayers>[0];
export type FieldData = ReturnType<typeof analyseGrid> extends Generator<unknown, infer Result> ? Result : never;
export type GroundSplat = ReturnType<typeof bakeSplat> extends Generator<unknown, infer Result> ? Result : never;

const terrain = RENDER.terrain;
const NATURAL = new Set(['ash', 'grass', 'dirt', 'field', 'sand', 'rock', 'snow', 'mud', 'gravel']);
export const WATERY = new Set([SURFACE_ID.water, SURFACE_ID.shallow, SURFACE_ID.ice]);

/**
 * Everything the splat bake needs, evaluated once per surface-grid node (texels interpolate between nodes): ground height,
 * slope (1 - n.y), curvature (laplacian, + = valley), chamfer distance to water, boundary jitter, palette variation, burn and
 * wear noise; plus the ploughed-row angle per cell. Yields per grid row.
 */
export function* analyseGrid(map: GameMap, scorch: boolean) {
  const Sg = map.surface, { cols, rows, cell } = Sg, count = cols * rows;
  const field = () => new Float32Array(count);
  const posZ = field(), slope = field(), curv = field(), wd = field(), jx = field(), jy = field(), vary = field(), burn = field(), wear = field();
  const variation = terrain.variation, SC = terrain.scorch, [JA, JB] = terrain.jitterNoise;
  const wobble = (posX: number, posY: number, seedA: number, seedB: number) => valueNoise(posX * JA, posY * JA, seedA) - 0.5 + (valueNoise(posX * JB, posY * JB, seedB) - 0.5) * 0.5;
  for (let row = 0, index = 0; row < rows; row++) {
    for (let column = 0; column < cols; column++, index++) {
      const posX = Sg.x0 + column * cell, posY = Sg.y0 + row * cell;
      posZ[index] = heightAt(map, posX, posY);
      jx[index] = wobble(posX, posY, 3, 4);
      jy[index] = wobble(posX, posY, 8, 6);
      vary[index] = clamp(fbm(posX * variation.scale, posY * variation.scale, 11, 3) * 0.7 + valueNoise(posX * variation.fine, posY * variation.fine, 12) * 0.3, 0, 1);
      if (scorch) burn[index] = fbm(posX * SC.scale + 31, posY * SC.scale - 17, 13, 3);
      wear[index] = valueNoise(posX * terrain.wearNoise, posY * terrain.wearNoise, 21);
    }
    yield (row / rows) * 0.7;
  }
  const at = (color: number, radius: number) => posZ[clamp(radius, 0, rows - 1) * cols + clamp(color, 0, cols - 1)];
  for (let row = 0, index = 0; row < rows; row++) {
    for (let column = 0; column < cols; column++, index++) {
      const dx = (at(column + 1, row) - at(column - 1, row)) / (2 * cell), dy = (at(column, row + 1) - at(column, row - 1)) / (2 * cell);
      slope[index] = 1 - 1 / Math.sqrt(1 + dx * dx + dy * dy);
      curv[index] = (at(column + 1, row) + at(column - 1, row) + at(column, row + 1) + at(column, row - 1) - 4 * at(column, row)) / cell;
      wd[index] = WATERY.has(Sg.data[index]) ? 0 : 1e9;
    }
    yield 0.7 + (row / rows) * 0.2;
  }
  yield* waterDistance(Sg, wd);
  return { node: { z: posZ, slope, curv, wd, jx, jy, vary, burn, wear }, rows: yield* fieldRowAngles(Sg) };
}

/** Chamfer distance: spreads `wd` (0 on watery cells, huge elsewhere) into units to the nearest watery cell. */
function* waterDistance(Sg: Grid<Uint8Array>, wd: Float32Array) {
  const { cols, rows, cell } = Sg;
  const d1 = cell, d2 = cell * Math.SQRT2;
  const relax = (index: number, step: number, depth: number) => { if (wd[step] + depth < wd[index]) wd[index] = wd[step] + depth; };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < cols; column++) {
      const index = row * cols + column;
      if (column > 0) relax(index, index - 1, d1);
      if (row > 0) { relax(index, index - cols, d1); if (column > 0) relax(index, index - cols - 1, d2); if (column < cols - 1) relax(index, index - cols + 1, d2); }
    }
    yield;
  }
  for (let row = rows - 1; row >= 0; row--) {
    for (let column = cols - 1; column >= 0; column--) {
      const index = row * cols + column;
      if (column < cols - 1) relax(index, index + 1, d1);
      if (row < rows - 1) { relax(index, index + cols, d1); if (column < cols - 1) relax(index, index + cols + 1, d2); if (column > 0) relax(index, index + cols - 1, d2); }
    }
    yield;
  }
}

/** Ploughed fields run along their long axis: flood-fill each field patch and take its principal direction (radians). */
function* fieldRowAngles(Sg: Grid<Uint8Array>) {
  const field = SURFACE_ID.field, count = Sg.cols * Sg.rows;
  const angle = new Float32Array(count), seen = new Uint8Array(count), stack: number[] = [];
  for (let surfaceId = 0; surfaceId < count; surfaceId++) {
    if (seen[surfaceId] || Sg.data[surfaceId] !== field) continue;
    const cells = [];
    stack.push(surfaceId);
    seen[surfaceId] = 1;
    while (stack.length) {
      const index = stack.pop()!, column = index % Sg.cols, row = (index / Sg.cols) | 0;
      if (cells.push(index) % 1024 === 0) yield;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = column + dc, rr = row + dr, step = rr * Sg.cols + cc;
        if (cc < 0 || rr < 0 || cc >= Sg.cols || rr >= Sg.rows || seen[step] || Sg.data[step] !== field) continue;
        seen[step] = 1;
        stack.push(step);
      }
    }
    let mx = 0, my = 0;
    for (const index of cells) { mx += index % Sg.cols; my += (index / Sg.cols) | 0; }
    mx /= cells.length; my /= cells.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const index of cells) { const dx = (index % Sg.cols) - mx, dy = ((index / Sg.cols) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let localAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (Math.abs(sxx - syy) + Math.abs(sxy) < cells.length * 0.5) localAngle = valueNoise(mx * 0.37, my * 0.37, 5) * Math.PI; // round patch: any way
    for (const index of cells) angle[index] = (localAngle + Math.PI) % Math.PI;
    yield;
  }
  return { ...Sg, data: angle };
}

function splatTexture(THREE: typeof Three, data: Uint8Array, width: number, height: number, format: Three.PixelFormat, colorSpace: Three.ColorSpace, nearest: boolean) {
  const material = new THREE.DataTexture(data, width, height, format, THREE.UnsignedByteType);
  material.colorSpace = colorSpace;
  material.wrapS = material.wrapT = THREE.ClampToEdgeWrapping;
  material.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
  material.minFilter = nearest ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  material.generateMipmaps = !nearest;
  material.anisotropy = nearest ? 1 : 4;
  material.needsUpdate = true;
  return material;
}

/**
 * Bake the ground look into three textures over the surface grid: A = albedo (sRGB) + roughness, B = puddle capacity, snow
 * capacity, row angle (where the swarm's growth creeps over the ground: how its strands glow, there are no fields then), wear; I = surface id per texel (nearest) for the shader's detail patterns. Boundaries are jittered by
 * noise so they read organic. Yields per texel row.
 */
export function* bakeSplat(THREE: typeof Three, map: GameMap, fields: FieldData, pal: SurfacePalette, look: ResolvedLook, quality: RenderQuality) {
  const Sg = map.surface, nodes = fields.node;
  const scaleFactor = Math.min(quality.splat || 1, terrain.splatMax / Math.max(Sg.cols, Sg.rows));
  const width = Math.max(2, Math.round((Sg.cols - 1) * scaleFactor) + 1), height = Math.max(2, Math.round((Sg.rows - 1) * scaleFactor) + 1);
  const sx = ((Sg.cols - 1) * Sg.cell) / (width - 1), sy = ((Sg.rows - 1) * Sg.cell) / (height - 1);
  const albedo = new Uint8Array(width * height * 4), details = new Uint8Array(width * height * 4), ids = new Uint8Array(width * height);
  const surf = { surface: Sg }, rowGrid = { surface: fields.rows };
  const variation = terrain.variation, SC = terrain.scorch, SL = terrain.snowline, PD = terrain.puddle, jitter = terrain.jitter * Sg.cell * 2, relief = look.B.relief;
  const rockCol = pal[SURFACE_ID.rock], snowCol = pal[SURFACE_ID.snow];
  const scorch = channels(SC.color), rim = channels(SC.rim);
  const col = [0, 0, 0];
  const mixIn = (color: readonly number[], progress: number) => { col[0] += (color[0] - col[0]) * progress; col[1] += (color[1] - col[1]) * progress; col[2] += (color[2] - col[2]) * progress; };
  const ash = look.B.settled && { ...terrain.settled, ...look.B.settled }; // it lies thicker in hollows and at the foot of slopes, and the swarm treads it away
  const scorchK = look.B.scorch, { strata } = look.B, layers = strata?.colors.map(channels);
  const { growth: GR } = look.B, creep = map.growth && GR && { A: channels(GR.colors[0]), B: channels(GR.colors[1]), rim: channels(GR.rim), vein: channels(GR.vein) };
  const cols = Sg.cols;
  let i00 = 0, along = 0, row = 0;
  const bil = (start: ArrayLike<number>) => lerp(lerp(start[i00], start[i00 + 1], along), lerp(start[i00 + cols], start[i00 + cols + 1], along), row);
  for (let localRow = 0, pixel = 0; localRow < height; localRow++) {
    for (let index = 0; index < width; index++, pixel++) {
      const posX = Sg.x0 + index * sx, posY = Sg.y0 + localRow * sy;
      const fx = Math.min((posX - Sg.x0) / Sg.cell, cols - 1.001), fy = Math.min((posY - Sg.y0) / Sg.cell, Sg.rows - 1.001);
      const c0 = Math.floor(fx), r0 = Math.floor(fy);
      along = fx - c0; row = fy - r0; i00 = r0 * cols + c0;
      // organic boundaries: low-frequency wobble plus a per-texel dither (the linear filter turns it into a soft edge)
      const localJitter = hash2(index, localRow, 17);
      const jx = bil(nodes.jx) * jitter + (localJitter - 0.5) * Sg.cell * 0.5, jy = bil(nodes.jy) * jitter + ((localJitter * 97.3) % 1 - 0.5) * Sg.cell * 0.5;
      const id = surfaceAt(surf, posX + jx, posY + jy);
      const surface = pal[id];
      const slope = bil(nodes.slope), curv = bil(nodes.curv), posZ = bil(nodes.z), vary = bil(nodes.vary);
      const vt = smoothstep(0.5 - variation.amount * 0.5, 0.5 + variation.amount * 0.5, vary);
      col[0] = lerp(surface.A[0], surface.B[0], vt); col[1] = lerp(surface.A[1], surface.B[1], vt); col[2] = lerp(surface.A[2], surface.B[2], vt);
      let rough = surface.rough;
      const natural = NATURAL.has(surface.name);
      if (layers && strata && natural) { // the layers of a mine's walls, a little off the level and torn at their edges
        const depth = (posZ + (vary - 0.5) * strata.step * 1.6 + jx * 0.12) / strata.step, show = Math.max(id === SURFACE_ID.rock ? 0.6 : 0, smoothstep(...strata.on, slope));
        if (show > 0) { // one runs into the next, or their edges would show the texels as teeth
          const count = Math.floor(depth), over = smoothstep(1 - strata.soft, 1, depth - count), layer = (index: number) => layers[((index % layers.length) + layers.length) % layers.length], angle = layer(count), nextLayer = layer(count + 1);
          mixIn([lerp(angle[0], nextLayer[0], over), lerp(angle[1], nextLayer[1], over), lerp(angle[2], nextLayer[2], over)], show * strata.amount);
        }
      }
      // rock on steep natural ground, snow above the biome's snowline
      const rk = layers ? 0 : smoothstep(terrain.rock[0], terrain.rock[1], slope) * surface.rockSlope;
      if (rk > 0) { mixIn(vt > 0.5 ? rockCol.B : rockCol.A, rk); rough = lerp(rough, rockCol.rough, rk); }
      const sl = natural ? smoothstep(relief.snowline, relief.snowline + SL.rise, posZ + (vary - 0.5) * SL.wobble) * (1 - smoothstep(...SL.slope, slope)) : 0;
      if (sl > 0) { mixIn(snowCol.B, sl); rough = lerp(rough, snowCol.rough, sl); }
      // burnt patches on open natural ground (biome amount)
      if (scorchK > 0 && natural && surface.name !== 'snow') {
        const burn = bil(nodes.burn), flat = 1 - smoothstep(...SC.slope, slope);
        mixIn(rim, (smoothstep(SC.from - SC.rimWidth, SC.from, burn) - smoothstep(SC.from, SC.to, burn)) * SC.rimAmount * flat * scorchK);
        mixIn(scorch, smoothstep(SC.from, SC.to, burn) * scorchK * flat);
      }
      let glow = 0, trodden = 0;
      if (creep) { // the swarm's growth: strands over the ground, then patches with a swollen rim, then nothing but it
        const { cover, vein } = growthLook(sampleGrid(map.growth!, posX, posY), posX + jx, posY + jy);
        if (cover > 0) {
          const coverage = cover * GR.amount, wear = vt * 0.7 + bil(nodes.wear) * 0.3;
          col[0] += (lerp(creep.A[0], creep.B[0], wear) - col[0]) * coverage; col[1] += (lerp(creep.A[1], creep.B[1], wear) - col[1]) * coverage; col[2] += (lerp(creep.A[2], creep.B[2], wear) - col[2]) * coverage;
          mixIn(creep.rim, 4 * cover * (1 - cover) * GR.rimAmount);
          rough = lerp(rough, GR.rough, coverage);
        }
        if (vein > 0) { mixIn(creep.vein, vein * GR.veinAmount); rough = lerp(rough, GR.rough, vein); }
        glow = vein * (0.35 + 0.65 * cover);
        trodden = cover;
      }
      // darker banks toward water, shading in creases
      const bank = (1 - smoothstep(0, terrain.wetBank.range, bil(nodes.wd))) * (WATERY.has(id) ? 0 : 1);
      const crease = clamp(curv * terrain.crease.gain * 10, -terrain.crease.max * 0.4, terrain.crease.max);
      const shade = (1 - crease) * (1 - bank * terrain.wetBank.amount);
      const localOffset = pixel * 4;
      albedo[localOffset] = clamp(col[0] * shade, 0, 255);
      albedo[localOffset + 1] = clamp(col[1] * shade, 0, 255);
      albedo[localOffset + 2] = clamp(col[2] * shade, 0, 255);
      albedo[localOffset + 3] = clamp(lerp(rough, terrain.wetBank.rough, bank * 0.5), 0, 1) * 255;
      const flat = 1 - smoothstep(0, PD.flat, slope);
      details[localOffset] = clamp(surface.porous * flat * clamp(PD.level + curv * PD.low, 0, 1) + bank * PD.bank, 0, 1) * 255;
      const hold = ash ? (ash.hold[0] + ash.hold[1] * smoothstep(...ash.hollow, curv)) * (1 - ash.grown * trodden) * (ash.deeper ? lerp(
        1, ash.deeper.by, smoothstep(ash.deeper.from, ash.deeper.to, posY)
      ) : 1) : 1;
      details[localOffset + 1] = clamp(surface.snow * hold * (1 - smoothstep(...terrain.snowSlope, slope)), 0, 1) * 255;
      details[localOffset + 2] = creep ? glow * 255 : (surfaceAt(rowGrid, posX + jx, posY + jy) / Math.PI) * 255;
      details[localOffset + 3] = bil(nodes.wear) * 255;
      ids[pixel] = id;
    }
    yield localRow / height;
  }
  const tA = splatTexture(THREE, albedo, width, height, THREE.RGBAFormat, THREE.SRGBColorSpace, false);
  const tB = splatTexture(THREE, details, width, height, THREE.RGBAFormat, THREE.NoColorSpace, false);
  const tI = splatTexture(THREE, ids, width, height, THREE.RedFormat, THREE.NoColorSpace, true);
  const span = [(width - 1) * sx, (height - 1) * sy];
  return { textures: [tA, tB, tI], tA, tB, tI, xf: [Sg.x0 - sx / 2, Sg.y0 - sy / 2, 1 / (span[0] + sx), 1 / (span[1] + sy)], texel: [1 / width, 1 / height] };
}
