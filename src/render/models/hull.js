// The player's own mech below the eye, seen when looking down: the chest it sits in and the legs that carry it.
import { VISUALS } from '../../config/index.js';
import { box, collect, cyl, loft, plate, slab } from '../../models/kit.js';
import { ARM, friendly } from './paint.js';

const PI = Math.PI;
const ACROSS = [PI / 2, 0, 0]; // turns a cylinder from +Y to the side (Z)
const FLAT = [PI / 2, 0, 0]; // lays an outline [x, back] on the ground plane, facing up

/** The right half of the chest's outline at height y, [[side, ahead], ...] nose first. */
function halfAt(y) {
  const { chest } = VISUALS.viewModel.hull;
  const i = Math.max(1, chest.findIndex(([at]) => at <= y)), [y0, a] = chest[i - 1], [y1, b] = chest[i], u = (y - y0) / (y1 - y0);
  return a.map(([side, ahead], j) => [side + (b[j][0] - side) * u, ahead + (b[j][1] - ahead) * u]);
}

/** Heights from top to bottom with the chest's own between them, so that a plate folds where the chest does. */
const heights = (top, bottom) => [top, ...VISUALS.viewModel.hull.chest.map(([y]) => y).filter((y) => y < top && y > bottom), bottom];

/** An outline closed over both halves, in view space (-Z ahead). */
const closed = (half) => [...half.map(([x, f]) => [x, -f]), ...half.toReversed().map(([x, f]) => [-x, -f])];

/** The point at share t of a half outline (whole numbers are its corners), moved out by `lift`. */
function pointAt(half, t, lift) {
  const i = Math.min(Math.floor(t), half.length - 2), [a, b] = [half[i], half[i + 1]];
  const dx = b[0] - a[0], df = b[1] - a[1], l = Math.hypot(dx, df);
  return [a[0] + dx * (t - i) - (df / l) * lift, a[1] + df * (t - i) + (dx / l) * lift];
}

/** A half outline pulled in by d all round. */
const inset = (half, d) => half.map((_, i) => pointAt(half, i, -d));

/** A plate lying on side s of the chest: from share t0 to t1 of its outline, from height `top` to `bottom`, with a sloped upper and lower edge. */
function skin(s, t0, t1, top, bottom, lift = 0.35) {
  const ts = [t0, ...[1, 2].filter((t) => t > t0 && t < t1), t1], edge = 0.6 * lift;
  const section = (y, out) => {
    const half = halfAt(y), points = [...ts.map((t) => pointAt(half, t, out)), ...ts.toReversed().map((t) => pointAt(half, t, -0.4))].map(([x, f]) => [s * x, -f]);
    return [y, s > 0 ? points : points.toReversed()];
  };
  return loft([section(top, lift - edge), ...heights(top - edge, bottom + edge).map((y) => section(y, lift)), section(bottom, lift - edge)]);
}

/** A plate down the middle of the chest, `half` wide to each side. */
const spine = (half, top, bottom, lift) => loft(heights(top, bottom).map((y) => {
  const nose = halfAt(y)[0][1];
  return [y, closed([[half * 0.7, nose + lift], [half, nose + lift - 0.25], [half, nose - 1]])];
}));

/** The chest below the cockpit: clean plates with open seams over a dark frame. Origin at the eye, -Z ahead, sim units. */
export function* buildMechHullModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, listChest).build();
}

function listChest(k) {
  k.body(loft(VISUALS.viewModel.hull.chest.map(([y, half]) => [y, closed(half)])), { m: 'joint' }); // frame, seen in the seams
  k.body(loft([[-12.3, closed(inset(halfAt(-12.5), 0.9))], [-12.5, closed(inset(halfAt(-12.5), 0.7))]]), { m: 'plate' }); // deck inside the rim
  for (let i = 0; i < 4; i++) k.body(box(3.4, 0.1, 0.22), { at: [0, -12.28, 2.6 + i * 0.5], m: 'joint' }); // vent
  k.body(spine(0.85, -12.6, -15.9, 0.55), { m: 'armor' });
  k.body(spine(0.85, -16.1, -21, 0.55), { m: 'armor' });
  k.body(spine(0.3, -13.2, -15.4, 0.7), { m: 'gun' }); // sensor strip
  k.mirror((s) => {
    k.body(skin(s, 0.12, 3, -12.2, -12.75, 0.3), { m: 'steel' }); // rim of the cockpit
    k.body(skin(s, 0.12, 1.3, -12.95, -15.9), { m: 'armor' });
    k.body(skin(s, 1.4, 3, -12.95, -15.9), { m: 'plate' });
    k.body(skin(s, 0.12, 1.9, -16.3, -20.5, 0.3), { m: 'plate' });
    k.body(skin(s, 2, 3, -16.3, -20.5, 0.3), { m: 'armor' });
    k.glow(skin(s, 0.45, 0.8, -15.95, -16.25, 0.3), { c: 'lamp', gain: 0.6 }); // marker light in the seam
  });
}

/** The legs from the hips down, in metres, +X ahead, feet on y = 0; they walk as an ally's do (units/shader.js UNIT_ALLY). */
export function* buildMechLegsModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, (k) => {
    const { hip: [x, y], z: [z] } = VISUALS.viewModel.hull.legs;
    k.body(slab(0.42, 0.34, 1.6 * z, 0.06), { at: [x, y, 0], m: 'gun' }); // pelvis
    k.mirror((s) => listLeg(k, s));
  }).build();
}

/** One leg; s: its side. */
function listLeg(k, s) {
  const { hip, knee, ankle, foot, z: [zh, zk, zf] } = VISUALS.viewModel.hull.legs;
  const at = ([x, y], z) => [x, y, z * s];
  const L = k.leg(at(hip, zh), at(knee, zk), at(foot, zf), 0.15, s > 0 ? 0 : PI, { mid: at(ankle, zf), thigh: 'gun', shin: 'steel' });
  const thigh = { ...L, w: 0.18 }, kneeAt = { ...L, w: 0.36 }, shin = { ...L, w: 0.6 };
  k.body(cyl(0.17, 0.17, 0.22, 14), { at: at(hip, zh + 0.02), rot: ACROSS, m: 'steel', leg: { ...L, w: 0 } });
  const along = Math.atan2(knee[1] - hip[1], knee[0] - hip[0]), down = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]);
  const between = (a, b, t, z, lift = [0, 0]) => at([a[0] + (b[0] - a[0]) * t + lift[0], a[1] + (b[1] - a[1]) * t + lift[1]], z);
  k.body(slab(0.46, 0.12, 0.32, 0.04), { at: between(hip, knee, 0.55, (zh + zk) / 2, [0.17, 0.02]), rot: [0, 0, along], m: 'armor', leg: thigh });
  k.body(cyl(0.17, 0.17, 0.4, 14), { at: at(knee, zk), rot: ACROSS, m: 'steel', leg: kneeAt });
  k.body(slab(0.24, 0.26, 0.3, 0.05), { at: at([knee[0] - 0.06, knee[1] + 0.04], zk), rot: [0, 0, 0.35], m: 'armor', leg: kneeAt });
  k.body(slab(0.6, 0.12, 0.3, 0.05), { at: between(knee, ankle, 0.5, (zk + zf) / 2, [0.1, 0.08]), rot: [0, 0, down], m: 'armor', leg: shin });
  k.body(cyl(0.12, 0.12, 0.34, 12), { at: at(ankle, zf), rot: ACROSS, m: 'steel', leg: { ...L, w: 0.8 } });
  // foot: a broad sole, an armoured instep and two toes
  k.body(plate([[-0.36, -0.2], [0.32, -0.26], [0.46, -0.2], [0.46, 0.2], [0.32, 0.26], [-0.36, 0.2]], 0.12, 0.03),
    { at: at([foot[0], 0.07], zf), rot: FLAT, m: 'plate', leg: L });
  k.body(slab(0.44, 0.16, 0.34, 0.05), { at: at([foot[0] - 0.02, 0.2], zf), rot: [0, 0, -0.18], m: 'armor', leg: L });
  k.mirror((t) => k.body(slab(0.26, 0.12, 0.17, 0.03), { at: at([foot[0] + 0.44, 0.08], zf + t * 0.12), m: 'steel', leg: L }));
}
