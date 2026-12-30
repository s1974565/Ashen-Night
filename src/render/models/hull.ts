import type { Kit } from '../../models/kit.ts';
// The player's own mech below the eye, seen when looking down: the chest it sits in and the legs that carry it.
import { VISUALS } from '../../config/index.ts';
import { box, collect, cyl, loft, plate, slab } from '../../models/kit.ts';
import { ARM, friendly } from './paint.ts';

const PI = Math.PI;
const ACROSS = [PI / 2, 0, 0]; // turns a cylinder from +Y to the side (Z)
const FLAT = [PI / 2, 0, 0]; // lays an outline [x, back] on the ground plane, facing up

/** The right half of the chest's outline at height y, [[side, ahead], ...] nose first. */
function halfAt(posY: number) {
  const { chest } = VISUALS.viewModel.hull;
  const index = Math.max(1, chest.findIndex(([at]) => at <= posY)), [y0, angle] = chest[index - 1], [y1, second] = chest[index], along = (posY - y0) / (y1 - y0);
  return angle.map(([side, ahead], component) => [side + (second[component][0] - side) * along, ahead + (second[component][1] - ahead) * along]);
}

/** Heights from top to bottom with the chest's own between them, so that a plate folds where the chest does. */
const heights = (top: number, bottom: number) => [top, ...VISUALS.viewModel.hull.chest.map(([posY]) => posY).filter((posY) => posY < top && posY > bottom), bottom];

/** An outline closed over both halves, in view space (-Z ahead). */
const closed = (half: readonly (readonly number[])[]) => [...half.map(([posX, factor]) => [posX, -factor]), ...half.toReversed().map(([posX, factor]) => [-posX, -factor])];

/** The point at share t of a half outline (whole numbers are its corners), moved out by `lift`. */
function pointAt(half: readonly (readonly number[])[], progress: number, lift: number) {
  const index = Math.min(Math.floor(progress), half.length - 2), [angle, second] = [half[index], half[index + 1]];
  const dx = second[0] - angle[0], df = second[1] - angle[1], length = Math.hypot(dx, df);
  return [angle[0] + dx * (progress - index) - (df / length) * lift, angle[1] + df * (progress - index) + (dx / length) * lift];
}

/** A half outline pulled in by d all round. */
const inset = (half: readonly (readonly number[])[], depth: number) => half.map((_, index) => pointAt(half, index, -depth));

/** A plate lying on side s of the chest: from share t0 to t1 of its outline, from height `top` to `bottom`, with a sloped upper and lower edge. */
function skin(side: number, t0: number, t1: number, top: number, bottom: number, lift = 0.35) {
  const ts = [t0, ...[1, 2].filter((progress) => progress > t0 && progress < t1), t1], edge = 0.6 * lift;
  const section = (posY: number, out: number): [number, number[][]] => {
    const half = halfAt(posY), points = [
      ...ts.map((progress) => pointAt(half, progress, out)),
      ...ts.toReversed().map((progress) => pointAt(half, progress, -0.4))
    ].map(([posX, factor]) => [side * posX, -factor]);
    return [posY, side > 0 ? points : points.toReversed()];
  };
  return loft([section(top, lift - edge), ...heights(top - edge, bottom + edge).map((posY) => section(posY, lift)), section(bottom, lift - edge)]);
}

/** A plate down the middle of the chest, `half` wide to each side. */
const spine = (half: number, top: number, bottom: number, lift: number) => loft(heights(top, bottom).map((posY) => {
  const nose = halfAt(posY)[0][1];
  return [posY, closed([[half * 0.7, nose + lift], [half, nose + lift - 0.25], [half, nose - 1]])];
}));

/** The chest below the cockpit: clean plates with open seams over a dark frame. Origin at the eye, -Z ahead, sim units. */
export function* buildMechHullModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, listChest).build();
}

function listChest(kit: Kit) {
  kit.body(loft(VISUALS.viewModel.hull.chest.map(([posY, half]) => [posY, closed(half)])), { m: 'joint' }); // frame, seen in the seams
  kit.body(loft([[-12.3, closed(inset(halfAt(-12.5), 0.9))], [-12.5, closed(inset(halfAt(-12.5), 0.7))]]), { m: 'plate' }); // deck inside the rim
  for (let index = 0; index < 4; index++) kit.body(box(3.4, 0.1, 0.22), { at: [0, -12.28, 2.6 + index * 0.5], m: 'joint' }); // vent
  kit.body(spine(0.85, -12.6, -15.9, 0.55), { m: 'armor' });
  kit.body(spine(0.85, -16.1, -21, 0.55), { m: 'armor' });
  kit.body(spine(0.3, -13.2, -15.4, 0.7), { m: 'gun' }); // sensor strip
  kit.mirror((side) => {
    kit.body(skin(side, 0.12, 3, -12.2, -12.75, 0.3), { m: 'steel' }); // rim of the cockpit
    kit.body(skin(side, 0.12, 1.3, -12.95, -15.9), { m: 'armor' });
    kit.body(skin(side, 1.4, 3, -12.95, -15.9), { m: 'plate' });
    kit.body(skin(side, 0.12, 1.9, -16.3, -20.5, 0.3), { m: 'plate' });
    kit.body(skin(side, 2, 3, -16.3, -20.5, 0.3), { m: 'armor' });
    kit.glow(skin(side, 0.45, 0.8, -15.95, -16.25, 0.3), { c: 'lamp', gain: 0.6 }); // marker light in the seam
  });
}

/** The legs from the hips down, in metres, +X ahead, feet on y = 0; they walk as an ally's do (units/shader.ts UNIT_ALLY). */
export function* buildMechLegsModel(tess = 0) {
  return yield* collect(friendly(ARM), tess, (kit) => {
    const { hip: [posX, posY], z: [posZ] } = VISUALS.viewModel.hull.legs;
    kit.body(slab(0.42, 0.34, 1.6 * posZ, 0.06), { at: [posX, posY, 0], m: 'gun' }); // pelvis
    kit.mirror((side) => listLeg(kit, side));
  }).build();
}

/** One leg; s: its side. */
function listLeg(kit: Kit, side: number) {
  const { hip, knee, ankle, foot, z: [zh, zk, zf] } = VISUALS.viewModel.hull.legs;
  const at = ([posX, posY]: readonly number[], posZ: number) => [posX, posY, posZ * side];
  const leg = kit.leg(at(hip, zh), at(knee, zk), at(foot, zf), 0.15, side > 0 ? 0 : PI, { mid: at(ankle, zf), thigh: 'gun', shin: 'steel' });
  const thigh = { ...leg, w: 0.18 }, kneeAt = { ...leg, w: 0.36 }, shin = { ...leg, w: 0.6 };
  kit.body(cyl(0.17, 0.17, 0.22, 14), { at: at(hip, zh + 0.02), rot: ACROSS, m: 'steel', leg: { ...leg, w: 0 } });
  const along = Math.atan2(knee[1] - hip[1], knee[0] - hip[0]), down = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]);
  const between = (start: readonly number[], end: readonly number[], progress: number, posZ: number, lift = [0, 0]) => at(
    [start[0] + (end[0] - start[0]) * progress + lift[0], start[1] + (end[1] - start[1]) * progress + lift[1]],
    posZ
  );
  kit.body(slab(0.46, 0.12, 0.32, 0.04), { at: between(hip, knee, 0.55, (zh + zk) / 2, [0.17, 0.02]), rot: [0, 0, along], m: 'armor', leg: thigh });
  kit.body(cyl(0.17, 0.17, 0.4, 14), { at: at(knee, zk), rot: ACROSS, m: 'steel', leg: kneeAt });
  kit.body(slab(0.24, 0.26, 0.3, 0.05), { at: at([knee[0] - 0.06, knee[1] + 0.04], zk), rot: [0, 0, 0.35], m: 'armor', leg: kneeAt });
  kit.body(slab(0.6, 0.12, 0.3, 0.05), { at: between(knee, ankle, 0.5, (zk + zf) / 2, [0.1, 0.08]), rot: [0, 0, down], m: 'armor', leg: shin });
  kit.body(cyl(0.12, 0.12, 0.34, 12), { at: at(ankle, zf), rot: ACROSS, m: 'steel', leg: { ...leg, w: 0.8 } });
  // foot: a broad sole, an armoured instep and two toes
  kit.body(plate([[-0.36, -0.2], [0.32, -0.26], [0.46, -0.2], [0.46, 0.2], [0.32, 0.26], [-0.36, 0.2]], 0.12, 0.03),
    { at: at([foot[0], 0.07], zf), rot: FLAT, m: 'plate', leg });
  kit.body(slab(0.44, 0.16, 0.34, 0.05), { at: at([foot[0] - 0.02, 0.2], zf), rot: [0, 0, -0.18], m: 'armor', leg });
  kit.mirror((inputSide) => kit.body(slab(0.26, 0.12, 0.17, 0.03), { at: at([foot[0] + 0.44, 0.08], zf + inputSide * 0.12), m: 'steel', leg }));
}
