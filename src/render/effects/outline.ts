// Dashed lines that hug the ground: the edge of a strike's area and of a supply station, drawn into the per-frame streaks.
import type { HeightAt } from '../types.ts';
import type { Color } from './toolkit.ts';
import type { Streaks } from './streaks.ts';
import { FX } from '../../config/index.ts';
import { TAU, clamp } from '../../core/math.ts';

const outlineLook = FX.outline;

/** Returns {ring(...), lane(...), cross(...), box(...)}: dashed outlines that follow the terrain under them. */
export function createOutline(streaks: Streaks, ground: HeightAt) {
  const dash = (ax: number, az: number, bx: number, bz: number, width: number, color: Color, gain: number) => streaks.add(
    ax, ground(ax, az) + outlineLook.lift, az, bx, ground(bx, bz) + outlineLook.lift, bz, width, color, gain, 1
  );

  /**
   * Ring of radius r at sim (x, z), colour c × k. arc: share of it that is lit (the rest stays faint); turn: slow rotation of the
   * dashes (radians); posts: light posts this high stand along it, so that it shows over dips and through a crowd; width: half width.
   */
  function ring(posX: number, posZ: number, radius: number, color: Color, gain: number, arc = 1, turn = 0, posts = 0, width = outlineLook.width) {
    const count = clamp(Math.round((TAU * radius) / outlineLook.segment), outlineLook.min, outlineLook.max), step = TAU / count;
    for (let index = 0; index < count; index++) {
      const angle = turn + index * step, second = angle + step * outlineLook.dash;
      const lit = (index + 0.5) / count <= arc ? 1 : outlineLook.rest;
      const ax = posX + Math.cos(angle) * radius, az = posZ + Math.sin(angle) * radius;
      dash(ax, az, posX + Math.cos(second) * radius, posZ + Math.sin(second) * radius, width, color, gain * lit);
      if (!posts || index % outlineLook.postEvery) continue;
      const ay = ground(ax, az) + outlineLook.lift;
      streaks.add(ax, ay + posts, az, ax, ay, az, width * outlineLook.post, color, gain * lit * outlineLook.postGain, 0);
    }
  }

  /** Dashes from (x, z) along the unit vector (ux, uz) for `length`, moved on by the share `slide` of a step. */
  function line(posX: number, posZ: number, ux: number, uz: number, length: number, color: Color, gain: number, slide: number) {
    const count = Math.max(1, Math.round(length / outlineLook.stride)), step = length / count;
    for (let index = 0; index < count; index++) {
      const from = (index + slide) * step, to = Math.min(length, from + step * outlineLook.dash);
      dash(posX + ux * from, posZ + uz * from, posX + ux * to, posZ + uz * to, outlineLook.width, color, gain);
    }
  }

  /** An arrowhead across a lane, `half` wide to either side and `back` deep, with its tip at (x, z). */
  function chevron(posX: number, posZ: number, ux: number, uz: number, half: number, back: number, color: Color, gain: number) {
    for (let side = -1; side <= 1; side += 2) dash(posX - ux * back - uz * half * side, posZ - uz * back + ux * half * side, posX, posZ, outlineLook.width, color, gain);
  }

  /**
   * Lane that runs `length` from (x, z) along the unit vector (ux, uz), `half` wide to either side, to a point. Its edges and its
   * arrowheads move the same way, `moved` units by now: a file of arrowheads down the middle, or with `files` one along each of n, `gap` apart.
   */
  function lane(
    posX: number, posZ: number, ux: number, uz: number, length: number, half: number, color: Color, gain: number,
    moved: number, files?: { n: number | number[]; gap: number } | null
  ) {
    for (let side = -1; side <= 1; side += 2) line(posX - uz * half * side, posZ + ux * half * side, ux, uz, length, color, gain, (moved / outlineLook.stride) % 1);
    line(posX + uz * half, posZ - ux * half, -uz, ux, half * 2, color, gain, 0);
    const { arrows } = outlineLook, count = Number(files?.n ?? 1), wide = (files ? files.gap / 2 : half) * arrows.half, back = files ? wide * 2 : half * arrows.depth;
    const tip = length + half * outlineLook.point, end = files ? length : tip;
    chevron(posX + ux * tip, posZ + uz * tip, ux, uz, half, half * outlineLook.point, color, gain);
    for (let distance = back + (moved % arrows.every); distance < end; distance += arrows.every) {
      const fade = Math.min(1, (distance - back) / arrows.every, (end - distance) / arrows.every); // neither end pops
      for (let index = 0; index < count; index++) {
        const side = files ? (index - (count - 1) / 2) * files.gap : 0;
        chevron(posX + ux * distance - uz * side, posZ + uz * distance + ux * side, ux, uz, wide, back, color, gain * arrows.gain * fade);
      }
    }
  }

  /** An X over (x, z), `half` long to each side: nothing called here gets through. */
  function cross(posX: number, posZ: number, half: number, color: Color, gain: number) {
    for (let side = -1; side <= 1; side += 2) dash(posX - half, posZ - half * side, posX + half, posZ + half * side, outlineLook.width, color, gain);
  }

  /** Around a wall at (x, z) that runs `half` to either side along `rot`, `deep` off its middle, with posts at its corners. */
  function box(posX: number, posZ: number, rot: number, half: number, deep: number, color: Color, gain: number, post: number, width = outlineLook.width) {
    const ux = Math.cos(rot), uz = Math.sin(rot), at = (progress: number, value: number) => [posX + ux * progress - uz * value, posZ + uz * progress + ux * value];
    const corners = [at(-half, -deep), at(half, -deep), at(half, deep), at(-half, deep)];
    corners.forEach(([ax, az], index) => {
      const [bx, bz] = corners[(index + 1) % 4], count = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / outlineLook.stride)), groundY = ground(ax, az) + outlineLook.lift;
      for (let stepIndex = 0; stepIndex < count; stepIndex++) {
        const startShare = stepIndex / count, endShare = (stepIndex + outlineLook.dash) / count;
        dash(ax + (bx - ax) * startShare, az + (bz - az) * startShare, ax + (bx - ax) * endShare, az + (bz - az) * endShare, width, color, gain);
      }
      streaks.add(ax, groundY + post, az, ax, groundY, az, width * outlineLook.post, color, gain * outlineLook.postGain, 0);
    });
  }

  return { ring, lane, cross, box };
}
