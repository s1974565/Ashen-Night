// The machines that are left after dawn, as the few places where they stand: {x, y, n}, at most DAWN_UI.groups of them. The places
// are kept from one look to the next and glide along with their machines, so that a mark neither jumps nor flickers.
import { DAWN_UI } from '../../config/presentation/ui.ts';
import { dist2 } from '../../core/math.ts';
import { eachLeft } from '../../sim/director.ts';
import type { World } from '../../sim/types.ts';

const { groups: MOST, spread, every, glide } = DAWN_UI;

export function createRemnants(world: World) {
  let groups: { x: number; y: number; cx: number; cy: number; n: number; sx: number; sy: number }[] = [], due = -Infinity, seen = 0;

  function nearestTo(pointX: number, pointY: number) {
    let nearest = null, best = Infinity;
    for (const cluster of groups) {
      const distance = dist2(cluster.cx, cluster.cy, pointX, pointY);
      if (distance < best) { best = distance; nearest = cluster; }
    }
    return best < spread ** 2 || groups.length >= MOST ? nearest : null;
  }

  /** Everybody goes to the nearest place, or begins one; the place then lies in the middle of its own. */
  function look() {
    for (const cluster of groups) cluster.n = cluster.sx = cluster.sy = 0;
    eachLeft(world, (pointX, pointY) => {
      let cluster = nearestTo(pointX, pointY);
      if (!cluster) groups.push(cluster = { x: pointX, y: pointY, cx: pointX, cy: pointY, n: 0, sx: 0, sy: 0 });
      cluster.n++;
      cluster.sx += pointX;
      cluster.sy += pointY;
    });
    groups = groups.filter((cluster) => cluster.n);
    for (const cluster of groups) { cluster.cx = cluster.sx / cluster.n; cluster.cy = cluster.sy / cluster.n; }
    // two that have come together are one from now on: the larger takes the other's machines at the next look
    groups = groups.filter((cluster) => !groups.some((other) => (other.n > cluster.n || (other.n === cluster.n && groups.indexOf(other) < groups.indexOf(cluster))) && dist2(other.cx, other.cy, cluster.cx, cluster.cy) < (spread / 2) ** 2));
  }

  /** The first look: the places are found over two rounds more, and the marks stand there at once. */
  function settle() {
    for (let index = 0; index < 2; index++) look();
    for (const cluster of groups) { cluster.x = cluster.cx; cluster.y = cluster.cy; }
  }

  return function remnants() {
    const { time } = world, dt = time - seen;
    seen = time;
    if (time >= due) {
      if (!groups.length) settle();
      look();
      due = time + every;
    }
    const blend = 1 - Math.exp(-dt * glide);
    for (const cluster of groups) { cluster.x += (cluster.cx - cluster.x) * blend; cluster.y += (cluster.cy - cluster.y) * blend; }
    return groups;
  };
}
