import type { World } from '../types.ts';
// Where the platform of the opening drop comes down (config/fleet/opening.ts PLATFORM): level, open ground by the place the night begins at, with nobody under it and nothing over it.
import { OPENING } from '../../config/index.ts';
import { behindGate } from '../../core/world/gate.ts';
import { TAU, dist2, segDist } from '../../core/math.ts';
import { isBusy, isLittered, isPeopled, isRoofed } from '../clearsky.ts';
import { stepBack } from '../residents.ts';
import { openGround, overlapsObstacle, unevenness } from '../terrain.ts';

const { room, foot, level, apart, people, road, column, reach, step } = OPENING.site, { sees, back, time } = OPENING.watched;

/** The nearest such place to (x, y), [x, y]; none within reach: (x, y) itself. */
export function dropSite(world: World, worldX: number, worldY: number) {
  const { map, arena: { w: width, h: height }, sentries } = world, doors = world.structures.filter((structure) => structure.door);
  const across = (px: number, py: number) => doors.some((structure) => behindGate(structure, worldX, worldY) * behindGate(structure, px, py) <= 0);
  const way = map.anchors.road?.pts ?? [], onWay = (px: number, py: number) => way.some(([ax, ay], index) => index > 0 && segDist(px, py, ...way[index - 1], ax, ay) < road) || world.trucks.some((truck) => dist2(truck.x, truck.y, px, py) < column * column);
  let second = null; // the nearest place that has all but a lamp or a wreck of a car under it, in a city without any other
  for (let distance = 0; distance <= reach; distance += step) {
    const count = Math.max(1, Math.ceil((TAU * distance) / step));
    for (let index = 0; index < count; index++) {
      const px = worldX + Math.cos((index / count) * TAU) * distance, py = worldY + Math.sin((index / count) * TAU) * distance;
      if (px < room || py < room || px > width - room || py > height - room || overlapsObstacle(map, px, py, room) || unevenness(map, px, py, foot) > level || across(px, py)) continue;
      if (sentries.some((sentry) => dist2(sentry.x, sentry.y, px, py) < apart * apart) || isBusy(world, px, py, apart) || isPeopled(world, px, py, people)) continue;
      if (isRoofed(map, px, py, foot) || onWay(px, py)) continue;
      if (!isLittered(map, px, py, foot)) return [px, py];
      second ??= [px, py];
    }
  }
  return second ?? [worldX, worldY];
}

/** Those of the player's side who stand there step aside; whoever waits near by looks up at what comes. */
export function clearSite(world: World, worldX: number, worldY: number) {
  for (const ally of world.allies) {
    const distance = Math.hypot(ally.x - worldX, ally.y - worldY);
    if (distance >= apart) continue;
    const out = distance > 1 ? Math.atan2(ally.y - worldY, ally.x - worldX) : ally.id;
    [ally.x, ally.y] = openGround(world.map, worldX + Math.cos(out) * apart, worldY + Math.sin(out) * apart, ally.radius, { step, reach: 240 });
  }
  for (const resident of world.residents?.list ?? []) if (!resident.dead && dist2(resident.x, resident.y, worldX, worldY) < sees * sees) resident.aim = Math.atan2(worldY - resident.y, worldX - resident.x);
}

/** It stands: those near it step back. */
export const shyFrom = (world: World, worldX: number, worldY: number) => stepBack(world, worldX, worldY, back, time);
