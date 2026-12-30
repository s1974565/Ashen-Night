// Water beyond the height grid: where the river of the field goes on (map.outflow), and the lake behind a dam (map.reservoir).
import { RENDER } from '../../config/index.js';
import { chaikin } from '../../core/curve.js';
import { lerp, smoothstep } from '../../core/math.js';
import { courseOf, fallAt } from '../terrain/downriver.js';

const F = RENDER.water.far, REACH = RENDER.terrain.far.reach;

/** The river beyond the field, as far as the land is a mesh, falling with it (from there on the sky draws it), and the lake behind the dam, as bodies like the others; each point carries its level, how white and how deep it is as well. */
export function distant({ outflow, reservoir, water }) {
  const out = [];
  if (outflow) {
    const { level: from, wild } = water.find((b) => b.kind === 'river'), course = courseOf({ outflow }), [, y0] = course[0];
    const at = (y) => smoothstep(...F.open, -y);
    const pts = chaikin(course.filter((_, i) => i < 2 || y0 - course[i - 1][1] < REACH), 2).map(([x, y, half]) => [x, y, half, from + F.lift * smoothstep(...F.ease, y0 - y) - fallAt(y0 - y), lerp(wild, F.wild, at(y)), lerp(...F.deep, at(y))]).reverse(); // like the one in the field: against the stream
    out.push({ kind: 'river', far: true, half: pts.at(-1)[2], level: from, pts, wild });
  }
  if (reservoir) {
    const { level, line } = reservoir, pts = chaikin(line, 3).map((p) => [...p, level]);
    out.push({ kind: 'river', far: true, still: true, half: line[0][2], level, pts, wild: 0, arch: true });
  }
  return out;
}
