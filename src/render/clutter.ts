// Ground clutter that follows the camera: pebbles, shards and scrap on ash and rock, grass tufts and flowers on grass, crop
// stubble along ploughed rows, clods on dirt, reeds in shallows, snow clumps on snow. What grows where comes from map.surface
// (RENDER.terrain.clutter.surfaces); tufts, reeds and stubble sway with the wind.
import * as swatch from '../theme/materials.ts';
import type { GameMap } from '../sim/terrain.ts';
import type { RenderContext, ResolvedLook, GroundUniforms } from './types.ts';
import type * as Three from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RENDER, SURFACE, SURFACE_ID } from '../config/index.ts';
import { lerp } from '../core/math.ts';
import { hash2 } from '../core/noise.ts';
import { overlapsObstacle } from '../sim/terrain.ts';
import { channels, surfacePalette } from './look.ts';
import { gridBounds } from '../core/world/valley.ts';

interface ClutterOptions {
  hAt: (posX: number, posY: number) => number; sAt: (posX: number, posY: number) => number;
  env: GroundUniforms; look: ResolvedLook; rowAt: (posX: number, posY: number) => number;
}
interface Kind {
  def: typeof clutterLook.kinds[keyof typeof clutterLook.kinds] & { rows?: boolean; depth?: number };
  mesh: Three.InstancedMesh; per: number; d: Float32Array; tints: Three.Color[]; seed: number; grown: Uint8Array;
}

const clutterLook = RENDER.terrain.clutter;
const NATURAL = ['ash', 'grass', 'dirt', 'field', 'sand', 'rock', 'mud', 'gravel'].map((gain) => SURFACE_ID[gain]);

/**
 * Grass-like blades: each a tapered, bending strip (two segments, three triangles) leaning out from the tuft centre. Normals
 * lean toward up so blades light like the ground they grow from; a colour attribute darkens roots and warms the tips.
 */
function bladeGeometry(THREE: typeof Three, count: number, width: number, spread: number, lean: number, seed = 4) {
  const bladesLook = clutterLook.blades;
  const pos = [], nrm = [], col = [], index = [];
  const vector = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let slot = 0; slot < count; slot++) {
    const angle = hash2(slot, 5, seed) * Math.PI, cx = (hash2(slot, 3, seed) - 0.5) * spread, cz = (hash2(slot, 4, seed) - 0.5) * spread;
    const height = 0.6 + hash2(slot, 6, seed) * 0.4;
    const dx = Math.cos(angle) * width, dz = Math.sin(angle) * width;
    const lx = (hash2(slot, 1, seed) - 0.5) * lean + cx * 0.6, lz = (hash2(slot, 2, seed) - 0.5) * lean + cz * 0.6;
    fn.set(-dz, 0, dx).normalize();
    const base = pos.length / 3;
    // root pair, mid pair (bent half way), tip
    const pts = [[cx - dx, 0, cz - dz, 0], [cx + dx, 0, cz + dz, 0],
      [cx + lx * 0.35 - dx * 0.7, height * 0.55, cz + lz * 0.35 - dz * 0.7, 0.55], [cx + lx * 0.35 + dx * 0.7, height * 0.55, cz + lz * 0.35 + dz * 0.7, 0.55],
      [cx + lx, height, cz + lz, 1]];
    for (const [posX, posY, posZ, time] of pts) {
      pos.push(posX, posY, posZ);
      vector.copy(fn).lerp(new THREE.Vector3(0, 1, 0), bladesLook.upNormal).normalize();
      nrm.push(vector.x, vector.y, vector.z);
      const gain = bladesLook.root + (1 - bladesLook.root) * time;
      col.push(gain * (1 + bladesLook.tipWarm * time), gain * (1 + bladesLook.tipWarm * 0.6 * time), gain);
    }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  return geo;
}

/** A rounded stone: an icosahedron with its vertices pushed in and out by noise, smooth-shaded. */
function stoneGeometry(THREE: typeof Three, seed: number) {
  const geo = new THREE.IcosahedronGeometry(0.5, 0);
  const point = geo.attributes.position;
  for (let index = 0; index < point.count; index++) {
    const posX = point.getX(index), posY = point.getY(index), posZ = point.getZ(index);
    const gain = 0.8 + 0.35 * hash2(Math.round(posX * 40) + Math.round(posZ * 17), Math.round(posY * 40), seed);
    point.setXYZ(index, posX * gain, posY * gain, posZ * gain);
  }
  const merged = mergeVertices(geo.deleteAttribute('normal').deleteAttribute('uv'));
  geo.dispose();
  merged.computeVertexNormals();
  return merged;
}

function kindGeometry(THREE: typeof Three, kind: keyof typeof clutterLook.kinds) {
  if (kind === 'pebble' || kind === 'clod') return stoneGeometry(THREE, kind === 'pebble' ? 3 : 5);
  if (kind === 'snowclump') return stoneGeometry(THREE, 7);
  if (kind === 'shard') return new THREE.TetrahedronGeometry(0.6, 0);
  if (kind === 'scrap') return new THREE.BoxGeometry(1, 1, 0.6).toNonIndexed();
  if (kind === 'reed') return bladeGeometry(THREE, 9, 0.035, 0.35, 0.4);
  if (kind === 'flower') {
    const blade = bladeGeometry(THREE, 5, 0.04, 0.4, 0.6);
    const heads = [0, 1, 2].map((index) => {
      const head = new THREE.IcosahedronGeometry(0.07, 0).translate((hash2(index, 7, 4) - 0.5) * 0.4, 0.95, (hash2(index, 8, 4) - 0.5) * 0.4).deleteAttribute('uv');
      head.setAttribute('color', new THREE.Float32BufferAttribute(new Array(head.attributes.position.count * 3).fill(1.3), 3));
      return head;
    });
    const merged = mergeGeometries([blade.toNonIndexed(), ...heads]);
    blade.dispose();
    for (const head of heads) head.dispose();
    return merged;
  }
  if (kind === 'stubble') { // a short row of cut stalks along local x
    const pos = [];
    for (let index = 0; index < 7; index++) {
      const posX = (index - 3) * 0.32, posZ = (hash2(index, 9, 4) - 0.5) * 0.12;
      pos.push(posX - 0.05, 0, posZ, posX + 0.05, 0, posZ, posX + (hash2(index, 10, 4) - 0.5) * 0.1, 1, posZ);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  }
  return bladeGeometry(THREE, clutterLook.blades.perTuft, clutterLook.blades.width, 0.55, 0.7);
}

/**
 * Resolves the tints of config clutter.kinds for a look: a colour (hex, or '<surface>.a' / '.b' of the look's palette), or
 * [colour, factor (number or [r, g, b])].
 */
function tintPicker(THREE: typeof Three, look: ResolvedLook) {
  const pal = Object.fromEntries(surfacePalette(look).map((surface) => [surface.name, surface]));
  return (tint: string | number | (number | string | number[])[]) => {
    const [of, gain = 1] = (Array.isArray(tint) ? tint : [tint]) as [number | string, (number | number[])?];
    const [surface, side] = String(of).split('.');
    const rgb = channels(side ? pal[surface][side as 'a' | 'b'] : of as number).map((channel, index) => Math.min(255, Math.round(channel * (typeof gain === 'number' ? gain : gain[index]))) / 255);
    return new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  };
}

/**
 * Lit clutter material that shrinks each instance to nothing toward the ring edge (no popping) and sways with the wind.
 * Made once per renderer; kinds of one shape class (faceted, swaying, vertex colours) share a program.
 */
function clutterMaterial(ctx: RenderContext, name: string, sway: boolean | undefined, env: GroundUniforms, geo: Three.BufferGeometry) {
  const mat = ctx.materials[name as keyof typeof RENDER.materials.lit].clone();
  mat.color.set(swatch.white); // instance tints carry the colour
  mat.flatShading = name === 'rubble' && !geo.index; // hard shards stay faceted
  mat.vertexColors = !!geo.attributes.color;
  if (sway) mat.side = ctx.THREE.DoubleSide;
  const uniforms = (mat.userData.uniforms = { gEnv: env.gEnv, cWind: { value: new ctx.THREE.Vector2() } });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 gEnv;\nuniform vec2 cWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 cfPos = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        transformed *= 1.0 - smoothstep(${(clutterLook.radius * clutterLook.fade).toFixed(1)}, ${clutterLook.radius.toFixed(1)}, length(cfPos.xz - cameraPosition.xz));`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        ${sway ? `float cY = clamp(position.y, 0.0, 1.2);
        float cSw = 0.55 + 0.45 * sin(gEnv.w * 1.9 + mvPosition.x * 0.05 + mvPosition.z * 0.043);
        mvPosition.xz += cWind * cY * cY * cSw * length(instanceMatrix[1].xyz);` : ''}
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => `ash-clutter-v6-${sway ? 1 : 0}`;
  return mat;
}

/**
 * Step generator: instanced clutter in a square of cells around the camera, already grown around the player's start. Each cell
 * maps to a fixed slot (cell mod N), so moving only rewrites the slots whose cell changed; contents are a pure function of the
 * cell and the surface under each candidate. helpers: { hAt, sAt, look, env, rowAt } (rowAt: ploughed row angle at a point).
 */
export function* buildClutter(ctx: RenderContext, map: GameMap, { hAt, sAt, look, env, rowAt }: ClutterOptions) {
  const { THREE, materials } = ctx, share = ctx.quality.clutter;
  const group = new THREE.Group();
  group.name = 'clutter';
  if (!share) return { group, update() {}, dispose() {} };
  // density[kind][surface id] per cell at quality 1
  const density: Record<string, Float32Array> = {};
  SURFACE.forEach((name, id) => {
    const row: Record<string, number> = { ...(clutterLook.surfaces[name as keyof typeof clutterLook.surfaces] || {}) };
    if (look.weather === 'snow' && NATURAL.includes(id)) for (const [gain, speed] of Object.entries(clutterLook.snowWeather)) row[gain] = (row[gain] || 0) + speed * look.intensity;
    for (const [gain, speed] of Object.entries(row)) (density[gain] ||= new Float32Array(SURFACE.length))[id] = speed;
  });
  const tintOf = tintPicker(THREE, look);
  const count = Math.ceil((clutterLook.radius * 2) / clutterLook.cell), cells = count * count;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), kinds: Kind[] = [];
  for (const [kind, distance] of Object.entries(density)) {
    const def = clutterLook.kinds[kind as keyof typeof clutterLook.kinds], per = Math.ceil(Math.max(...distance) * share);
    const geo = kindGeometry(THREE, kind as keyof typeof clutterLook.kinds);
    const mat = materials.keep(`clutter-${kind}`, () => clutterMaterial(ctx, def.mat, ('sway' in def ? def.sway : undefined), env, geo));
    mat.userData.uniforms.cWind.value.set(look.wind[0] * clutterLook.wind, look.wind[1] * clutterLook.wind);
    const mesh = new THREE.InstancedMesh(geo, mat, per * cells);
    mesh.name = `clutter-${kind}`;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    for (let index = 0; index < per * cells; index++) mesh.setMatrixAt(index, zero);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(per * cells * 3).fill(1), 3);
    group.add(mesh);
    kinds.push({ def, mesh, per, d: distance, tints: def.tints.map(tintOf), seed: kind.length * 131 + kind.charCodeAt(0), grown: new Uint8Array(cells) });
    yield;
  }
  const slots = new Int32Array(cells * 2).fill(0x7fffffff); // the cell each slot holds, or will hold once refilled
  const stale: number[] = [], isStale = new Uint8Array(cells); // slots waiting for a refill, oldest first
  let homeX = NaN, homeY = NaN; // first cell of the square at the last look
  const matrix = new THREE.Matrix4(), qt = new THREE.Quaternion(), rotation = new THREE.Euler(), vector = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const { x0, y0, x1, y1 } = gridBounds(map.height);

  /** Grow one kind's instances in a slot's cell; true if the slot shows any. */
  function growKind(kind: Kind, slot: number, cx: number, cy: number) {
    let any = false;
    for (let index = 0; index < kind.per; index++) {
      const idx = slot * kind.per + index;
      const sample = (salt: number) => hash2(cx * 64 + index, cy, kind.seed + salt);
      const posX = (cx + sample(1)) * clutterLook.cell, posY = (cy + sample(2)) * clutterLook.cell;
      const s0 = posX > x0 && posY > y0 && posX < x1 && posY < y1 ? sAt(posX, posY) : -1;
      const keep = s0 >= 0 && sample(9) * kind.per < kind.d[s0] * share && !overlapsObstacle(map, posX, posY, clutterLook.clearance);
      if (!keep) { if (kind.grown[slot]) kind.mesh.setMatrixAt(idx, zero); continue; }
      const scale = lerp(kind.def.size[0], kind.def.size[1], sample(3) * sample(3));
      const yaw = kind.def.rows ? -rowAt(posX, posY) : sample(5) * Math.PI * 2;
      rotation.set((sample(4) - 0.5) * kind.def.tilt * 2, yaw, (sample(6) - 0.5) * kind.def.tilt * 2);
      matrix.compose(vector.set(posX, hAt(posX, posY) - scale * clutterLook.sink, posY), qt.setFromEuler(rotation), sc.set(scale, scale * kind.def.squash, scale * (kind.def.depth ?? 1)));
      kind.mesh.setMatrixAt(idx, matrix);
      kind.mesh.setColorAt(idx, col.copy(kind.tints[Math.floor(sample(7) * kind.tints.length)]).multiplyScalar(clutterLook.shade[0] + sample(8) * clutterLook.shade[1]));
      any = true;
    }
    return any;
  }

  /** Grow a slot for its current cell and queue just the changed instances for upload. */
  function refill(slot: number) {
    isStale[slot] = 0;
    for (const kind of kinds) {
      const had = kind.grown[slot], has = growKind(kind, slot, slots[slot * 2], slots[slot * 2 + 1]);
      kind.grown[slot] = has ? 1 : 0;
      if (!had && !has) continue; // still bare: nothing was written
      for (const [attr, size] of [[kind.mesh.instanceMatrix, 16], [kind.mesh.instanceColor!, 3]] as const) {
        attr.addUpdateRange(slot * kind.per * size, kind.per * size);
        attr.needsUpdate = true;
      }
    }
  }

  /** Give the square's slots the cells around (x, y); slots whose cell changed become stale. */
  function follow(posX: number, posY: number) {
    const c0x = Math.floor(posX / clutterLook.cell) - (count >> 1), c0y = Math.floor(posY / clutterLook.cell) - (count >> 1);
    if (c0x === homeX && c0y === homeY) return;
    homeX = c0x;
    homeY = c0y;
    for (let sy = 0; sy < count; sy++) for (let sx = 0; sx < count; sx++) {
      const cx = c0x + ((((sx - c0x) % count) + count) % count), cy = c0y + ((((sy - c0y) % count) + count) % count);
      const slot = sy * count + sx;
      if (slots[slot * 2] === cx && slots[slot * 2 + 1] === cy) continue;
      slots[slot * 2] = cx;
      slots[slot * 2 + 1] = cy;
      if (!isStale[slot]) stale.push(slot);
      isStale[slot] = 1;
    }
  }

  follow(...map.anchors.player);
  while (stale.length) {
    yield 1 - stale.length / cells;
    refill(stale.pop()!);
  }
  for (const kind of kinds) for (const attr of [kind.mesh.instanceMatrix, kind.mesh.instanceColor!]) attr.clearUpdateRanges(); // the first upload takes all
  return {
    group,
    /** Refill the cells that entered the ring around the camera, a few per frame (all at once when the camera jumped). */
    update(cam: Three.Vector3) {
      follow(cam.x, cam.z);
      if (!stale.length) return;
      for (const slot of stale.splice(0, stale.length > count * 3 ? stale.length : clutterLook.refill)) refill(slot);
    },
    dispose() {
      for (const kind of kinds) kind.mesh.dispose();
    },
  };
}
