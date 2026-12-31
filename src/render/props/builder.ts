import * as swatch from '../../theme/materials.ts';
import type * as Three from 'three';
import type { RenderContext } from '../types.ts';
import type { Template, MakeTemplate } from './templates.ts';
import type { LightCandidate, Emitter, FlashPoint, Halo, Cone, Spinner, Steam } from './lights.ts';
import type { Shading } from './shader.ts';
// Procedural prop geometry: writes transformed copies of the templates straight into growable typed arrays, one bucket per
// (chunk, kind). Each vertex carries the attributes shader.ts expects. Pieces are given in a local frame set by begin():
// origin on the ground, +X = the prop's facing (sim rot), Y up.
import { PROPS } from '../../config/index.ts';
import { Grow } from '../geometry.ts';
import { BOARD_SPAN, CUT_PATTERNS, FACE_SPAN, GLOW_PATTERNS, GLOW_STEPS, HEIGHT_PARAM, PARAM_SPAN, PAT, SWAY_PATTERNS, SWAY_STEPS } from './patterns.ts';
import { namedTemplate, unitTemplates } from './templates.ts';

export interface Builder extends ReturnType<typeof createBuilder> { height?: number }
export type BuildPieces = (builder: Builder) => void;
type BucketKind = 'lit' | 'flat' | 'cut' | 'cutc' | 'cone';
export type Bucket = Record<(typeof ATTRIBUTES)[number][1], Grow> & { kind: BucketKind; chunk: string; verts: number; idx: Grow<Uint32Array> };
export interface PropGeometry { kind: BucketKind; chunk: string; geometry: Three.BufferGeometry }
interface BeginOptions { pid?: number; seed?: number; chunk?: string; cast?: boolean }
export interface PieceOptions {
  rx?: number; ry?: number; rz?: number; tint?: number; cast?: boolean; closed?: boolean; seed?: number;
  param?: number; paint?: boolean; glow?: number; sway?: number; pat?: string; style?: number; radial?: readonly number[];
  radialK?: number; rough?: number; metal?: number; geo?: Template; depth?: number;
}
interface LampOptions {
  surf?: string; tint?: number; color?: number; haloScale?: number; haloAlpha?: number;
  light?: boolean; intensity?: number; distance?: number;
}
interface StaticLamp extends LightCandidate { color: number; intensity: number; distance: number; flicker: boolean }
export interface PropOutputs {
  lights: StaticLamp[]; halos: Halo[]; blinks: Halo[]; sparks: FlashPoint[]; smokes: Emitter[]; steams: Steam[]; spinners: Spinner[]; cones: Cone[];
}
type Surface = (typeof SURF)[string];

/** Prop texture arrays reserve layer zero for untextured surfaces. */
function surfaceLayer(name: string) {
  const { layers } = PROPS.textures;
  const surfaces: Record<string, string> = PROPS.textures.surfaces;
  const texture = surfaces[name];
  return texture ? layers.indexOf(texture) + 1 : 0;
}

/** Resolved surface table: sRGB bytes, roughness byte, metalness (7 bits), pattern name, glow intensity, texture layer. */
const SURF = Object.fromEntries(Object.entries(PROPS.surfaces).map(([name, [hex, rough, metal, pat, glow]]) => [name, {
  r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255, rough: Math.round(rough * 255), metal: Math.round(metal * 127),
  patName: pat, glow: glow ?? 0, layer: surfaceLayer(name),
}]));

/** Surface record by name (throws on a typo so missing looks are caught early). */
function surface(name: string) {
  const finish = SURF[name];
  if (!finish) throw new Error(`unknown prop surface ${name}`);
  return finish;
}

/**
 * Vertex attributes of a prop geometry: name, bucket field, array type, item size, normalized
 * (D3D has no plain integers as floats: it would compile the shaders twice).
 */
export const ATTRIBUTES = [['position', 'pos', Float32Array, 3, false], ['normal', 'nrm', Int8Array, 4, true], ['aUv', 'uv', Float32Array, 2, false],
  ['color', 'col', Uint8Array, 4, true], ['aMat', 'mat', Uint16Array, 4, true]] as const;

/** Growable arrays of one (chunk, kind) with first room for `room` vertices (an eighth of it for cutouts and light cones). */
function createBucket(kind: BucketKind, chunk: string, room: number) {
  const shaded = kind === 'lit' || kind === 'flat' ? room : Math.ceil(room / 8), bk = { kind, chunk, verts: 0, idx: new Grow(Uint32Array, shaded * 6) } as Bucket;
  for (const [, field, Type, size] of ATTRIBUTES) bk[field] = new Grow<Three.TypedArray>(Type, shaded * size);
  return bk;
}

/** Make room for a copy of template T. */
function reserve(bk: Bucket, template: Template) {
  for (const [, field, , size] of ATTRIBUTES) bk[field].ensure(template.count * size);
  bk.idx.ensure(template.idx.length);
}

/** Count a copy of T whose vertices were written behind the last one, and add its indices. */
function commit(bk: Bucket, template: Template) {
  const indices = bk.idx, base = bk.verts, idx = template.idx;
  for (let index = 0; index < idx.length; index++) indices.a[indices.length + index] = idx[index] + base;
  indices.length += idx.length;
  bk.verts += template.count;
  for (const [, field, , size] of ATTRIBUTES) bk[field].length = bk.verts * size;
}

/** Pattern param of a piece sy high (packed into aMat.z, see patterns.ts). */
function patternParam(patName: string, sf: Surface, sy: number, options: PieceOptions) {
  if (patName === 'billboard') return Math.min(BOARD_SPAN - 1, Math.round(sy)) + BOARD_SPAN * (options.style ?? 0);
  if (HEIGHT_PARAM.has(patName)) return Math.round(sy);
  if (GLOW_PATTERNS.has(patName)) return options.param ?? Math.round((options.glow ?? sf.glow) * GLOW_STEPS);
  if (SWAY_PATTERNS.has(patName)) return options.param ?? Math.round((options.sway ?? 0) * SWAY_STEPS);
  return options.param ?? Math.round(sy); // piece height: eave shade, streaks and the rounded top edge
}

/**
 * Collects pieces into buckets. `out` collects light candidates, halos, blinkers, sparks and cones in world space.
 * kinds: 'lit' (casts shadows), 'flat' (no shadow), 'cut' (alpha cutout), 'cone' (additive light volume, raw uv).
 * `room`: vertices to reserve per bucket (it grows as needed). `wideOf(chunk)`: the larger chunk that pieces without a shadow
 * go to (they are drawn once, so fewer and larger meshes are cheaper). buildTemplates must have run.
 */
export function createBuilder(ctx: RenderContext, room = 512, wideOf = (chunk: string) => chunk) {
  const { THREE } = ctx;
  const dark = !!ctx.env?.look?.B?.dark; // a land without people: not a lamp burns
  const templates = unitTemplates(THREE);
  const buckets = new Map<string, Bucket>();
  const frame = new THREE.Matrix4(), frameRot = new THREE.Matrix4(), transform = new THREE.Matrix4(), rotation = new THREE.Matrix4();
  const localRotation = new THREE.Quaternion(), angles = new THREE.Euler(), vector = new THREE.Vector3(), localVector = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3();
  const crown = [0, 0, 0];
  let cur = { cast: true, chunk: '', wide: '', pid: 0 }, yaw = 0, rnd = 1;
  const next = () => { rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0; return rnd / 4294967296; };

  function bucket(kind: BucketKind) {
    const chunk = kind === 'flat' || kind === 'cone' ? cur.wide : cur.chunk, key = chunk + '|' + kind;
    let bk = buckets.get(key);
    if (!bk) buckets.set(key, (bk = createBucket(kind, chunk, room)));
    return bk;
  }

  /** Write one transformed template into its bucket. */
  function emit(sf: Surface, template: Template, matrix: Three.Matrix4, rot: Three.Matrix4, sx: number, sy: number, sz: number, options: PieceOptions) {
    const patName = options.pat ?? sf.patName, pat = PAT[patName], cast = options.cast ?? cur.cast;
    const kind = CUT_PATTERNS.has(patName) ? (cast ? 'cutc' : 'cut') : cast ? 'lit' : 'flat';
    const bk = bucket(kind), count = template.count, base = bk.verts;
    reserve(bk, template);
    const positions = bk.pos.a, normals = bk.nrm.a, UV = bk.uv.a, colors = bk.col.a, materials = bk.mat.a, me = matrix.elements, re = rot.elements;
    let cr = sf.r, cg = sf.g, cb = sf.b;
    if (options.tint !== undefined) { cr = (cr * ((options.tint >> 16) & 255)) / 255; cg = (cg * ((options.tint >> 8) & 255)) / 255; cb = (cb * (options.tint & 255)) / 255; }
    const seed = Math.round((options.seed ?? next()) * 255);
    const zParam = sf.layer * PARAM_SPAN + Math.max(0, Math.min(PARAM_SPAN - 1, patternParam(patName, sf, sy, options)));
    const radial = options.radial ? vector.set(options.radial[0], options.radial[1], options.radial[2]).applyMatrix4(frame).toArray(crown) : null;
    const rk = options.radialK ?? 0.8;
    const rough = options.rough !== undefined ? Math.round(options.rough * 255) : sf.rough;
    const metal = options.metal !== undefined ? Math.round(options.metal * 127) : sf.metal;
    const rm = (rough << 8) | (options.paint ? 128 : 0) | metal;
    const ax = Math.max(sx, 1e-4), ay = Math.max(sy, 1e-4), az = Math.max(sz, 1e-4);
    const tp = template.pos, tn = template.nrm, tu = template.uv, mode = template.uvMode, wrapC = Math.PI * (ax + az) / 2;
    for (let index = 0; index < count; index++) {
      const px = tp[index * 3] * ax, py = tp[index * 3 + 1] * ay, pz = tp[index * 3 + 2] * az;
      const offset = (base + index) * 3;
      positions[offset] = me[0] * px + me[4] * py + me[8] * pz + me[12];
      positions[offset + 1] = me[1] * px + me[5] * py + me[9] * pz + me[13];
      positions[offset + 2] = me[2] * px + me[6] * py + me[10] * pz + me[14];
      let nx = tn[index * 3] / ax, ny = tn[index * 3 + 1] / ay, nz = tn[index * 3 + 2] / az;
      const nn = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nn > 1e-9) { nx /= nn; ny /= nn; nz /= nn; } else { nx = 0; ny = 1; nz = 0; } // never a zero normal (NaN in the shader)
      const step = (base + index) * 4;
      let wx = re[0] * nx + re[4] * ny + re[8] * nz, wy = re[1] * nx + re[5] * ny + re[9] * nz, wz = re[2] * nx + re[6] * ny + re[10] * nz;
      if (radial) { // foliage: normals bent out of the crown centre for soft, volumetric light
        let rx = positions[offset] - radial[0], ry = positions[offset + 1] - radial[1], rz = positions[offset + 2] - radial[2];
        const rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
        rx = rx / rl * rk + wx * (1 - rk); ry = ry / rl * rk + wy * (1 - rk); rz = rz / rl * rk + wz * (1 - rk);
        const l2 = Math.sqrt(rx * rx + ry * ry + rz * rz);
        if (l2 > 1e-6) { wx = rx / l2; wy = ry / l2; wz = rz / l2; }
      }
      normals[step] = Math.round(wx * 127);
      normals[step + 1] = Math.round(wy * 127);
      normals[step + 2] = Math.round(wz * 127);
      let along = 0, width = 0, half = 0;
      if (mode === 'planar' || mode === 'solid') {
        if (Math.abs(ny) > 0.7) { along = px; width = pz; half = ax / 2; } else {
          const inverseLength = 1 / Math.sqrt(nz * nz + nx * nx), ux = nz * inverseLength, uz = -nx * inverseLength;
          const vx = ny * uz, vy = nz * ux - nx * uz, vz = -ny * ux;
          along = px * ux + pz * uz;
          width = px * vx + (py + ay / 2) * vy + pz * vz;
          half = 0.5 * (Math.abs(ux) * ax + Math.abs(uz) * az);
        }
        if (mode === 'solid') half = 0; // modelled at real size: no unit-box face edges
      } else if (mode === 'wrap') {
        along = (tu[index * 2] - 0.5) * wrapC; width = tu[index * 2 + 1] * ay; // half stays 0: no face edges around a cylinder
      } else if (mode === 'raw') { along = tu[index * 2]; width = tu[index * 2 + 1]; }
      UV[(base + index) * 2] = along;
      UV[(base + index) * 2 + 1] = width;
      colors[step] = cr; colors[step + 1] = cg; colors[step + 2] = cb; colors[step + 3] = seed;
      materials[step] = cur.pid; materials[step + 1] = pat * FACE_SPAN + Math.min(FACE_SPAN - 1, Math.round(half)); materials[step + 2] = zParam; materials[step + 3] = rm;
    }
    commit(bk, template);
  }

  /** Additive light-volume copy of a template (position, normal, raw uv only). */
  const coneColor = new THREE.Color();
  function emitCone(template: Template, matrix: Three.Matrix4, rot: Three.Matrix4, sx: number, sy: number, sz: number, color: number) {
    const bk = bucket('cone'), count = template.count, b0 = bk.verts, me = matrix.elements, re = rot.elements;
    const { r, g, b } = coneColor.setHex(color);
    reserve(bk, template);
    for (let index = 0; index < count; index++) {
      const px = template.pos[index * 3] * sx, py = template.pos[index * 3 + 1] * sy, pz = template.pos[index * 3 + 2] * sz, offset = (b0 + index) * 3, step = (b0 + index) * 4;
      bk.pos.a[offset] = me[0] * px + me[4] * py + me[8] * pz + me[12];
      bk.pos.a[offset + 1] = me[1] * px + me[5] * py + me[9] * pz + me[13];
      bk.pos.a[offset + 2] = me[2] * px + me[6] * py + me[10] * pz + me[14];
      const rx = template.nrm[index * 3], ry = template.nrm[index * 3 + 1], rz = template.nrm[index * 3 + 2];
      bk.nrm.a[step] = Math.round((re[0] * rx + re[4] * ry + re[8] * rz) * 127);
      bk.nrm.a[step + 1] = Math.round((re[1] * rx + re[5] * ry + re[9] * rz) * 127);
      bk.nrm.a[step + 2] = Math.round((re[2] * rx + re[6] * ry + re[10] * rz) * 127);
      bk.uv.a[(b0 + index) * 2] = template.uv[index * 2];
      bk.uv.a[(b0 + index) * 2 + 1] = template.uv[index * 2 + 1];
      bk.col.a[step] = Math.round(r * 255);
      bk.col.a[step + 1] = Math.round(g * 255);
      bk.col.a[step + 2] = Math.round(b * 255);
      bk.col.a[step + 3] = 255;
    }
    api.out.cones.push({ pid: cur.pid, chunk: cur.wide, from: b0, count });
    commit(bk, template);
  }

  /** Set matrix m and rotation r to `turn` (a quaternion) at local (x, y, z) in the current frame. */
  function pose(posX: number, posY: number, posZ: number, turn: Three.Quaternion) {
    transform.compose(vector.set(posX, posY, posZ), turn, ONE).premultiply(frame);
    rotation.compose(ZERO, turn, ONE).premultiply(frameRot);
  }

  /** Pose at the middle of a and b with +Y from a to b; returns their distance, 0 when too short to have a direction. */
  function poseBetween(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    localVector.set(bx - ax, by - ay, bz - az);
    const len = localVector.length();
    if (len < 1e-3) return 0;
    pose((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, localRotation.setFromUnitVectors(UP, localVector.multiplyScalar(1 / len)));
    return len;
  }

  const out: PropOutputs = { lights: [], halos: [], blinks: [], sparks: [], smokes: [], steams: [], spinners: [], cones: [] };
  const api = {
    U: templates,
    ctx,
    /** Cached custom template: make(THREE) -> BufferGeometry, built once per key. */
    template: (key: string, make: MakeTemplate, mode = 'solid') => namedTemplate(THREE, key, make, mode),
    /** Stone templates for the current quality. */
    get rocks() { return ctx.quality?.name === 'low' ? templates.rocksLow : templates.rocks; },
    /** Small stone chips (rubble, scree, debris): always the light templates. */
    get chips() { return templates.rocksLow; },
    out,
    /** Set the local frame: ground point (x, y, z) in three.js space and yaw rotY. opts {cast, chunk, pid, seed}. */
    begin(posX: number, posY: number, posZ: number, rotY = 0, opts: BeginOptions = {}) {
      frame.makeRotationY(rotY).setPosition(posX, posY, posZ);
      frameRot.makeRotationY(rotY);
      yaw = rotY;
      const chunk = opts.chunk ?? '';
      cur = { cast: opts.cast ?? true, chunk, wide: wideOf(chunk), pid: opts.pid ?? 0 };
      rnd = ((opts.seed ?? 1) * 2654435761) >>> 0;
      return api;
    },
    /** Run fn in a sub-frame offset by (x, y, z) and turned by ry inside the current frame. */
    sub(posX: number, posY: number, posZ: number, ry: number, fn: () => void) {
      const f0 = frame.clone(), r0 = frameRot.clone(), y0 = yaw;
      frame.multiply(transform.makeRotationY(ry).setPosition(posX, posY, posZ));
      frameRot.multiply(transform.makeRotationY(ry));
      yaw += ry;
      try { fn(); } finally { frame.copy(f0); frameRot.copy(r0); yaw = y0; }
    },
    /** Run fn in a sub-frame where everything is k times as large (lamps, halos and lights keep their size). */
    scaled(factor: number, fn: () => void) {
      const f0 = frame.clone();
      frame.multiply(transform.makeScale(factor, factor, factor));
      try { fn(); } finally { frame.copy(f0); }
    },
    /** Run fn with what it adds in object slot `pid`. */
    as(pid: number, fn: () => void) {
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
    add(name: string, template: Template, posX: number, posY: number, posZ: number, sx: number, sy: number, sz: number, options: PieceOptions = {}) {
      angles.set(options.rx || 0, options.ry || 0, options.rz || 0);
      pose(posX, posY, posZ, localRotation.setFromEuler(angles));
      emit(surface(name), template, transform, rotation, sx, sy, sz, options);
    },
    /** Box whose bottom face sits at local height y0 (no bottom face unless o.closed). */
    box(
      name: string, posX: number, y0: number, posZ: number, sx: number, sy: number, sz: number,
      options?: PieceOptions
    ) { api.add(name, options?.closed ? templates.box : templates.block, posX, y0 + sy / 2, posZ, sx, sy, sz, options); },
    /** Upright cylinder of radius rad from y0 up by h. */
    cyl(name: string, posX: number, y0: number, posZ: number, rad: number, height: number, options?: PieceOptions) { api.add(
      name, rad < 4 ? templates.cyl8 : templates.cyl, posX, y0 + height / 2, posZ, rad * 2, height, rad * 2,
      options
    ); },
    /** Thin member of thickness t between two local points (box section unless o.geo). */
    beam(name: string, ax: number, ay: number, az: number, bx: number, by: number, bz: number, thickness: number, options: PieceOptions = {}) {
      const len = poseBetween(ax, ay, az, bx, by, bz);
      if (len) emit(surface(name), options.geo || templates.box, transform, rotation, thickness, len, options.depth ?? thickness, options);
    },
    /** Local point -> world [x, y, z] (three.js space). */
    toWorld(posX: number, posY: number, posZ: number): [number, number, number] { const point = vector.set(posX, posY, posZ).applyMatrix4(frame); return [point.x, point.y, point.z]; },
    /** Light candidate for the pooled point lights. */
    light(posX: number, posY: number, posZ: number, color: number, intensity = 1, distance = 1, flicker = false) {
      if (dark) return;
      const [wx, wy, wz] = api.toWorld(posX, posY, posZ);
      api.out.lights.push({ x: wx, y: wy, z: wz, color, intensity, distance, flicker, pid: cur.pid });
    },
    /** Soft glow sprite. */
    halo(posX: number, posY: number, posZ: number, size: number, color: number, alpha = 0.7) {
      if (dark) return;
      const [wx, wy, wz] = api.toWorld(posX, posY, posZ);
      api.out.halos.push({ x: wx, y: wy, z: wz, size, color, alpha, pid: cur.pid });
    },
    /** Warm bulb with a halo and (unless o.light === false) a light candidate. */
    lamp(posX: number, posY: number, posZ: number, size: number, options: LampOptions = {}) {
      api.add(options.surf ?? 'lamp', templates.ball6, posX, posY, posZ, size, size * 0.7, size, { cast: false, tint: dark ? swatch.gray180 : options.tint });
      const color = options.color ?? PROPS.lamp.color;
      api.halo(posX, posY, posZ, size * (options.haloScale ?? 5), color, options.haloAlpha ?? 0.6);
      if (options.light !== false) api.light(posX, posY, posZ, color, options.intensity ?? 1, options.distance ?? 1);
    },
    /** Red aviation light that blinks in sync with every other one. */
    blink(posX: number, posY: number, posZ: number, size: number) {
      if (dark) return;
      api.add('beacon', templates.ball6, posX, posY, posZ, size, size, size, { cast: false });
      const [wx, wy, wz] = api.toWorld(posX, posY, posZ);
      api.out.blinks.push({ x: wx, y: wy, z: wz, size: size * 9, color: PROPS.blink.color, alpha: 0.8, pid: cur.pid });
    },
    /** Additive dusty light cone hanging straight down from (x, top, z), radius rad at the ground. */
    cone(posX: number, top: number, posZ: number, rad: number) { api.coneTo(posX, top, posZ, posX, 0, posZ, rad); },
    /** Light cones are skipped on qualities that turn them off (additive overdraw). */
    get cones() { return PROPS.quality[ctx.quality?.name]?.cones !== false; },
    /** Additive light cone from apex (ax, ay, az) to the centre of its base (bx, by, bz), base radius rad. */
    coneTo(ax: number, ay: number, az: number, bx: number, by: number, bz: number, rad: number, color = PROPS.lamp.color) {
      if (!api.cones || dark) return;
      const len = poseBetween(bx, by, bz, ax, ay, az);
      if (len) emitCone(templates.lightCone, transform, rotation, rad * 2, len, rad * 2, color);
    },
    /** Steady smoke plume source (stacks, flares); rate 0..1. */
    smoke(posX: number, posY: number, posZ: number, spread: number, rate = 1, fire = 0) {
      const [wx, wy, wz] = api.toWorld(posX, posY, posZ);
      api.out.smokes.push({ x: wx, y: wy, z: wz, h: 0, spread, smoke: rate, fire, pid: cur.pid });
    },
    /** Steam that rises as long as the power station runs. */
    steam(posX: number, posY: number, posZ: number, spread: number, rate = 1) {
      const [wx, wy, wz] = api.toWorld(posX, posY, posZ);
      api.out.steams.push({ x: wx, y: wy, z: wz, h: 0, spread, rate, pid: cur.pid });
    },
    /** Part that spins about its local X axis (rotors): fn(b) models it around its hub; speed in rad/s. */
    spinner(posX: number, posY: number, posZ: number, speed: number, fn: BuildPieces) {
      const [wx, wy, wz] = api.toWorld(posX, posY, posZ);
      api.out.spinners.push({ x: wx, y: wy, z: wz, yaw, speed, fn, pid: cur.pid, chunk: cur.chunk });
    },
    /** Spark burst source (pylon insulators, broken wires). */
    spark(posX: number, posY: number, posZ: number) { const [wx, wy, wz] = api.toWorld(posX, posY, posZ); api.out.sparks.push({ x: wx, y: wy, z: wz, pid: cur.pid }); },
    /** Hand every filled bucket {kind, verts, pos, nrm, uv, col, mat, idx} to fn and empty it, keeping its memory for the next model. */
    drain(fn: (bucket: Bucket) => void) {
      for (const bk of buckets.values()) {
        if (!bk.verts) continue;
        fn(bk);
        bk.verts = bk.idx.length = 0;
        for (const [, field] of ATTRIBUTES) bk[field].length = 0;
      }
    },
    /** Finished BufferGeometries [{kind, chunk, geometry}] (buckets are emptied). */
    *buildGeometries() {
      const outList: PropGeometry[] = [], bounds = new THREE.Box3();
      for (const bk of buckets.values()) {
        const geometry = new THREE.BufferGeometry();
        for (const [name, field, , size, normalized] of ATTRIBUTES) {
          geometry.setAttribute(name, new THREE.BufferAttribute(bk[field].trimmed(), size, normalized));
          yield;
        }
        if (bk.kind === 'cone') geometry.setAttribute('uv', geometry.attributes.aUv);
        geometry.setIndex(new THREE.BufferAttribute(bk.idx.trimmed(), 1));
        // looser than computeBoundingSphere, but one pass
        geometry.boundingSphere = bounds.setFromArray(geometry.attributes.position.array).getBoundingSphere(new THREE.Sphere());
        yield;
        outList.push({ kind: bk.kind, chunk: bk.chunk, geometry });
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
export function meshesFrom(ctx: RenderContext, shading: Shading['instanced'], list: PropGeometry[]) {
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
