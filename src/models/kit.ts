import type { Steps } from '../core/tasks.ts';

type Layer = 'body' | 'glow';
export type GeometryFactory = () => THREE.BufferGeometry;
type Segment = [number[], number[], number, number];
type WingJoint = { root: number; span: number; phase: number };
type Hinge = { pivot: number[]; k: number; phase?: number };
type Leg = { hip: number[]; phase: number; raise?: number; w?: number; seg?: Segment } &
  ({ w0: number; w1: number } | { w0?: never; w1?: never });
export type LegOptions = { mid?: number[]; raise?: number; thigh?: string; shin?: string; armor?: boolean; armorM?: string; kneeGlow?: string; spike?: boolean };
interface LegPairs extends LegOptions { hipY: number; hipZ: number; kneeY: number; kneeZ: number; footZ: number; w: number }
export interface PartOptions {
  at?: number[]; scale?: number[]; rot?: number[]; pivot?: number[]; quat?: THREE.Quaternion;
  m?: string; c?: string; color?: THREE.ColorRepresentation; gain?: number;
  taper?: number; seg?: number; open?: boolean;
  torso?: { recoil?: number; cradle?: number[] }; cradle?: number[];
  ship?: number[]; leg?: Leg; wing?: WingJoint; sway?: { phase?: number; k?: number; seg?: Segment } | null;
  head?: Hinge; jaw?: Hinge; pulse?: Hinge; throat?: Hinge; gape?: Hinge;
  spin?: { pivot: number[]; yaw?: number; rate: number }; petal?: { pivot: number[]; k?: number };
}
export interface Model { body: THREE.BufferGeometry; glow: THREE.BufferGeometry | null; height: number }
interface WeakBand { band: readonly number[]; side?: string }
type Palette = Record<string, THREE.ColorRepresentation | Record<string, number> | undefined> & { gain?: Record<string, number> };
type ShapeOptions = { height?: number; weak?: WeakBand | null; belt?: readonly number[] };
export interface Kit {
  body(make: GeometryFactory, options?: PartOptions): void;
  glow(make: GeometryFactory, options?: PartOptions): void;
  strut(layer: Layer, from: number[], to: number[], width: number, options?: PartOptions): void;
  on(joint: PartOptions, list: () => void): void;
  leg(hip: number[], knee: number[], foot: number[], width: number, phase: number, options?: LegOptions): Leg;
  legPairs(pairs: number[][], options: LegPairs): void;
  mirror(draw: (side: number) => void): void;
  eyes(points: number[][], radius: number, color?: string): void;
  build(options?: ShapeOptions): Steps<Model>;
}

// The kit that models are built with. Each vertex carries `aLeg` (phase, weight, mode, k) and `aPivot` (the joint it turns
// about) so the unit shader can walk legs, flap wings, rear heads, open jaws, swell sacs, turn torsos, open drop pods, fold
// legs on death and break big wrecks apart.
import * as THREE from 'three';
import { VISUALS } from '../config/index.ts';
import { smoothstep } from '../core/math.ts';

/** Vertex animation modes (must match the unit shader in units/shader.ts); 6 is the torso of the player's side and the sway of the swarm;
 * a torso part with a `cradle` also goes up and down with the aim about that point, and `cradle` alone does only that. */
export const MODE = { body: 0, leg: 1, wing: 2, head: 3, jaw: 4, pulse: 5, torso: 6, sway: 6, petal: 7, cradle: 8, spin: 9, throat: 10, gape: 11 };
const PI = Math.PI;
const ORIGIN = [0, 0, 0], UNIT = [1, 1, 1];
const X_AXIS = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const SURF: Record<string, number[]> = VISUALS.material.surfaces;
const WEAK_EDGE = 0.06; // fraction of height over which the weak band fades in and out

// Numeric levels are the original meshes, including level 1 for ray tests. Only the renderer
// asks for the lighter variants. Pick subdivisions while listing parts, before the first yield.
export type ModelDetail = number | 'balanced' | 'compact' | 'distant';
let detail: ModelDetail = 0;
export const level = () => typeof detail === 'number' ? detail : detail === 'balanced' ? 1 : 0;
export const distant = () => detail === 'distant';

/** The kit holding every part that `list(kit)` adds at tessellation level `tess`. */
export function collect(palette: Palette, tess: ModelDetail, list: (kit: Kit) => void) {
  const kit = createKit(palette, typeof tess !== 'number');
  const previous = detail;
  detail = tess;
  try { list(kit); } finally { detail = previous; }
  return kit;
}

// Each primitive returns a function that makes its geometry later (Kit.build); segment counts are fixed right here.
export const box = (width: number, height: number, depth: number) => () => new THREE.BoxGeometry(width, height, depth);
export const ball = (radius: number, fine = 0) => icosahedron(radius, Math.min(3, fine + (typeof detail === 'number' ? detail : 0)));
const icosahedron = (radius: number, detail: number) => () => new THREE.IcosahedronGeometry(radius, detail);
function segs(seg: number) {
  if (detail === 'distant') return Math.min(seg, 6);
  if (detail === 'compact') return Math.min(seg, 8);
  if (detail === 'balanced') return seg;
  return detail ? Math.max(seg, 4 + 2 * detail) + 2 * detail : seg;
}
export const cyl = (rt: number, rb: number, height: number, seg = 6, open = false) => tube(rt, rb, height, segs(seg), open);
export const tube = (rt: number, rb: number, height: number, seg: number, open?: boolean, from?: number, arc?: number) => () => new THREE.CylinderGeometry(rt, rb, height, seg, 1, open, from, arc);
export const cone = (radius: number, height: number, seg = 4) => tube(0, radius, height, segs(seg));
export function ring(radius: number, thickness: number, seg = 10, arc = PI * 2) {
  const radial = typeof detail === 'number' ? 3 + 2 * detail : 3;
  const tubular = distant() ? Math.min(seg, 7) : Math.round(seg * (1 + 0.5 * level()));
  return torus(radius, thickness, radial, tubular, arc);
}
const torus = (radius: number, thickness: number, radial: number, tubular: number, arc: number) => () => new THREE.TorusGeometry(radius, thickness, radial, tubular, arc);
/** Upper half-ellipsoid shell (carapace plates, helmets): radius 1 scaled by `scale`. */
export const dome = (radius: number, seg = 7, rings = 3) => halfSphere(radius, seg + 3 * level(), rings + level());
const halfSphere = (radius: number, seg: number, rings: number) => () => new THREE.SphereGeometry(radius, seg, rings, 0, PI * 2, 0, PI / 2);
/** A wedge (triangular prism) pointing +X: armour lips, horns, blades. */
export const wedge = (len: number, height: number, width: number) => () => {
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, height * 0.15), new THREE.Vector2(0, height)]);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geometry.translate(0, -height / 2, -width / 2);
  return geometry;
};

/** A flat outline [[x, y], ...] made `thick` deep along Z, centred, with a chamfer around both faces: armour plates whose edges catch the light. */
export const plate = (points: number[][], thick: number, chamfer = thick * 0.3) => () => {
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: thick - 2 * chamfer, bevelEnabled: chamfer > 0, bevelThickness: chamfer, bevelSize: chamfer, bevelOffset: -chamfer, bevelSegments: 1,
  });
  return geometry.translate(0, 0, chamfer - thick / 2);
};
/** A box with chamfered faces, `d` deep along Z. */
export const slab = (width: number, height: number, depth: number, chamfer?: number) => plate(
  [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]],
  depth, chamfer
);
/**
 * A faceted shell through outlines at falling heights, [[y, [[x, z], ...]], ...]: as many points in each, clockwise seen from above;
 * closed by the first and the last.
 */
export const loft = (sections: [number, number[][]][]) => () => {
  const at: number[] = [];
  const quad = (start: number[], end: number[], third: number[], fourth: number[]) => at.push(...start, ...end, ...third, ...start, ...third, ...fourth);
  const rings = sections.map(([y, points]) => points.map(([x, z]) => [x, y, z]));
  const count = rings[0].length;
  for (let radius = 1; radius < rings.length; radius++) for (let index = 0; index < count; index++) quad(
    rings[radius - 1][index], rings[radius - 1][(index + 1) % count], rings[radius][(index + 1) % count],
    rings[radius][index]
  );
  const close = (ring: number[][], up: boolean) => {
    for (const [start, end, third] of THREE.ShapeUtils.triangulateShape(ring.map(([x, , z]) => new THREE.Vector2(x, z)), [])) at.push(...ring[start], ...ring[up ? third : end], ...ring[up ? end : third]);
  };
  close(rings[0], true);
  close(rings[rings.length - 1], false);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(at.length / 3 * 2), 2));
  geometry.computeVertexNormals();
  return geometry;
};

/** A body turned about the Y axis from an outline of [radius, y], closed or open, with flat facets. Its outside is the outside whichever way round the outline goes. */
export const lathe = (outline: number[][], seg: number) => () => {
  const around = outline.reduce((sum, [radius, y], index) => { const [r1, y1] = outline[(index + 1) % outline.length]; return sum + radius * y1 - r1 * y; }, 0);
  const geometry = new THREE.LatheGeometry((around < 0 ? outline.toReversed() : outline).map(([radius, y]) => new THREE.Vector2(radius, y)), seg).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
};

/** Lists n parts in a ring: fn(angle, i), the first at angle `from`. */
export const around = (count: number, fn: (angle: number, index: number) => void, from = 0) => { for (let index = 0; index < count; index++) fn(from + (index / count) * PI * 2, index); };

/**
 * The joint a part hangs on: aLeg = (phase, weight, mode, k) and the pivot; `seg` and `wing` vary the weight per vertex. k is how far
 * the joint goes: radians a second for what spins (about a level axle, turned by `yaw`), radians for heads, jaws and gates, a share for sacs, for a leg how high it rears (model units, giants only).
 * ship: what of 등대 moves or lights up, as models/ship.ts has it.
 * throat: it turns with a head and lies drawn in at the joint of its neck until that is up. gape: a jaw that turns about a level axle as far as the mouth is open (`open` of the stance), modelled shut.
 * A swaying tail or segment moves sideways by its weight × the leg sweep. No pivot: the middle of the part, about which a wreck breaks up.
 */
function jointOf(options: PartOptions) {
  if (options.ship) return { leg: options.ship, pivot: ORIGIN };
  if (options.leg) return { leg: [options.leg.phase, options.leg.w ?? 1, MODE.leg, options.leg.raise || 0], pivot: options.leg.hip, seg: options.leg.seg };
  if (options.wing) return { leg: [options.wing.phase, 0, MODE.wing, 1], pivot: ORIGIN, wing: options.wing };
  if (options.torso) return { leg: [0, options.torso.recoil || 0, MODE.torso, options.torso.cradle ? 1 : 0], pivot: options.torso.cradle || options.pivot || options.at || ORIGIN };
  if (options.cradle) return { leg: [0, 0, MODE.cradle, 1], pivot: options.cradle };
  if (options.sway) return { leg: [options.sway.phase || 0, options.sway.k || 0, MODE.sway, 0], pivot: options.pivot || options.at, seg: options.sway.seg };
  if (options.spin) return { leg: [0, options.spin.yaw || 0, MODE.spin, options.spin.rate], pivot: options.spin.pivot };
  if (options.petal) return { leg: [0, 1, MODE.petal, options.petal.k || 0], pivot: options.petal.pivot };
  for (const kind of ['head', 'jaw', 'pulse', 'throat', 'gape'] as const) {
    if (options[kind]) return { leg: [options[kind].phase || 0, 1, MODE[kind], options[kind].k], pivot: options[kind].pivot };
  }
  return { leg: [0, 0, MODE.body, 0], pivot: options.pivot || options.at };
}

/** A vertex attribute holding the same values at all n vertices. */
function constantAttribute(count: number, values: number[]) {
  const size = values.length, array = new Float32Array(count * size);
  for (let index = 0; index < array.length; index++) array[index] = values[index % size];
  return new THREE.BufferAttribute(array, size);
}

const _a = new THREE.Vector3(), _ab = new THREE.Vector3(), _v = new THREE.Vector3();
/** Weight of a leg or a tail along the segment a → b ([a, b, weight at a, weight at b]). */
function weighAlong(leg: THREE.BufferAttribute, pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, [start, end, w0, w1]: Segment) {
  _a.fromArray(start);
  _ab.fromArray(end).sub(_a);
  const l2 = Math.max(1e-6, _ab.lengthSq());
  for (let index = 0; index < pos.count; index++) {
    const amount = Math.min(1, Math.max(0, _v.fromBufferAttribute(pos, index).sub(_a).dot(_ab) / l2));
    leg.setY(index, w0 + (w1 - w0) * amount);
  }
}

/** Wing vertices flap about the root line beside them, more toward the tip. */
function rigWing(leg: THREE.BufferAttribute, pivot: THREE.BufferAttribute, pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, { root, span }: WingJoint) {
  for (let index = 0; index < pos.count; index++) {
    const x = pos.getX(index), y = pos.getY(index), z = pos.getZ(index);
    leg.setY(index, Math.min(1, Math.max(0, (Math.abs(z) - root) / span)));
    pivot.setXYZ(index, x, y, root * Math.sign(z || 1));
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

function boundsOf(geometry: THREE.BufferGeometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  if (!geometry.boundingBox) throw new Error('A model needs bounds');
  return geometry.boundingBox;
}

/** Makes one listed part: its geometry placed in the model, with colour, joint and (body layer) surface attributes. */
function makePart(layer: Layer, make: GeometryFactory, options: PartOptions, palette: Palette, indexed: boolean) {
  const geo = make();
  const geometry = geo.index && !indexed ? geo.toNonIndexed() : geo;
  geometry.deleteAttribute('uv');
  if (options.quat) _q.copy(options.quat);
  else {
    const [x, y, z] = options.rot || ORIGIN;
    _q.setFromEuler(_e.set(x, y, z));
  }
  geometry.applyMatrix4(_m.compose(_p.fromArray(options.at || ORIGIN), _q, _s.fromArray(options.scale || UNIT)));
  const pos = geometry.attributes.position, count = pos.count;
  const surf = layer === 'body' ? options.m || 'hull' : null, cls = options.c || 'glow';
  const color = options.color || (surf ? palette[surf] || palette.hull : palette[cls] || palette.glow);
  if (color === undefined || (typeof color === 'object' && !(color instanceof THREE.Color))) throw new Error(`Missing model colour: ${surf || cls}`);
  _c.set(color);
  if (!surf) _c.multiplyScalar(options.gain ?? palette.gain?.[cls] ?? 1);
  const joint = jointOf(options);
  const leg = constantAttribute(count, joint.leg), pivot = constantAttribute(count, joint.pivot || boundsOf(geometry).getCenter(_p).toArray());
  if (joint.seg) weighAlong(leg, pos, joint.seg);
  if (joint.wing) rigWing(leg, pivot, pos, joint.wing);
  geometry.setAttribute('aLeg', leg);
  geometry.setAttribute('aPivot', pivot);
  if (!geometry.hasAttribute('color')) geometry.setAttribute('color', constantAttribute(count, _c.toArray()));
  if (surf) {
    const [rough, metal, coat = 0] = SURF[surf] || SURF.hull;
    geometry.setAttribute('aMat', constantAttribute(count, [rough, metal, coat, 0]));
  }
  return geometry;
}

/**
 * Lists transformed parts for the body and glow layers; `build` makes them and merges one geometry per layer. Body
 * vertices carry `aMat` = (roughness, metalness, wet clearcoat, weak-point weight); glow vertices are scaled by
 * `palette.gain[class]`.
 */
function createKit(palette: Palette, indexed: boolean) {
  const layers: Record<Layer, [GeometryFactory, PartOptions][]> = { body: [], glow: [] };
  let joint: PartOptions | null = null;
  const add = (layer: Layer, make: GeometryFactory, options: PartOptions = {}) => layers[layer].push([make, joint ? { ...joint, ...options } : options]);

  /** A tapered strut from point a to point b (open ends: joints hide them). */
  function strut(layer: Layer, start: number[], end: number[], width: number, options: PartOptions = {}) {
    const from = new THREE.Vector3(...start), to = new THREE.Vector3(...end);
    const direction = to.clone().sub(from);
    const quat = new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize());
    const mid = from.add(to).multiplyScalar(0.5);
    const leg: Leg | undefined = options.leg && options.leg.w0 !== undefined
      ? { ...options.leg, seg: [start, end, options.leg.w0, options.leg.w1] } : options.leg;
    add(
      layer,
      cyl(width * (options.taper ?? 0.7), width, direction.length(), options.seg || 4, options.open ?? true),
      { ...options, leg, at: mid.toArray(), quat, pivot: options.pivot || mid.toArray() }
    );
  }

  const kit: Kit = {
    body: (make, options) => add('body', make, options),
    glow: (make, options) => add('glow', make, options),
    strut,
    /** Everything that `list()` adds hangs on one joint: { torso: { recoil } } turns with the aim, { petal: { pivot } } opens. */
    on(shared, list) {
      const outer = joint;
      joint = { ...outer, ...shared };
      list();
      joint = outer;
    },
    /**
     * Jointed leg hip → knee → foot (optional mid joint). The weight runs 0 at the hip to 1 at the foot along the
     * leg's length, so the shader sweeps the foot most and bends the knee up on the swing. o.raise: how high a giant rears it.
     */
    leg(hip, knee, foot, legWidth, phase, options = {}) {
      const pts = options.mid ? [hip, knee, options.mid, foot] : [hip, knee, foot];
      const lens = pts.slice(1).map((pt, index) => Math.hypot(pt[0] - pts[index][0], pt[1] - pts[index][1], pt[2] - pts[index][2]));
      const total = lens.reduce((start, end) => start + end, 0);
      const jointData = { phase, hip, raise: options.raise, w: 1 };
      let acc = 0;
      pts.slice(1).forEach((pt, index) => {
        const w0 = acc / total, w1 = (acc += lens[index]) / total;
        const width = legWidth * (1 - 0.3 * (index / pts.length));
        strut('body', pts[index], pt, width, { m: index === 0 ? options.thigh || 'plate' : options.shin || 'joint', taper: index === pts.length - 2 ? 0.35 : 0.75,
          leg: { ...jointData, w0, w1 } });
        if (index === pts.length - 2) return;
        // Keep a joint between every pair of struts. Plated knees keep their curved highlight.
        const smallJoint = (detail === 'compact' || distant()) && options.shin !== 'plate';
        const jointShape = smallJoint ? () => new THREE.OctahedronGeometry(width * 0.9) : ball(width * 0.9);
        kit.body(jointShape, { at: pt, m: options.shin || 'joint', leg: { ...jointData, w: w1 } });
        if (level()) { // collar over the end of the upper segment
          const at = lerp3(pts[index], pt, 0.82);
          kit.body(cyl(width * 0.95, width * 1.08, width * 0.5, 8),
            { at, quat: alongQuat(pts[index], pt, UP), m: options.thigh || 'plate', leg: { ...jointData, w: w0 + (w1 - w0) * 0.82 } });
        }
      });
      const kn = { ...jointData, w: lens[0] / total };
      if (options.armor) kit.body(box(lens[0] * 0.6, legWidth * 1.6, legWidth * 2.2), { at: lerp3(hip, knee, 0.55), m: options.armorM || 'plate', quat: alongQuat(hip, knee), leg: kn });
      if (options.kneeGlow) kit.glow(ball(legWidth * 0.8), { at: knee, c: options.kneeGlow, leg: kn });
      if (options.spike) kit.body(cone(legWidth * 0.7, legWidth * 5), { at: [knee[0], knee[1] + legWidth * 2.2, knee[2]], m: 'plate', leg: kn });
      return jointData;
    },
    /**
     * Arthropod legs in alternating tripods: [hipX, footX] per pair, mirrored on Z. Knees rise above the hips and
     * the feet splay out, so a crawler reads as a crawler from any angle.
     */
    legPairs(pairs, { hipY, hipZ, kneeY, kneeZ, footZ, w: width, ...options }) {
      pairs.forEach(([hx, fx], index) => {
        for (const side of [1, -1]) {
          const phase = (index % 2 === 0) === (side > 0) ? 0 : PI;
          kit.leg([hx, hipY, hipZ * side], [(hx * 0.4 + fx * 0.6), kneeY, kneeZ * side], [fx, 0, footZ * side], width, phase, options);
        }
      });
    },
    /** Both sides of a symmetric part: fn(side) with side = ±1 on Z. */
    mirror(fn) { fn(1); fn(-1); },
    /** A row of eyes: [x, y, z] list mirrored, glowing. */
    eyes(list, radius, color = 'eye') {
      for (const [x, y, z] of list) kit.mirror((shape) => kit.glow(ball(radius), { at: [x, y, z * shape], c: color }));
    },
    /**
     * Step generator: makes the listed parts and merges each layer -> {body, glow (or null), height}. opts.height
     * overrides the measured height (antennas must not shrink a figure); opts.weak = {band: [lo, hi], side} paints the
     * weak-point weight into aMat.w (fraction of height, front = +X); opts.belt = [half length, half width] marks the trunk within that for a glow whose height the shader sets (BELT).
     */
    *build(opts = {}) {
      const out: Record<Layer, THREE.BufferGeometry | null> = { body: null, glow: null };
      for (const layer of ['body', 'glow'] as const) {
        const parts = [];
        for (const [make, options] of layers[layer]) {
          // Rays and belt markings use three consecutive corners per face. Only lighter
          // render models can keep the primitive's own shared vertices.
          parts.push(makePart(layer, make, options, palette, indexed && !opts.belt));
          yield;
        }
        if (parts.length) out[layer] = yield* mergeParts(parts);
      }
      if (!out.body) throw new Error('A model needs a body layer');
      const bounds = boundsOf(out.body);
      const height = opts.height ?? bounds.max.y;
      yield;
      if (opts.belt) paintBelt(out.body, opts.belt);
      else if (opts.weak) paintWeak(out.body, height, opts.weak);
      return { body: out.body, glow: out.glow, height };
    },
  };
  return kit;
}

/** Merges parts one attribute at a time. Preserve each primitive's seams, normals and joint weights. */
export function* mergeParts(parts: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  const count = parts.reduce((sum, geometry) => sum + geometry.attributes.position.count, 0);
  for (const [name, { itemSize }] of Object.entries(parts[0].attributes)) {
    const array = new Float32Array(count * itemSize);
    let at = 0;
    for (const geometry of parts) { array.set(geometry.attributes[name].array, at); at += geometry.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
    yield;
  }
  if (parts.some(part => part.index)) {
    const corners = parts.reduce((sum, part) => sum + (part.index?.count ?? part.attributes.position.count), 0);
    const indices = count > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
    let vertex = 0, corner = 0;
    for (const part of parts) {
      const vertices = part.attributes.position.count;
      const index = part.index?.array;
      const length = index?.length ?? vertices;
      for (let offset = 0; offset < length; offset++) indices[corner++] = vertex + (index ? index[offset] : offset);
      vertex += vertices;
    }
    out.setIndex(new THREE.BufferAttribute(indices, 1));
    yield;
  }
  out.computeBoundingSphere();
  yield;
  return out;
}

/** How much of a weak point there is, 0..1, at the share f of a body's height and the share x of its length ahead (behind: below 0): `band` of its height and `side` ('front', 'back', 'any'). */
export function weakness({ band, side = 'any' }: WeakBand, heightShare: number, x: number) {
  const inBand = smoothstep(band[0] - WEAK_EDGE, band[0], heightShare) * (1 - smoothstep(band[1], band[1] + WEAK_EDGE, heightShare));
  return inBand * (side === 'front' ? smoothstep(-0.15, 0.25, x) : side === 'back' ? smoothstep(0.15, -0.25, x) : 1);
}

/** How far a body reaches ahead or behind, whichever is more, in model units. */
export function lengthOf(geometry: THREE.BufferGeometry) {
  const bounds = boundsOf(geometry);
  return Math.max(1e-3, bounds.max.x, -bounds.min.x);
}

/** Writes the weak-point weight (aMat.w). */
function paintWeak(geo: THREE.BufferGeometry, height: number, weak: WeakBand) {
  const pos = geo.attributes.position, mat = geo.attributes.aMat, reach = lengthOf(geo);
  for (let index = 0; index < pos.count; index++) mat.setW(index, weakness(weak, pos.getY(index) / height, pos.getX(index) / reach));
}

/** aMat.w of what may glow as part of a belt. */
export const BELT = 2;
/** Marks every face of the trunk, no leg and no jaw, whose middle stands within `rx` ahead and behind and `rz` to either side. */
function paintBelt({ attributes: { position: pos, aMat: mat, aLeg: leg } }: THREE.BufferGeometry, [rx, rz]: readonly number[]) {
  for (let index = 0; index < pos.count; index += 3) {
    const mode = leg.getZ(index), x = pos.getX(index) + pos.getX(index + 1) + pos.getX(index + 2), z = pos.getZ(index) + pos.getZ(index + 1) + pos.getZ(index + 2);
    const on = mode !== MODE.leg && mode !== MODE.gape && Math.abs(x) < 3 * rx && Math.abs(z) < 3 * rz ? BELT : 0;
    for (let corner = 0; corner < 3; corner++) mat.setW(index + corner, on);
  }
}

const lerp3 = (start: number[], end: number[], amount: number) => [start[0] + (end[0] - start[0]) * amount, start[1] + (end[1] - start[1]) * amount, start[2] + (end[2] - start[2]) * amount];
/** Rotation taking `axis` (default +X) onto the direction a → b. */
const alongQuat = (start: number[], end: number[], axis = X_AXIS) => new THREE.Quaternion().setFromUnitVectors(axis,
  new THREE.Vector3(end[0] - start[0], end[1] - start[1], end[2] - start[2]).normalize());
