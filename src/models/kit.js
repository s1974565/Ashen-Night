// The kit that models are built with. Each vertex carries `aLeg` (phase, weight, mode, k) and `aPivot` (the joint it turns
// about) so the unit shader can walk legs, flap wings, rear heads, open jaws, swell sacs, turn torsos, open drop pods, fold
// legs on death and break big wrecks apart.
import * as THREE from 'three';
import { VISUALS } from '../config/index.js';
import { smoothstep } from '../core/math.js';

/** Vertex animation modes (must match the unit shader in units/shader.js); 6 is the torso of the player's side and the sway of the swarm;
 * a torso part with a `cradle` also goes up and down with the aim about that point, and `cradle` alone does only that. */
export const MODE = { body: 0, leg: 1, wing: 2, head: 3, jaw: 4, pulse: 5, torso: 6, sway: 6, petal: 7, cradle: 8, spin: 9, throat: 10, gape: 11 };
const PI = Math.PI;
const ORIGIN = [0, 0, 0], UNIT = [1, 1, 1];
const X_AXIS = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const SURF = VISUALS.material.surfaces;
const WEAK_EDGE = 0.06; // fraction of height over which the weak band fades in and out

/**
 * Tessellation level of the model being listed (VISUALS.quality[q].tess): 0 keeps the low-poly shapes of 'low', higher
 * levels add segments so organic parts shade smoothly. Set only by `collect`, while a builder lists its parts.
 */
let TESS = 0;
/** The level itself, for shapes made outside this file while a builder lists its parts. */
export const level = () => TESS;

/** The kit holding every part that `list(kit)` adds at tessellation level `tess`. */
export function collect(palette, tess, list) {
  const kit = createKit(palette);
  TESS = tess | 0;
  try { list(kit); } finally { TESS = 0; }
  return kit;
}

// Each primitive returns a function that makes its geometry later (Kit.build); segment counts are fixed right here.
export const box = (w, h, d) => () => new THREE.BoxGeometry(w, h, d);
export const ball = (r, detail = 0) => icosahedron(r, Math.min(3, detail + TESS));
const icosahedron = (r, detail) => () => new THREE.IcosahedronGeometry(r, detail);
const segs = (seg) => (TESS ? Math.max(seg, 4 + 2 * TESS) + 2 * TESS : seg);
export const cyl = (rt, rb, h, seg = 6, open = false) => tube(rt, rb, h, segs(seg), open);
export const tube = (rt, rb, h, seg, open, from, arc) => () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, from, arc);
export const cone = (r, h, seg = 4) => tube(0, r, h, segs(seg));
export const ring = (r, t, seg = 10, arc = PI * 2) => torus(r, t, 3 + 2 * TESS, Math.round(seg * (1 + 0.5 * TESS)), arc);
const torus = (r, t, radial, tubular, arc) => () => new THREE.TorusGeometry(r, t, radial, tubular, arc);
/** Upper half-ellipsoid shell (carapace plates, helmets): radius 1 scaled by `scale`. */
export const dome = (r, seg = 7, rings = 3) => halfSphere(r, seg + 3 * TESS, rings + TESS);
const halfSphere = (r, seg, rings) => () => new THREE.SphereGeometry(r, seg, rings, 0, PI * 2, 0, PI / 2);
/** A wedge (triangular prism) pointing +X: armour lips, horns, blades. */
export const wedge = (len, h, w) => () => {
  const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, h * 0.15), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, -h / 2, -w / 2);
  return g;
};

/** A flat outline [[x, y], ...] made `thick` deep along Z, centred, with a chamfer around both faces: armour plates whose edges catch the light. */
export const plate = (points, thick, chamfer = thick * 0.3) => () => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: thick - 2 * chamfer, bevelEnabled: true, bevelThickness: chamfer, bevelSize: chamfer, bevelOffset: -chamfer, bevelSegments: 1,
  });
  return g.translate(0, 0, chamfer - thick / 2);
};
/** A box with chamfered faces, `d` deep along Z. */
export const slab = (w, h, d, chamfer) => plate([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, chamfer);
/**
 * A faceted shell through outlines at falling heights, [[y, [[x, z], ...]], ...]: as many points in each, clockwise seen from above;
 * closed by the first and the last.
 */
export const loft = (sections) => () => {
  const at = [];
  const quad = (a, b, c, d) => at.push(...a, ...b, ...c, ...a, ...c, ...d);
  const rings = sections.map(([y, points]) => points.map(([x, z]) => [x, y, z]));
  const n = rings[0].length;
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < n; i++) quad(rings[r - 1][i], rings[r - 1][(i + 1) % n], rings[r][(i + 1) % n], rings[r][i]);
  const close = (ring, up) => {
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map(([x, , z]) => new THREE.Vector2(x, z)), [])) at.push(...ring[a], ...ring[up ? c : b], ...ring[up ? b : c]);
  };
  close(rings[0], true);
  close(rings.at(-1), false);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(at.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
};

/** A body turned about the Y axis from an outline of [radius, y], closed or open, with flat facets. Its outside is the outside whichever way round the outline goes. */
export const lathe = (outline, seg) => () => {
  const around = outline.reduce((sum, [r, y], i) => { const [r1, y1] = outline[(i + 1) % outline.length]; return sum + r * y1 - r1 * y; }, 0);
  const g = new THREE.LatheGeometry((around < 0 ? outline.toReversed() : outline).map(([r, y]) => new THREE.Vector2(r, y)), seg).toNonIndexed();
  g.computeVertexNormals();
  return g;
};

/** Lists n parts in a ring: fn(angle, i), the first at angle `from`. */
export const around = (n, fn, from = 0) => { for (let i = 0; i < n; i++) fn(from + (i / n) * PI * 2, i); };

/**
 * The joint a part hangs on: aLeg = (phase, weight, mode, k) and the pivot; `seg` and `wing` vary the weight per vertex. k is how far
 * the joint goes: radians a second for what spins (about a level axle, turned by `yaw`), radians for heads, jaws and gates, a share for sacs, for a leg how high it rears (model units, giants only).
 * ship: what of 등대 moves or lights up, as models/ship.js has it.
 * throat: it turns with a head and lies drawn in at the joint of its neck until that is up. gape: a jaw that turns about a level axle as far as the mouth is open (`open` of the stance), modelled shut.
 * A swaying tail or segment moves sideways by its weight × the leg sweep. No pivot: the middle of the part, about which a wreck breaks up.
 */
function jointOf(o) {
  if (o.ship) return { leg: o.ship, pivot: ORIGIN };
  if (o.leg) return { leg: [o.leg.phase, o.leg.w ?? 1, MODE.leg, o.leg.raise || 0], pivot: o.leg.hip, seg: o.leg.seg };
  if (o.wing) return { leg: [o.wing.phase, 0, MODE.wing, 1], pivot: ORIGIN, wing: o.wing };
  if (o.torso) return { leg: [0, o.torso.recoil || 0, MODE.torso, o.torso.cradle ? 1 : 0], pivot: o.torso.cradle || o.pivot || o.at || ORIGIN };
  if (o.cradle) return { leg: [0, 0, MODE.cradle, 1], pivot: o.cradle };
  if (o.sway) return { leg: [o.sway.phase || 0, o.sway.k || 0, MODE.sway, 0], pivot: o.pivot || o.at, seg: o.sway.seg };
  if (o.spin) return { leg: [0, o.spin.yaw || 0, MODE.spin, o.spin.rate], pivot: o.spin.pivot };
  if (o.petal) return { leg: [0, 1, MODE.petal, o.petal.k || 0], pivot: o.petal.pivot };
  for (const kind of ['head', 'jaw', 'pulse', 'throat', 'gape']) {
    if (o[kind]) return { leg: [o[kind].phase || 0, 1, MODE[kind], o[kind].k], pivot: o[kind].pivot };
  }
  return { leg: [0, 0, MODE.body, 0], pivot: o.pivot || o.at };
}

/** A vertex attribute holding the same values at all n vertices. */
function constantAttribute(n, values) {
  const size = values.length, array = new Float32Array(n * size);
  for (let i = 0; i < array.length; i++) array[i] = values[i % size];
  return new THREE.BufferAttribute(array, size);
}

const _a = new THREE.Vector3(), _ab = new THREE.Vector3(), _v = new THREE.Vector3();
/** Weight of a leg or a tail along the segment a → b ([a, b, weight at a, weight at b]). */
function weighAlong(leg, pos, [a, b, w0, w1]) {
  _a.fromArray(a);
  _ab.fromArray(b).sub(_a);
  const l2 = Math.max(1e-6, _ab.lengthSq());
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, _v.fromBufferAttribute(pos, i).sub(_a).dot(_ab) / l2));
    leg.setY(i, w0 + (w1 - w0) * t);
  }
}

/** Wing vertices flap about the root line beside them, more toward the tip. */
function rigWing(leg, pivot, pos, { root, span }) {
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    leg.setY(i, Math.min(1, Math.max(0, (Math.abs(z) - root) / span)));
    pivot.setXYZ(i, x, y, root * Math.sign(z || 1));
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** The middle of a placed geometry. */
function middleOf(g) {
  g.computeBoundingBox();
  return g.boundingBox.getCenter(_p).toArray();
}

/** Makes one listed part: its geometry placed in the model, with colour, joint and (body layer) surface attributes. */
function makePart(layer, make, o, palette) {
  const geo = make();
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (o.quat) _q.copy(o.quat);
  else _q.setFromEuler(_e.set(...(o.rot || ORIGIN)));
  g.applyMatrix4(_m.compose(_p.fromArray(o.at || ORIGIN), _q, _s.fromArray(o.scale || UNIT)));
  const pos = g.attributes.position, n = pos.count;
  const surf = layer === 'body' ? o.m || 'hull' : null, cls = o.c || 'glow';
  _c.set(o.color || (surf ? palette[surf] || palette.hull : palette[cls] || palette.glow));
  if (!surf) _c.multiplyScalar(o.gain ?? palette.gain?.[cls] ?? 1);
  const joint = jointOf(o);
  const leg = constantAttribute(n, joint.leg), pivot = constantAttribute(n, joint.pivot || middleOf(g));
  if (joint.seg) weighAlong(leg, pos, joint.seg);
  if (joint.wing) rigWing(leg, pivot, pos, joint.wing);
  g.setAttribute('aLeg', leg);
  g.setAttribute('aPivot', pivot);
  g.setAttribute('color', constantAttribute(n, _c.toArray()));
  if (surf) {
    const [rough, metal, coat = 0] = SURF[surf] || SURF.hull;
    g.setAttribute('aMat', constantAttribute(n, [rough, metal, coat, 0]));
  }
  return g;
}

/**
 * Lists transformed parts for the body and glow layers; `build` makes them and merges one geometry per layer. Body
 * vertices carry `aMat` = (roughness, metalness, wet clearcoat, weak-point weight); glow vertices are scaled by
 * `palette.gain[class]`.
 */
function createKit(palette) {
  const layers = { body: [], glow: [] };
  let joint = null;
  const add = (layer, make, o = {}) => layers[layer].push([make, joint ? { ...joint, ...o } : o]);

  /** A tapered strut from point a to point b (open ends: joints hide them). */
  function strut(layer, a, b, w, o = {}) {
    const Av = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b);
    const d = Bv.clone().sub(Av);
    const quat = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    const mid = Av.clone().add(Bv).multiplyScalar(0.5);
    const leg = o.leg && o.leg.w0 !== undefined ? { ...o.leg, seg: [a, b, o.leg.w0, o.leg.w1] } : o.leg;
    add(layer, cyl(w * (o.taper ?? 0.7), w, d.length(), o.seg || 4, o.open ?? true), { ...o, leg, at: mid.toArray(), quat, pivot: o.pivot || mid.toArray() });
  }

  const kit = {
    body: (make, o) => add('body', make, o),
    glow: (make, o) => add('glow', make, o),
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
    leg(hip, knee, foot, w, phase, o = {}) {
      const pts = o.mid ? [hip, knee, o.mid, foot] : [hip, knee, foot];
      const lens = pts.slice(1).map((pt, i) => Math.hypot(pt[0] - pts[i][0], pt[1] - pts[i][1], pt[2] - pts[i][2]));
      const total = lens.reduce((a, b) => a + b, 0);
      const L = { phase, hip, raise: o.raise, w: 1 };
      let acc = 0;
      pts.slice(1).forEach((pt, i) => {
        const w0 = acc / total, w1 = (acc += lens[i]) / total;
        const width = w * (1 - 0.3 * (i / pts.length));
        strut('body', pts[i], pt, width, { m: i === 0 ? o.thigh || 'plate' : o.shin || 'joint', taper: i === pts.length - 2 ? 0.35 : 0.75,
          leg: { ...L, w0, w1 } });
        if (i < pts.length - 2) kit.body(ball(width * 0.9), { at: pt, m: o.shin || 'joint', leg: { ...L, w: w1 } });
        if (TESS && i < pts.length - 2) { // segment collar near the joint: reads as jointed armour, not a smooth tube
          const at = lerp3(pts[i], pt, 0.82);
          kit.body(cyl(width * 0.95, width * 1.08, width * 0.5, 8),
            { at, quat: alongQuat(pts[i], pt, UP), m: o.thigh || 'plate', leg: { ...L, w: w0 + (w1 - w0) * 0.82 } });
        }
      });
      const kn = { ...L, w: lens[0] / total };
      if (o.armor) kit.body(box(lens[0] * 0.6, w * 1.6, w * 2.2), { at: lerp3(hip, knee, 0.55), m: o.armorM || 'plate', quat: alongQuat(hip, knee), leg: kn });
      if (o.kneeGlow) kit.glow(ball(w * 0.8), { at: knee, c: o.kneeGlow, leg: kn });
      if (o.spike) kit.body(cone(w * 0.7, w * 5), { at: [knee[0], knee[1] + w * 2.2, knee[2]], m: 'plate', leg: kn });
      return L;
    },
    /**
     * Arthropod legs in alternating tripods: [hipX, footX] per pair, mirrored on Z. Knees rise above the hips and
     * the feet splay out, so a crawler reads as a crawler from any angle.
     */
    legPairs(pairs, { hipY, hipZ, kneeY, kneeZ, footZ, w, ...o }) {
      pairs.forEach(([hx, fx], i) => {
        for (const side of [1, -1]) {
          const phase = (i % 2 === 0) === (side > 0) ? 0 : PI;
          kit.leg([hx, hipY, hipZ * side], [(hx * 0.4 + fx * 0.6), kneeY, kneeZ * side], [fx, 0, footZ * side], w, phase, o);
        }
      });
    },
    /** Both sides of a symmetric part: fn(side) with side = ±1 on Z. */
    mirror(fn) { fn(1); fn(-1); },
    /** A row of eyes: [x, y, z] list mirrored, glowing. */
    eyes(list, r, c = 'eye') {
      for (const [x, y, z] of list) kit.mirror((s) => kit.glow(ball(r), { at: [x, y, z * s], c }));
    },
    /**
     * Step generator: makes the listed parts and merges each layer -> {body, glow (or null), height}. opts.height
     * overrides the measured height (antennas must not shrink a figure); opts.weak = {band: [lo, hi], side} paints the
     * weak-point weight into aMat.w (fraction of height, front = +X); opts.belt = [half length, half width] marks the trunk within that for a glow whose height the shader sets (BELT).
     */
    *build(opts = {}) {
      const out = { body: null, glow: null };
      for (const layer of ['body', 'glow']) {
        const parts = [];
        for (const [make, o] of layers[layer]) {
          parts.push(makePart(layer, make, o, palette));
          yield;
        }
        if (parts.length) out[layer] = yield* mergeParts(parts);
      }
      out.body.computeBoundingBox();
      out.height = opts.height ?? out.body.boundingBox.max.y;
      yield;
      if (opts.belt) paintBelt(out.body, opts.belt);
      else if (opts.weak) paintWeak(out.body, out.height, opts.weak);
      return out;
    },
  };
  return kit;
}

/** Merges parts with the same attributes into one non-indexed geometry (with its bounding sphere), attribute by attribute. */
export function* mergeParts(parts) {
  const out = new THREE.BufferGeometry();
  const n = parts.reduce((sum, g) => sum + g.attributes.position.count, 0);
  for (const [name, { itemSize }] of Object.entries(parts[0].attributes)) {
    const array = new Float32Array(n * itemSize);
    let at = 0;
    for (const g of parts) { array.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
    yield;
  }
  out.computeBoundingSphere();
  yield;
  return out;
}

/** How much of a weak point there is, 0..1, at the share f of a body's height and the share x of its length ahead (behind: below 0): `band` of its height and `side` ('front', 'back', 'any'). */
export function weakness({ band, side = 'any' }, f, x) {
  const inBand = smoothstep(band[0] - WEAK_EDGE, band[0], f) * (1 - smoothstep(band[1], band[1] + WEAK_EDGE, f));
  return inBand * (side === 'front' ? smoothstep(-0.15, 0.25, x) : side === 'back' ? smoothstep(0.15, -0.25, x) : 1);
}

/** How far a body reaches ahead or behind, whichever is more, in model units. */
export const lengthOf = ({ boundingBox: { min, max } }) => Math.max(1e-3, max.x, -min.x);

/** Writes the weak-point weight (aMat.w). */
function paintWeak(geo, height, weak) {
  const pos = geo.attributes.position, mat = geo.attributes.aMat, reach = lengthOf(geo);
  for (let i = 0; i < pos.count; i++) mat.setW(i, weakness(weak, pos.getY(i) / height, pos.getX(i) / reach));
}

/** aMat.w of what may glow as part of a belt. */
export const BELT = 2;
/** Marks every face of the trunk, no leg and no jaw, whose middle stands within `rx` ahead and behind and `rz` to either side. */
function paintBelt({ attributes: { position: pos, aMat: mat, aLeg: leg } }, [rx, rz]) {
  for (let i = 0; i < pos.count; i += 3) {
    const mode = leg.getZ(i), x = pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2), z = pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2);
    const on = mode !== MODE.leg && mode !== MODE.gape && Math.abs(x) < 3 * rx && Math.abs(z) < 3 * rz ? BELT : 0;
    for (let k = 0; k < 3; k++) mat.setW(i + k, on);
  }
}

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Rotation taking `axis` (default +X) onto the direction a → b. */
const alongQuat = (a, b, axis = X_AXIS) => new THREE.Quaternion().setFromUnitVectors(axis,
  new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
