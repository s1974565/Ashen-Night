import type * as Three from 'three';
import type { Bricks, Facet } from './bricks.ts';
// The hull of the ark as one skin: a surface over u (0 at the bow, 1 at the stern) and v (once around: 0 on the back, 0.25 on the flank +Z, 0.5 along the keel, 0.75 on -Z),
// a dark core under it and plates of armour laid on it, with narrow gaps in which the light of the inside shows. Nothing stands out of it.
import * as THREE from 'three';

export type Skin = ReturnType<typeof createSkin>;
interface Vertex { p: number[]; n: number[] }
interface Plate extends Facet { lift?: number; wall?: number; gap?: number; bevel?: number; round?: number; long?: number; hard?: boolean }
interface Band extends Plate {
  tile?: number; shift?: number; sides?: number[]; skip?: (start: number, end: number, side: number) => number[][];
  tint?: (index: number, side: number) => Facet;
}

const EPS = 1e-3;

/** surface(u, v) => [x, y, z]; middle(u) => [x, y, z] inside of it. */
export function createSkin(bricks: Bricks, surface: (inputAlong: number, across: number) => number[], middle: (coord: number) => number[]) {
  const vector = new THREE.Vector3(), localVector = new THREE.Vector3(), vector2 = new THREE.Vector3(), vector3 = (point: readonly number[], out: Three.Vector3) => out.fromArray(point);
  const at = (inputAlong: number, across: number) => surface(Math.min(1, Math.max(0, inputAlong)), ((across % 1) + 1) % 1);
  let outward = 1;
  function normal(inputAlong: number, across: number) {
    const u0 = Math.max(0.002, Math.min(0.998, inputAlong));
    vector3(at(u0 + EPS, across), vector).sub(vector3(at(u0 - EPS, across), vector2)); vector3(at(u0, across + EPS), localVector).sub(vector3(at(u0, across - EPS), vector2));
    vector.cross(localVector).normalize();
    return vector.multiplyScalar(outward).toArray();
  }
  outward = Math.sign(normal(0.5, 0)[1]); // up, on the back
  const lifted = (inputAlong: number, across: number, count: readonly number[], lift: number) => at(inputAlong, across).map((posX, index) => posX + count[index] * lift);

  /**
   * A plate over [u0, u1] × [v0, v1], `lift` above the skin and `wall` thick; its edges drawn in by `gap` units; bevel: how much narrower its upper side is. hard: every plate is flat across, for a hull with
   * edges. round: how it is divided for a whole turn, long: for the whole length.
   */
  function plate(u0: number, u1: number, v0: number, v1: number, { lift = 7, wall = 12, gap = 2.2, bevel = 2.5, round = 44, long = 40, hard = false, ...object }: Plate = {}) {
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, len = (point: number[], nextPoint: number[]) => Math.hypot(...point.map((posX, index) => posX - nextPoint[index]));
    const gu = Math.min(0.3 * (u1 - u0), ((u1 - u0) * gap) / Math.max(1, len(at(u0, vm), at(u1, vm)))), gv = Math.min(0.3 * (v1 - v0), ((v1 - v0) * gap) / Math.max(1, len(at(um, v0), at(um, v1))));
    const nu = Math.max(1, Math.ceil((u1 - u0) * long)), nv = hard ? 1 : Math.max(1, Math.ceil((v1 - v0) * round));
    const grid = (more: number, high: number) => Array.from({ length: nu + 1 }, (_, index) => Array.from({ length: nv + 1 }, (_, step) => {
      const localAlong = u0 + gu * more + ((u1 - u0 - 2 * gu * more) * index) / nu, across = v0 + gv * more + ((v1 - v0 - 2 * gv * more) * step) / nv, count = normal(localAlong, hard ? vm : across);
      return { p: lifted(localAlong, across, count, high), n: count };
    }));
    const top = grid(1 + bevel / Math.max(gap, 0.5), lift), low = grid(1, lift - bevel * 0.7), deep = grid(1, lift - wall);
    const put = (nextPoint: Vertex[], count?: number[][]) => bricks.facet(nextPoint.map((posX) => posX.p), count ?? nextPoint.map((posX) => posX.n), object);
    for (let index = 0; index < nu; index++) for (let row = 0; row < nv; row++) put([top[index][row], top[index + 1][row], top[index + 1][row + 1], top[index][row + 1]]);
    const rim = [];
    for (let index = 0; index < nu; index++) rim.push([index, 0, index + 1, 0], [index, nv, index + 1, nv]);
    for (let row = 0; row < nv; row++) rim.push([0, row, 0, row + 1], [nu, row, nu, row + 1]);
    const mid = grid(1, 0)[nu >> 1][nv >> 1].p;
    for (const [index, step, i2, j2] of rim) for (const [hi, lo] of [[top, low], [low, deep]]) {
      const quad = [hi[index][step], hi[i2][j2], lo[i2][j2], lo[index][step]];
      vector3(quad[2].p, vector).sub(vector3(quad[0].p, vector2)); vector3(quad[3].p, localVector).sub(vector3(quad[1].p, vector2)); vector.cross(localVector).normalize();
      if (vector.dot(vector3(quad[0].p, localVector).sub(vector3(mid, vector2))) < 0) vector.negate();
      const count = vector.toArray(); put(quad, [count, count, count, count]);
    }
  }

  /** The core through all u of `us` and v of `vs`; of(u, v) => { depth (below the skin), m, kind, street, shade } for the middle of a field; deep(u, v): depth at a point. */
  function core(us: readonly number[], vs: readonly number[], deep: (inputAlong: number, across: number) => number, of: (inputAlong: number, across: number) => Facet) {
    const grid = us.map((inputAlong) => vs.map((across) => { const count = normal(inputAlong, across); return { p: lifted(inputAlong, across, count, -deep(inputAlong, across)), n: count }; }));
    for (let index = 0; index + 1 < us.length; index++) for (let row = 0; row + 1 < vs.length; row++) {
      const quad = [grid[index][row], grid[index + 1][row], grid[index + 1][row + 1], grid[index][row + 1]];
      vector3(quad[2].p, vector).sub(vector3(quad[0].p, vector2)); vector3(quad[3].p, localVector).sub(vector3(quad[1].p, vector2)); vector.cross(localVector).normalize();
      if (vector.dot(vector3(quad[0].n, localVector)) < 0) vector.negate();
      const count = vector.toArray();
      bricks.facet(quad.map((posX) => posX.p), [count, count, count, count], of((us[index] + us[index + 1]) / 2, (vs[row] + vs[row + 1]) / 2));
    }
  }
  /** Closes an end of the skin at u, `back` units behind it. */
  function cap(inputAlong: number, back: number, vs: readonly number[], options: Facet) {
    const midpoint = middle(inputAlong), side = inputAlong < 0.5 ? 1 : -1, count = [side, 0, 0];
    for (let row = 0; row + 1 < vs.length; row++) {
      const points = [vs[row], vs[row + 1]].map((across) => { const nextPoint = at(inputAlong, across); return [
        nextPoint[0], midpoint[1] + (nextPoint[1] - midpoint[1]) * 0.96, nextPoint[2] * 0.96
      ]; }), inset = points.map((nextPoint) => [nextPoint[0] - side * back, midpoint[1] + (nextPoint[1] - midpoint[1]) * 0.8, nextPoint[2] * 0.8]);
      const wall = [0, 1].map((index) => { const posY = midpoint[1] - points[index][1], posZ = -points[index][2], length = Math.hypot(posY, posZ) || 1; return [0, posY / length, posZ / length]; });
      bricks.facet([points[0], points[1], inset[1], inset[0]], [wall[0], wall[1], wall[1], wall[0]], options);
      bricks.facet([inset[0], inset[1], [midpoint[0] - side * back, midpoint[1], 0], [midpoint[0] - side * back, midpoint[1], 0]], [count, count, count, count], options);
    }
  }
  /**
   * A long band of armour between v0 and v1 on the flank +Z and its mirror image: plates as long as `long` with joints that lie elsewhere in every band. skip(u, side): no plate there.
   */
  function band(u0: number, u1: number, v0: number, v1: number, { tile = 0.13, shift = 0, skip, tint = () => ({}), sides = [1, -1], ...object }: Band = {}) {
    const cuts = [u0];
    for (let localAlong = u0 + tile * (0.35 + (shift % 0.65)); localAlong < u1 - tile * 0.3; localAlong += tile) cuts.push(localAlong);
    cuts.push(u1);
    for (const side of sides) for (let index = 0; index + 1 < cuts.length; index++) {
      const cut = skip?.(cuts[index], cuts[index + 1], side) ?? [[cuts[index], cuts[index + 1]]];
      for (const [angle, second] of cut) if (second - angle > 0.002) plate(angle, second, side > 0 ? v0 : 1 - v1, side > 0 ? v1 : 1 - v0, { kind: 3, ...object, ...tint(index, side) });
    }
  }
  return { at, normal, lifted, plate, core, cap, band };
}

/** Numbers from a to b in n steps. */
export const steps = (start: number, end: number, count: number) => Array.from({ length: count + 1 }, (_, index) => start + ((end - start) * index) / count);

/** What is left of [a, b] outside of a hole [c, d]. */
export const around = (
  start: number, end: number, [color, depth]: readonly number[]
) => (end <= color || start >= depth ? [[start, end]] : [[start, Math.min(end, color)], [Math.max(start, depth), end]].filter(([point, nextPoint]) => nextPoint > point));
export const smooth = (start: number, end: number, posX: number) => { const progress = Math.min(1, Math.max(0, (posX - start) / (end - start))); return progress * progress * (3 - 2 * progress); };
/** A value along the ship through stops [[u, value], ...], eased from one to the next. */
export const along = (stops: readonly (readonly number[])[]) => (inputAlong: number) => {
  let index = 1; while (index < stops.length - 1 && stops[index][0] < inputAlong) index++;
  const [angle, posX] = stops[index - 1], [second, posY] = stops[index];
  return posX + (posY - posX) * smooth(angle, second, inputAlong);
};
