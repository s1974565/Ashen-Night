import type { River } from './meshes.ts';
import type { GameMap } from '../../sim/terrain.ts';
// Water beyond the height grid: where the river of the field goes on (map.outflow), and the lake behind a dam (map.reservoir).
import { RENDER } from '../../config/index.ts';
import { chaikin } from '../../core/curve.ts';
import { lerp, smoothstep } from '../../core/math.ts';
import { courseOf, fallAt } from '../terrain/downriver.ts';

const far = RENDER.water.far, REACH = RENDER.terrain.far.reach;

/** The river beyond the field, as far as the land is a mesh, falling with it (from there on the sky draws it), and the lake behind the dam, as bodies like the others; each point carries its level, how white and how deep it is as well. */
export function distant({ outflow, reservoir, water }: GameMap) {
  const out: River[] = [];
  if (outflow) {
    const { level: from, wild } = water.find((body) => body.kind === 'river')!, course = courseOf({ outflow }), [, y0] = course[0];
    const at = (posY: number) => smoothstep(...far.open, -posY);
    const pts = chaikin(course.filter((_, index) => index < 2 || y0 - course[index - 1][1] < REACH), 2).map(([posX, posY, half]) => [
      posX, posY, half, from + far.lift * smoothstep(...far.ease, y0 - posY) - fallAt(y0 - posY),
      lerp(wild!, far.wild, at(posY)), lerp(...far.deep, at(posY))
    ]).reverse(); // like the one in the field: against the stream
    out.push({ kind: 'river', far: true, half: pts.at(-1)![2], level: from, pts, wild });
  }
  if (reservoir) {
    const { level, line } = reservoir, pts = chaikin(line, 3).map((point) => [...point, level]);
    out.push({ kind: 'river', far: true, still: true, half: line[0][2], level, pts, wild: 0, arch: true });
  }
  return out;
}
