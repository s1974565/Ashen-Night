import type { HeightAt } from '../types.ts';
import type { GameMap, Grid } from '../../sim/terrain.ts';
// The land around a valley whose river runs out of the field (map.outflow): its mountains come down into foothills, the valley opens like a funnel, and all of it falls gently away with the river
// in its lowest line, down to the plain that the sky draws from there on (sky/capital.ts). To the south it climbs to the lake behind the dam (map.reservoir).
import { RENDER } from '../../config/index.ts';
import { gapAt } from '../../core/world/capital.ts';
import { chaikin } from '../../core/curve.ts';
import { taperDist } from '../../core/geom.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { crests, fbm, ridged } from '../../core/noise.ts';
import { gridBounds } from '../../core/world/valley.ts';

const far = RENDER.terrain.far, downriver = far.downriver, sceneHighland = far.highland;

/** How far the land has fallen `d` units outside the field. */
export const fallAt = (depth: number) => (downriver.fall.slope * depth * depth) / (depth + downriver.fall.ease);

/** Height of the plain in the end; 0 on maps without such a river. */
export const lowOf = ({ outflow }: GameMap) => (outflow ? -fallAt(far.reach) : 0);

/** How much of their height the ridges on the horizon have in the direction `az` (rad): where the river goes they are low. */
export const ridgesAt = ({ outflow, arena }: GameMap, az: number) => (outflow ? gapAt(
  { az: Math.atan2(outflow[1][1] - arena.h / 2, outflow[1][0] - arena.w / 2), half: downriver.ridges.half }, az,
  downriver.ridges.left
) : 1);

/** The course of the river out there, in 4 × as many points as the map tells. */
export const courseOf = ({ outflow }: Pick<GameMap, 'outflow'>) => chaikin(outflow!, 2);

/** How far (x, y) lies beside a course of points [x, y, half its width]: less than 0 within it. */
function besideCourse(course: readonly (readonly number[])[], posX: number, posY: number) {
  let least = Infinity;
  for (let index = 1; index < course.length; index++) least = Math.min(least, taperDist(posX, posY, course[index - 1], course[index]));
  return least;
}

/**
 * Height along the border of the grid, (x, y on it, over) -> its mean over so many units to both sides: with the distance it forgets the single peaks, which would else run on outward as furrows.
 */
function borderOf(grid: Grid, hAt: HeightAt) {
  const { x0, y0, x1, y1 } = gridBounds(grid), width = x1 - x0, height = y1 - y0, count = Math.round((2 * (width + height)) / grid.cell), step = (2 * (width + height)) / count;
  const at = (side: number): [number, number] => (side < width ? [x0 + side, y0] : side < width + height ? [x1, y0 + side - width] : side < 2 * width + height ? [x1 - (side - width - height), y1] : [x0, y1 - (side - 2 * width - height)]);
  const sum = new Float64Array(3 * count + 1); // three times around, so that no window runs out of it
  for (let index = 0; index < 3 * count; index++) sum[index + 1] = sum[index] + hAt(...at((index % count) * step));
  const upTo = (side: number) => { const index = Math.floor(side); return lerp(sum[index], sum[index + 1], side - index); };
  return (posX: number, posY: number, over: number) => {
    const along = (posY <= y0 ? posX - x0 : posX >= x1 ? width + posY - y0 : posY >= y1 ? width + height + x1 - posX : 2 * width + height + y1 - posY) / step, half = Math.min(over, width + height) / step;
    return half < 1 ? hAt(posX, posY) : (upTo(count + along + half) - upTo(count + along - half)) / (2 * half);
  };
}

/** Height of the land at (x, y), the grid itself included; its `wet(x, y)` says where the river's bed and its bare banks are (0..1). */
export function downriverHeightFn(grid: Grid, hAt: HeightAt, map: GameMap) {
  const { x0, y0, x1, y1 } = gridBounds(grid), course = courseOf(map).filter(([, posY], index, all) => index < 2 || all[index - 1][1] > y0 - far.reach), border = borderOf(grid, hAt), { reservoir } = map, { valley, hills: localHills, roll, stream } = downriver;
  const heightAt = (posX: number, posY: number) => {
    const bx = clamp(posX, x0, x1), by = clamp(posY, y0, y1), distance = Math.hypot(posX - bx, posY - by);
    if (distance <= 0) return hAt(bx, by);
    const off = besideCourse(course, posX, posY), beside = smoothstep(valley.half[0] + valley.half[1] * distance, valley.side[0] + valley.side[1] * distance, off);
    const hills = localHills.amp * lerp(
      localHills.base, 1,
      Math.pow(crests(posX / localHills.scale, posY / localHills.scale, 45, 5), localHills.sharp)
    ) * (1 - smoothstep(localHills.out[0], localHills.out[1], distance)) * beside;
    const land = hills - fallAt(distance) + (fbm(posX / roll.scale, posY / roll.scale, 47, 3) - 0.5) * 2 * roll.amp * smoothstep(...roll.beside, off);
    const height = lerp(
      border(bx, by, distance * downriver.forget), land,
      lerp(smoothstep(0, downriver.blend[0], distance), smoothstep(0, downriver.blend[1], distance), beside)
    ) - stream.deep * (1 - smoothstep(...stream.bank, off)) * smoothstep(0, 60, distance);
    return reservoir ? highland(reservoir, posX, posY, distance, height) : height;
  };
  heightAt.wet = (posX: number, posY: number) => 1 - smoothstep(...stream.bare, besideCourse(course, posX, posY));
  return heightAt;
}

/** The lake behind the dam lies up among mountains. */
function highland({ level, line }: NonNullable<GameMap['reservoir']>, posX: number, posY: number, depth: number, height: number) {
  const up = smoothstep(...sceneHighland.from, posY) * smoothstep(0, sceneHighland.blend, depth);
  if (!up) return height;
  const off = besideCourse(line, posX, posY), shore = level + sceneHighland.shore * smoothstep(...sceneHighland.climb, off) - sceneHighland.deep * (1 - smoothstep(...sceneHighland.bed, off));
  const peaks = shore + sceneHighland.peaks * Math.pow(ridged(posX / sceneHighland.scale, posY / sceneHighland.scale, 43, 4), 1.5) * smoothstep(...sceneHighland.stand, off);
  return lerp(height, lerp(height, peaks, 1 - smoothstep(...sceneHighland.out, off)), up);
}

/** The rings of its mesh, every second one where the quality asks for few. */
export const downriverRings = (most: number) => (most <= downriver.few ? downriver.rings.filter((_, index) => index % 2 || !index) : downriver.rings);
