// Where the platform of the opening drop comes down (config/opening.js PLATFORM): level, open ground by the place the night begins at, with nobody under it and nothing over it.
import { OPENING } from '../../config/index.js';
import { behindGate } from '../../core/gate.js';
import { TAU, dist2, segDist } from '../../core/math.js';
import { isBusy, isLittered, isPeopled, isRoofed } from '../clearsky.js';
import { stepBack } from '../residents.js';
import { openGround, overlapsObstacle, unevenness } from '../terrain.js';

const { room, foot, level, apart, people, road, column, reach, step } = OPENING.site, { sees, back, time } = OPENING.watched;

/** The nearest such place to (x, y), [x, y]; none within reach: (x, y) itself. */
export function dropSite(world, x, y) {
  const { map, arena: { w, h }, sentries } = world, doors = world.structures.filter((s) => s.door);
  const across = (px, py) => doors.some((s) => behindGate(s, x, y) * behindGate(s, px, py) <= 0);
  const way = map.anchors.road?.pts ?? [], onWay = (px, py) => way.some(([ax, ay], i) => i > 0 && segDist(px, py, ...way[i - 1], ax, ay) < road) || world.trucks.some((t) => dist2(t.x, t.y, px, py) < column * column);
  let second = null; // the nearest place that has all but a lamp or a wreck of a car under it, in a city without any other
  for (let d = 0; d <= reach; d += step) {
    const n = Math.max(1, Math.ceil((TAU * d) / step));
    for (let k = 0; k < n; k++) {
      const px = x + Math.cos((k / n) * TAU) * d, py = y + Math.sin((k / n) * TAU) * d;
      if (px < room || py < room || px > w - room || py > h - room || overlapsObstacle(map, px, py, room) || unevenness(map, px, py, foot) > level || across(px, py)) continue;
      if (sentries.some((s) => dist2(s.x, s.y, px, py) < apart * apart) || isBusy(world, px, py, apart) || isPeopled(world, px, py, people)) continue;
      if (isRoofed(map, px, py, foot) || onWay(px, py)) continue;
      if (!isLittered(map, px, py, foot)) return [px, py];
      second ??= [px, py];
    }
  }
  return second ?? [x, y];
}

/** Those of the player's side who stand there step aside; whoever waits near by looks up at what comes. */
export function clearSite(world, x, y) {
  for (const a of world.allies) {
    const d = Math.hypot(a.x - x, a.y - y);
    if (d >= apart) continue;
    const out = d > 1 ? Math.atan2(a.y - y, a.x - x) : a.id;
    [a.x, a.y] = openGround(world.map, x + Math.cos(out) * apart, y + Math.sin(out) * apart, a.radius, { step, reach: 240 });
  }
  for (const p of world.residents?.list ?? []) if (!p.dead && dist2(p.x, p.y, x, y) < sees * sees) p.aim = Math.atan2(y - p.y, x - p.x);
}

/** It stands: those near it step back. */
export const shyFrom = (world, x, y) => stepBack(world, x, y, back, time);
