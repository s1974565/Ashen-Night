// Procedural prop geometry: writes transformed copies of the templates straight into growable typed arrays, one bucket per
// (chunk, kind). Each vertex carries the attributes shader.js expects. Pieces are given in a local frame set by begin():
// origin on the ground, +X = the prop's facing (sim rot), Y up.
import { PROPS } from '../../config/index.js';
import { Grow } from '../geometry.js';
import { BOARD_SPAN, CUT_PATTERNS, FACE_SPAN, GLOW_PATTERNS, GLOW_STEPS, HEIGHT_PARAM, PARAM_SPAN, PAT, SWAY_PATTERNS, SWAY_STEPS } from './patterns.js';
import { namedTemplate, unitTemplates } from './templates.js';
import { surfaceLayer } from './texarray.js';

/** Resolved surface table: sRGB bytes, roughness byte, metalness (7 bits), pattern name, glow intensity, texture layer. */
const SURF = Object.fromEntries(Object.entries(PROPS.surfaces).map(([name, [hex, rough, metal, pat, glow]]) => [name, {
  r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255, rough: Math.round(rough * 255), metal: Math.round(metal * 127),
  patName: pat, glow: glow ?? 0, layer: surfaceLayer(name),
}]));

/** Surface record by name (throws on a typo so missing looks are caught early). */
function surface(name) {
  const s = SURF[name];
  if (!s) throw new Error(`unknown prop surface ${name}`);
  return s;
}

/**
 * Vertex attributes of a prop geometry: name, bucket field, array type, item size, normalized
 * (D3D has no plain integers as floats: it would compile the shaders twice).
 */
export const ATTRIBUTES = [['position', 'pos', Float32Array, 3, false], ['normal', 'nrm', Int8Array, 4, true], ['aUv', 'uv', Float32Array, 2, false],
  ['color', 'col', Uint8Array, 4, true], ['aMat', 'mat', Uint16Array, 4, true]];

/** Growable arrays of one (chunk, kind) with first room for `room` vertices (an eighth of it for cutouts and light cones). */
function createBucket(kind, chunk, room) {
  const v = kind === 'lit' || kind === 'flat' ? room : Math.ceil(room / 8), bk = { kind, chunk, verts: 0, idx: new Grow(Uint32Array, v * 6) };
  for (const [, field, Type, size] of ATTRIBUTES) bk[field] = new Grow(Type, v * size);
  return bk;
}

/** Make room for a copy of template T. */
function reserve(bk, T) {
  for (const [, field, , size] of ATTRIBUTES) bk[field].ensure(T.count * size);
  bk.idx.ensure(T.idx.length);
}

/** Count a copy of T whose vertices were written behind the last one, and add its indices. */
function commit(bk, T) {
  const I = bk.idx, base = bk.verts, idx = T.idx;
  for (let i = 0; i < idx.length; i++) I.a[I.length + i] = idx[i] + base;
  I.length += idx.length;
  bk.verts += T.count;
  for (const [, field, , size] of ATTRIBUTES) bk[field].length = bk.verts * size;
}

/** Pattern param of a piece sy high (packed into aMat.z, see patterns.js). */
function patternParam(patName, sf, sy, o) {
  if (patName === 'billboard') return Math.min(BOARD_SPAN - 1, Math.round(sy)) + BOARD_SPAN * (o.style ?? 0);
  if (HEIGHT_PARAM.has(patName)) return Math.round(sy);
  if (GLOW_PATTERNS.has(patName)) return o.param ?? Math.round((o.glow ?? sf.glow) * GLOW_STEPS);
  if (SWAY_PATTERNS.has(patName)) return o.param ?? Math.round((o.sway ?? 0) * SWAY_STEPS);
  return o.param ?? Math.round(sy); // piece height: eave shade, streaks and the rounded top edge
}

/**
 * Collects pieces into buckets. `out` collects light candidates, halos, blinkers, sparks and cones in world space.
 * kinds: 'lit' (casts shadows), 'flat' (no shadow), 'cut' (alpha cutout), 'cone' (additive light volume, raw uv).
 * `room`: vertices to reserve per bucket (it grows as needed). `wideOf(chunk)`: the larger chunk that pieces without a shadow
 * go to (they are drawn once, so fewer and larger meshes are cheaper). buildTemplates must have run.
 */
export function createBuilder(ctx, room = 512, wideOf = (chunk) => chunk) {
  const { THREE } = ctx;
  const dark = !!ctx.env?.look?.B?.dark; // a land without people: not a lamp burns
  const U = unitTemplates(THREE);
  const buckets = new Map();
  const frame = new THREE.Matrix4(), frameRot = new THREE.Matrix4(), m = new THREE.Matrix4(), r = new THREE.Matrix4();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), d = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3();
  const crown = [0, 0, 0];
  let cur = { cast: true, chunk: '', wide: '', pid: 0 }, yaw = 0, rnd = 1;
  const next = () => { rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0; return rnd / 4294967296; };

  function bucket(kind) {
    const chunk = kind === 'flat' || kind === 'cone' ? cur.wide : cur.chunk, key = chunk + '|' + kind;
    let bk = buckets.get(key);
    if (!bk) buckets.set(key, (bk = createBucket(kind, chunk, room)));
    return bk;
  }

  /** Write one transformed template into its bucket. */
  function emit(sf, T, matrix, rot, sx, sy, sz, o) {
    const patName = o.pat ?? sf.patName, pat = PAT[patName], cast = o.cast ?? cur.cast;
    const kind = CUT_PATTERNS.has(patName) ? (cast ? 'cutc' : 'cut') : cast ? 'lit' : 'flat';
    const bk = bucket(kind), n = T.count, base = bk.verts;
    reserve(bk, T);
    const P = bk.pos.a, N = bk.nrm.a, UV = bk.uv.a, C = bk.col.a, M = bk.mat.a, me = matrix.elements, re = rot.elements;
    let cr = sf.r, cg = sf.g, cb = sf.b;
    if (o.tint !== undefined) { cr = (cr * ((o.tint >> 16) & 255)) / 255; cg = (cg * ((o.tint >> 8) & 255)) / 255; cb = (cb * (o.tint & 255)) / 255; }
    const seed = Math.round((o.seed ?? next()) * 255);
    const zParam = sf.layer * PARAM_SPAN + Math.max(0, Math.min(PARAM_SPAN - 1, patternParam(patName, sf, sy, o)));
    const radial = o.radial ? v.set(o.radial[0], o.radial[1], o.radial[2]).applyMatrix4(frame).toArray(crown) : null;
    const rk = o.radialK ?? 0.8;
    const rough = o.rough !== undefined ? Math.round(o.rough * 255) : sf.rough;
    const metal = o.metal !== undefined ? Math.round(o.metal * 127) : sf.metal;
    const rm = (rough << 8) | (o.paint ? 128 : 0) | metal;
    const ax = Math.max(sx, 1e-4), ay = Math.max(sy, 1e-4), az = Math.max(sz, 1e-4);
    const tp = T.pos, tn = T.nrm, tu = T.uv, mode = T.uvMode, wrapC = Math.PI * (ax + az) / 2;
    for (let i = 0; i < n; i++) {
      const px = tp[i * 3] * ax, py = tp[i * 3 + 1] * ay, pz = tp[i * 3 + 2] * az;
      const k = (base + i) * 3;
      P[k] = me[0] * px + me[4] * py + me[8] * pz + me[12];
      P[k + 1] = me[1] * px + me[5] * py + me[9] * pz + me[13];
      P[k + 2] = me[2] * px + me[6] * py + me[10] * pz + me[14];
      let nx = tn[i * 3] / ax, ny = tn[i * 3 + 1] / ay, nz = tn[i * 3 + 2] / az;
      const nn = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nn > 1e-9) { nx /= nn; ny /= nn; nz /= nn; } else { nx = 0; ny = 1; nz = 0; } // never a zero normal (NaN in the shader)
      const j = (base + i) * 4;
      let wx = re[0] * nx + re[4] * ny + re[8] * nz, wy = re[1] * nx + re[5] * ny + re[9] * nz, wz = re[2] * nx + re[6] * ny + re[10] * nz;
      if (radial) { // foliage: normals bent out of the crown centre for soft, volumetric light
        let rx = P[k] - radial[0], ry = P[k + 1] - radial[1], rz = P[k + 2] - radial[2];
        const rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
        rx = rx / rl * rk + wx * (1 - rk); ry = ry / rl * rk + wy * (1 - rk); rz = rz / rl * rk + wz * (1 - rk);
        const l2 = Math.sqrt(rx * rx + ry * ry + rz * rz);
        if (l2 > 1e-6) { wx = rx / l2; wy = ry / l2; wz = rz / l2; }
      }
      N[j] = Math.round(wx * 127);
      N[j + 1] = Math.round(wy * 127);
      N[j + 2] = Math.round(wz * 127);
      let u = 0, w = 0, half = 0;
      if (mode === 'planar' || mode === 'solid') {
        if (Math.abs(ny) > 0.7) { u = px; w = pz; half = ax / 2; } else {
          const l = 1 / Math.sqrt(nz * nz + nx * nx), ux = nz * l, uz = -nx * l;
          const vx = ny * uz, vy = nz * ux - nx * uz, vz = -ny * ux;
          u = px * ux + pz * uz;
          w = px * vx + (py + ay / 2) * vy + pz * vz;
          half = 0.5 * (Math.abs(ux) * ax + Math.abs(uz) * az);
        }
        if (mode === 'solid') half = 0; // modelled at real size: no unit-box face edges
      } else if (mode === 'wrap') {
        u = (tu[i * 2] - 0.5) * wrapC; w = tu[i * 2 + 1] * ay; // half stays 0: no face edges around a cylinder
      } else if (mode === 'raw') { u = tu[i * 2]; w = tu[i * 2 + 1]; }
      UV[(base + i) * 2] = u;
      UV[(base + i) * 2 + 1] = w;
      C[j] = cr; C[j + 1] = cg; C[j + 2] = cb; C[j + 3] = seed;
      M[j] = cur.pid; M[j + 1] = pat * FACE_SPAN + Math.min(FACE_SPAN - 1, Math.round(half)); M[j + 2] = zParam; M[j + 3] = rm;
    }
    commit(bk, T);
  }

  /** Additive light-volume copy of a template (position, normal, raw uv only). */
  function emitCone(T, matrix, rot, sx, sy, sz) {
    const bk = bucket('cone'), n = T.count, b0 = bk.verts, me = matrix.elements, re = rot.elements;
    reserve(bk, T);
    for (let i = 0; i < n; i++) {
      const px = T.pos[i * 3] * sx, py = T.pos[i * 3 + 1] * sy, pz = T.pos[i * 3 + 2] * sz, k = (b0 + i) * 3, j = (b0 + i) * 4;
      bk.pos.a[k] = me[0] * px + me[4] * py + me[8] * pz + me[12];
      bk.pos.a[k + 1] = me[1] * px + me[5] * py + me[9] * pz + me[13];
      bk.pos.a[k + 2] = me[2] * px + me[6] * py + me[10] * pz + me[14];
      const rx = T.nrm[i * 3], ry = T.nrm[i * 3 + 1], rz = T.nrm[i * 3 + 2];
      bk.nrm.a[j] = Math.round((re[0] * rx + re[4] * ry + re[8] * rz) * 127);
      bk.nrm.a[j + 1] = Math.round((re[1] * rx + re[5] * ry + re[9] * rz) * 127);
      bk.nrm.a[j + 2] = Math.round((re[2] * rx + re[6] * ry + re[10] * rz) * 127);
      bk.uv.a[(b0 + i) * 2] = T.uv[i * 2];
      bk.uv.a[(b0 + i) * 2 + 1] = T.uv[i * 2 + 1];
      bk.col.a.fill(255, j, j + 4);
    }
    api.out.cones.push({ pid: cur.pid, chunk: cur.wide, from: b0, count: n });
    commit(bk, T);
  }

  /** Set matrix m and rotation r to `turn` (a quaternion) at local (x, y, z) in the current frame. */
  function pose(x, y, z, turn) {
    m.compose(v.set(x, y, z), turn, ONE).premultiply(frame);
    r.compose(ZERO, turn, ONE).premultiply(frameRot);
  }

  /** Pose at the middle of a and b with +Y from a to b; returns their distance, 0 when too short to have a direction. */
  function poseBetween(ax, ay, az, bx, by, bz) {
    d.set(bx - ax, by - ay, bz - az);
    const len = d.length();
    if (len < 1e-3) return 0;
    pose((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, q.setFromUnitVectors(UP, d.multiplyScalar(1 / len)));
    return len;
  }

  const api = {
    U,
    ctx,
    /** Cached custom template: make(THREE) -> BufferGeometry, built once per key. */
    template: (key, make, mode = 'solid') => namedTemplate(THREE, key, make, mode),
    /** Stone templates for the current quality. */
    get rocks() { return ctx.quality?.name === 'low' ? U.rocksLow : U.rocks; },
    /** Small stone chips (rubble, scree, debris): always the light templates. */
    get chips() { return U.rocksLow; },
    out: { lights: [], halos: [], blinks: [], sparks: [], smokes: [], steams: [], spinners: [], cones: [] },
    /** Set the local frame: ground point (x, y, z) in three.js space and yaw rotY. opts {cast, chunk, pid, seed}. */
    begin(x, y, z, rotY = 0, opts = {}) {
      frame.makeRotationY(rotY).setPosition(x, y, z);
      frameRot.makeRotationY(rotY);
      yaw = rotY;
      const chunk = opts.chunk ?? '';
      cur = { cast: opts.cast ?? true, chunk, wide: wideOf(chunk), pid: opts.pid ?? 0 };
      rnd = ((opts.seed ?? 1) * 2654435761) >>> 0;
      return api;
    },
    /** Run fn in a sub-frame offset by (x, y, z) and turned by ry inside the current frame. */
    sub(x, y, z, ry, fn) {
      const f0 = frame.clone(), r0 = frameRot.clone(), y0 = yaw;
      frame.multiply(m.makeRotationY(ry).setPosition(x, y, z));
      frameRot.multiply(m.makeRotationY(ry));
      yaw += ry;
      try { fn(); } finally { frame.copy(f0); frameRot.copy(r0); yaw = y0; }
    },
    /** Run fn in a sub-frame where everything is k times as large (lamps, halos and lights keep their size). */
    scaled(k, fn) {
      const f0 = frame.clone();
      frame.multiply(m.makeScale(k, k, k));
      try { fn(); } finally { frame.copy(f0); }
    },
    /** Run fn with what it adds in object slot `pid`. */
    as(pid, fn) {
      const own = cur.pid;
      cur.pid = pid;
      try { fn(); } finally { cur.pid = own; }
    },
    /** Deterministic 0..1 random from the current object's seed. */
    rand: next,
    /**
     * Template scaled to (sx, sy, sz), centred at local (x, y, z). o {rx, ry, rz, tint, cast, seed, param, paint, glow, sway, pat,
     * style, radial: local [x, y, z] that normals bend away from (foliage), radialK: how far (0..1)}.
     */
    add(name, T, x, y, z, sx, sy, sz, o = {}) {
      e.set(o.rx || 0, o.ry || 0, o.rz || 0);
      pose(x, y, z, q.setFromEuler(e));
      emit(surface(name), T, m, r, sx, sy, sz, o);
    },
    /** Box whose bottom face sits at local height y0 (no bottom face unless o.closed). */
    box(name, x, y0, z, sx, sy, sz, o) { api.add(name, o?.closed ? U.box : U.block, x, y0 + sy / 2, z, sx, sy, sz, o); },
    /** Upright cylinder of radius rad from y0 up by h. */
    cyl(name, x, y0, z, rad, h, o) { api.add(name, rad < 4 ? U.cyl8 : U.cyl, x, y0 + h / 2, z, rad * 2, h, rad * 2, o); },
    /** Thin member of thickness t between two local points (box section unless o.geo). */
    beam(name, ax, ay, az, bx, by, bz, t, o = {}) {
      const len = poseBetween(ax, ay, az, bx, by, bz);
      if (len) emit(surface(name), o.geo || U.box, m, r, t, len, o.depth ?? t, o);
    },
    /** Local point -> world [x, y, z] (three.js space). */
    toWorld(x, y, z) { const p = v.set(x, y, z).applyMatrix4(frame); return [p.x, p.y, p.z]; },
    /** Light candidate for the pooled point lights. */
    light(x, y, z, color, intensity = 1, distance = 1, flicker = false) {
      if (dark) return;
      const [wx, wy, wz] = api.toWorld(x, y, z);
      api.out.lights.push({ x: wx, y: wy, z: wz, color, intensity, distance, flicker, pid: cur.pid });
    },
    /** Soft glow sprite. */
    halo(x, y, z, size, color, alpha = 0.7) {
      if (dark) return;
      const [wx, wy, wz] = api.toWorld(x, y, z);
      api.out.halos.push({ x: wx, y: wy, z: wz, size, color, alpha, pid: cur.pid });
    },
    /** Warm bulb with a halo and (unless o.light === false) a light candidate. */
    lamp(x, y, z, size, o = {}) {
      api.add(o.surf ?? 'lamp', U.ball6, x, y, z, size, size * 0.7, size, { cast: false, tint: dark ? 0x14110e : o.tint });
      const color = o.color ?? PROPS.lamp.color;
      api.halo(x, y, z, size * (o.haloScale ?? 5), color, o.haloAlpha ?? 0.6);
      if (o.light !== false) api.light(x, y, z, color, o.intensity ?? 1, o.distance ?? 1);
    },
    /** Red aviation light that blinks in sync with every other one. */
    blink(x, y, z, size) {
      if (dark) return;
      api.add('beacon', U.ball6, x, y, z, size, size, size, { cast: false });
      const [wx, wy, wz] = api.toWorld(x, y, z);
      api.out.blinks.push({ x: wx, y: wy, z: wz, size: size * 9, color: PROPS.blink.color, alpha: 0.8, pid: cur.pid });
    },
    /** Additive dusty light cone hanging straight down from (x, top, z), radius rad at the ground. */
    cone(x, top, z, rad) { api.coneTo(x, top, z, x, 0, z, rad); },
    /** Light cones are skipped on qualities that turn them off (additive overdraw). */
    get cones() { return PROPS.quality[ctx.quality?.name]?.cones !== false; },
    /** Additive light cone from apex (ax, ay, az) to the centre of its base (bx, by, bz), base radius rad. */
    coneTo(ax, ay, az, bx, by, bz, rad) {
      if (!api.cones || dark) return;
      const len = poseBetween(bx, by, bz, ax, ay, az);
      if (len) emitCone(U.lightCone, m, r, rad * 2, len, rad * 2);
    },
    /** Steady smoke plume source (stacks, flares); rate 0..1. */
    smoke(x, y, z, spread, rate = 1, fire = 0) {
      const [wx, wy, wz] = api.toWorld(x, y, z);
      api.out.smokes.push({ x: wx, y: wy, z: wz, h: 0, spread, smoke: rate, fire, pid: cur.pid });
    },
    /** Steam that rises as long as the power station runs. */
    steam(x, y, z, spread, rate = 1) {
      const [wx, wy, wz] = api.toWorld(x, y, z);
      api.out.steams.push({ x: wx, y: wy, z: wz, h: 0, spread, rate, pid: cur.pid });
    },
    /** Part that spins about its local X axis (rotors): fn(b) models it around its hub; speed in rad/s. */
    spinner(x, y, z, speed, fn) {
      const [wx, wy, wz] = api.toWorld(x, y, z);
      api.out.spinners.push({ x: wx, y: wy, z: wz, yaw, speed, fn, pid: cur.pid, chunk: cur.chunk });
    },
    /** Spark burst source (pylon insulators, broken wires). */
    spark(x, y, z) { const [wx, wy, wz] = api.toWorld(x, y, z); api.out.sparks.push({ x: wx, y: wy, z: wz, pid: cur.pid }); },
    /** Hand every filled bucket {kind, verts, pos, nrm, uv, col, mat, idx} to fn and empty it, keeping its memory for the next model. */
    drain(fn) {
      for (const bk of buckets.values()) {
        if (!bk.verts) continue;
        fn(bk);
        bk.verts = bk.idx.length = 0;
        for (const [, field] of ATTRIBUTES) bk[field].length = 0;
      }
    },
    /** Finished BufferGeometries [{kind, chunk, geometry}] (buckets are emptied). */
    *buildGeometries() {
      const outList = [], bounds = new THREE.Box3();
      for (const bk of buckets.values()) {
        const g = new THREE.BufferGeometry();
        for (const [name, field, , size, normalized] of ATTRIBUTES) {
          g.setAttribute(name, new THREE.BufferAttribute(bk[field].trimmed(), size, normalized));
          yield;
        }
        if (bk.kind === 'cone') g.setAttribute('uv', g.attributes.aUv);
        g.setIndex(new THREE.BufferAttribute(bk.idx.trimmed(), 1));
        // looser than computeBoundingSphere, but one pass
        g.boundingSphere = bounds.setFromArray(g.attributes.position.array).getBoundingSphere(new THREE.Sphere());
        yield;
        outList.push({ kind: bk.kind, chunk: bk.chunk, geometry: g });
      }
      buckets.clear();
      return outList;
    },
  };
  return api;
}

/**
 * Meshes for builder geometries: 'lit'/'flat' use the prop material, 'cut'/'cutc' (casting) its cutout twin with the cutout
 * shadow depth, 'cone' the additive lamp cone.
 */
export function meshesFrom(ctx, shading, list) {
  return list.map(({ kind, chunk, geometry }) => {
    const cut = kind === 'cut' || kind === 'cutc';
    const mat = kind === 'cone' ? ctx.materials.lampCone : cut ? shading.cut : shading.lit;
    const mesh = new ctx.THREE.Mesh(geometry, mat);
    if (kind !== 'cone') mesh.customDepthMaterial = cut ? shading.depthCut : shading.depth;
    mesh.castShadow = kind === 'lit' || kind === 'cutc';
    mesh.receiveShadow = kind !== 'cone';
    mesh.matrixAutoUpdate = false;
    mesh.name = `props:${chunk}:${kind}`;
    return mesh;
  });
}
