// Ground clutter that follows the camera: pebbles, shards and scrap on ash and rock, grass tufts and flowers on grass, crop
// stubble along ploughed rows, clods on dirt, reeds in shallows, snow clumps on snow. What grows where comes from map.surface
// (RENDER.terrain.clutter.surfaces); tufts, reeds and stubble sway with the wind.
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RENDER, SURFACE, SURFACE_ID } from '../config/index.js';
import { lerp } from '../core/math.js';
import { hash2 } from '../core/noise.js';
import { overlapsObstacle } from '../sim/terrain.js';
import { channels, surfacePalette } from './look.js';
import { gridBounds } from '../core/valley.js';

const C = RENDER.terrain.clutter;
const NATURAL = ['ash', 'grass', 'dirt', 'field', 'sand', 'rock', 'mud', 'gravel'].map((k) => SURFACE_ID[k]);

/**
 * Grass-like blades: each a tapered, bending strip (two segments, three triangles) leaning out from the tuft centre. Normals
 * lean toward up so blades light like the ground they grow from; a colour attribute darkens roots and warms the tips.
 */
function bladeGeometry(THREE, n, w, spread, lean, seed = 4) {
  const B = C.blades;
  const pos = [], nrm = [], col = [], index = [];
  const v = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = hash2(i, 5, seed) * Math.PI, cx = (hash2(i, 3, seed) - 0.5) * spread, cz = (hash2(i, 4, seed) - 0.5) * spread;
    const h = 0.6 + hash2(i, 6, seed) * 0.4;
    const dx = Math.cos(a) * w, dz = Math.sin(a) * w;
    const lx = (hash2(i, 1, seed) - 0.5) * lean + cx * 0.6, lz = (hash2(i, 2, seed) - 0.5) * lean + cz * 0.6;
    fn.set(-dz, 0, dx).normalize();
    const base = pos.length / 3;
    // root pair, mid pair (bent half way), tip
    const pts = [[cx - dx, 0, cz - dz, 0], [cx + dx, 0, cz + dz, 0],
      [cx + lx * 0.35 - dx * 0.7, h * 0.55, cz + lz * 0.35 - dz * 0.7, 0.55], [cx + lx * 0.35 + dx * 0.7, h * 0.55, cz + lz * 0.35 + dz * 0.7, 0.55],
      [cx + lx, h, cz + lz, 1]];
    for (const [x, y, z, t] of pts) {
      pos.push(x, y, z);
      v.copy(fn).lerp(new THREE.Vector3(0, 1, 0), B.upNormal).normalize();
      nrm.push(v.x, v.y, v.z);
      const k = B.root + (1 - B.root) * t;
      col.push(k * (1 + B.tipWarm * t), k * (1 + B.tipWarm * 0.6 * t), k);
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
function stoneGeometry(THREE, seed) {
  const geo = new THREE.IcosahedronGeometry(0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.8 + 0.35 * hash2(Math.round(x * 40) + Math.round(z * 17), Math.round(y * 40), seed);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  const merged = mergeVertices(geo.deleteAttribute('normal').deleteAttribute('uv'));
  geo.dispose();
  merged.computeVertexNormals();
  return merged;
}

function kindGeometry(THREE, kind) {
  if (kind === 'pebble' || kind === 'clod') return stoneGeometry(THREE, kind === 'pebble' ? 3 : 5);
  if (kind === 'snowclump') return stoneGeometry(THREE, 7);
  if (kind === 'shard') return new THREE.TetrahedronGeometry(0.6, 0);
  if (kind === 'scrap') return new THREE.BoxGeometry(1, 1, 0.6).toNonIndexed();
  if (kind === 'reed') return bladeGeometry(THREE, 9, 0.035, 0.35, 0.4);
  if (kind === 'flower') {
    const g = bladeGeometry(THREE, 5, 0.04, 0.4, 0.6);
    const heads = [0, 1, 2].map((i) => {
      const h = new THREE.IcosahedronGeometry(0.07, 0).translate((hash2(i, 7, 4) - 0.5) * 0.4, 0.95, (hash2(i, 8, 4) - 0.5) * 0.4).deleteAttribute('uv');
      h.setAttribute('color', new THREE.Float32BufferAttribute(new Array(h.attributes.position.count * 3).fill(1.3), 3));
      return h;
    });
    const merged = mergeGeometries([g.toNonIndexed(), ...heads]);
    g.dispose();
    for (const h of heads) h.dispose();
    return merged;
  }
  if (kind === 'stubble') { // a short row of cut stalks along local x
    const pos = [];
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.32, z = (hash2(i, 9, 4) - 0.5) * 0.12;
      pos.push(x - 0.05, 0, z, x + 0.05, 0, z, x + (hash2(i, 10, 4) - 0.5) * 0.1, 1, z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  }
  return bladeGeometry(THREE, C.blades.perTuft, C.blades.width, 0.55, 0.7);
}

/**
 * Resolves the tints of config clutter.kinds for a look: a colour (hex, or '<surface>.a' / '.b' of the look's palette), or
 * [colour, factor (number or [r, g, b])].
 */
function tintPicker(THREE, look) {
  const pal = Object.fromEntries(surfacePalette(look).map((s) => [s.name, s]));
  return (tint) => {
    const [of, k = 1] = [].concat(tint);
    const [surface, side] = String(of).split('.');
    const rgb = channels(side ? pal[surface][side] : of).map((v, i) => Math.min(255, Math.round(v * (k[i] ?? k))) / 255);
    return new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace);
  };
}

/**
 * Lit clutter material that shrinks each instance to nothing toward the ring edge (no popping) and sways with the wind.
 * Made once per renderer; kinds of one shape class (faceted, swaying, vertex colours) share a program.
 */
function clutterMaterial(ctx, name, sway, env, geo) {
  const mat = ctx.materials[name].clone();
  mat.color.set(0xffffff); // instance tints carry the colour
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
        transformed *= 1.0 - smoothstep(${(C.radius * C.fade).toFixed(1)}, ${C.radius.toFixed(1)}, length(cfPos.xz - cameraPosition.xz));`)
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
export function* buildClutter(ctx, map, { hAt, sAt, look, env, rowAt }) {
  const { THREE, materials } = ctx, q = ctx.quality.clutter;
  const group = new THREE.Group();
  group.name = 'clutter';
  if (!q) return { group, update() {}, dispose() {} };
  // density[kind][surface id] per cell at quality 1
  const density = {};
  SURFACE.forEach((name, id) => {
    const row = { ...(C.surfaces[name] || {}) };
    if (look.weather === 'snow' && NATURAL.includes(id)) for (const [k, v] of Object.entries(C.snowWeather)) row[k] = (row[k] || 0) + v * look.intensity;
    for (const [k, v] of Object.entries(row)) (density[k] ||= new Float32Array(SURFACE.length))[id] = v;
  });
  const tintOf = tintPicker(THREE, look);
  const n = Math.ceil((C.radius * 2) / C.cell), cells = n * n;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), kinds = [];
  for (const [kind, d] of Object.entries(density)) {
    const def = C.kinds[kind], per = Math.ceil(Math.max(...d) * q);
    const geo = kindGeometry(THREE, kind);
    const mat = materials.keep(`clutter-${kind}`, () => clutterMaterial(ctx, def.mat, def.sway, env, geo));
    mat.userData.uniforms.cWind.value.set(look.wind[0] * C.wind, look.wind[1] * C.wind);
    const mesh = new THREE.InstancedMesh(geo, mat, per * cells);
    mesh.name = `clutter-${kind}`;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    for (let i = 0; i < per * cells; i++) mesh.setMatrixAt(i, zero);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(per * cells * 3).fill(1), 3);
    group.add(mesh);
    kinds.push({ def, mesh, per, d, tints: def.tints.map(tintOf), seed: kind.length * 131 + kind.charCodeAt(0), grown: new Uint8Array(cells) });
    yield;
  }
  const slots = new Int32Array(cells * 2).fill(0x7fffffff); // the cell each slot holds, or will hold once refilled
  const stale = [], isStale = new Uint8Array(cells); // slots waiting for a refill, oldest first
  let homeX = NaN, homeY = NaN; // first cell of the square at the last look
  const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const { x0, y0, x1, y1 } = gridBounds(map.height);

  /** Grow one kind's instances in a slot's cell; true if the slot shows any. */
  function growKind(K, slot, cx, cy) {
    let any = false;
    for (let i = 0; i < K.per; i++) {
      const idx = slot * K.per + i;
      const h = (k) => hash2(cx * 64 + i, cy, K.seed + k);
      const x = (cx + h(1)) * C.cell, y = (cy + h(2)) * C.cell;
      const s0 = x > x0 && y > y0 && x < x1 && y < y1 ? sAt(x, y) : -1;
      const keep = s0 >= 0 && h(9) * K.per < K.d[s0] * q && !overlapsObstacle(map, x, y, C.clearance);
      if (!keep) { if (K.grown[slot]) K.mesh.setMatrixAt(idx, zero); continue; }
      const s = lerp(K.def.size[0], K.def.size[1], h(3) * h(3));
      const yaw = K.def.rows ? -rowAt(x, y) : h(5) * Math.PI * 2;
      e.set((h(4) - 0.5) * K.def.tilt * 2, yaw, (h(6) - 0.5) * K.def.tilt * 2);
      m.compose(p.set(x, hAt(x, y) - s * C.sink, y), qt.setFromEuler(e), sc.set(s, s * K.def.squash, s * (K.def.depth ?? 1)));
      K.mesh.setMatrixAt(idx, m);
      K.mesh.setColorAt(idx, col.copy(K.tints[Math.floor(h(7) * K.tints.length)]).multiplyScalar(C.shade[0] + h(8) * C.shade[1]));
      any = true;
    }
    return any;
  }

  /** Grow a slot for its current cell and queue just the changed instances for upload. */
  function refill(slot) {
    isStale[slot] = 0;
    for (const K of kinds) {
      const had = K.grown[slot], has = growKind(K, slot, slots[slot * 2], slots[slot * 2 + 1]);
      K.grown[slot] = has ? 1 : 0;
      if (!had && !has) continue; // still bare: nothing was written
      for (const [attr, size] of [[K.mesh.instanceMatrix, 16], [K.mesh.instanceColor, 3]]) {
        attr.addUpdateRange(slot * K.per * size, K.per * size);
        attr.needsUpdate = true;
      }
    }
  }

  /** Give the square's slots the cells around (x, y); slots whose cell changed become stale. */
  function follow(x, y) {
    const c0x = Math.floor(x / C.cell) - (n >> 1), c0y = Math.floor(y / C.cell) - (n >> 1);
    if (c0x === homeX && c0y === homeY) return;
    homeX = c0x;
    homeY = c0y;
    for (let sy = 0; sy < n; sy++) for (let sx = 0; sx < n; sx++) {
      const cx = c0x + ((((sx - c0x) % n) + n) % n), cy = c0y + ((((sy - c0y) % n) + n) % n);
      const slot = sy * n + sx;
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
    refill(stale.pop());
  }
  for (const K of kinds) for (const attr of [K.mesh.instanceMatrix, K.mesh.instanceColor]) attr.clearUpdateRanges(); // the first upload takes all
  return {
    group,
    /** Refill the cells that entered the ring around the camera, a few per frame (all at once when the camera jumped). */
    update(cam) {
      follow(cam.x, cam.z);
      if (!stale.length) return;
      for (const slot of stale.splice(0, stale.length > n * 3 ? stale.length : C.refill)) refill(slot);
    },
    dispose() {
      for (const K of kinds) K.mesh.dispose();
    },
  };
}
