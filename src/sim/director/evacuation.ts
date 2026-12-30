import type { World } from '../types.ts';
import type { Bus, Evacuation } from './types.ts';
// The buses in which the people of Reedwater leave on the first night (EVACUATION, map.anchors.evacuation): each stands at its stop, sets off at its time and drives out by the south road,
// the last of them soon after the wall has broken. They are part of the place: nothing hunts them and nothing hits them, and nobody gets through one (sim/vehicles.ts).
// world.evacuation: {buses [{x, y, aim, s (along the way), speed, leaves (at which time), state: stand | drive | gone}], doors}. Events: busLeaves {x, y, n}, lastBus {x, y} (nobody waits any more, and the wall is broken).
import { EVACUATION } from '../../config/index.ts';
import { alongPoly, polyLength } from '../../core/geom.ts';
import { clamp } from '../../core/math.ts';

/** The place `beside` (to the right) the way at s along it, and which way it goes there. */
function along({ way, cum }: Pick<Evacuation, "way" | "cum">, distanceAlong: number, beside: number) {
  const { x: positionX, y: positionY, tx, ty } = alongPoly(way, cum, distanceAlong);
  return { x: positionX - ty * beside, y: positionY + tx * beside, aim: Math.atan2(ty, tx) };
}

export function setupEvacuation(world: World) {
  const at = world.map.anchors.evacuation;
  if (!at) return;
  const road = { way: at.way, cum: polyLength(at.way) };
  world.evacuation = {
    ...at, ...road, long: road.cum.at(-1)!,
    buses: at.stops.map((distanceAlong, index) => ({ ...along(road, distanceAlong, EVACUATION.curb), stop: distanceAlong, s: distanceAlong, speed: 0, leaves: EVACUATION.stops[index][1], state: 'stand' }))
  };
}

/** How far a bus has come u s after it set off, and how fast it is. */
function drive(distanceAlong: number) {
  const progress = Math.min(distanceAlong, EVACUATION.speed / EVACUATION.gain);
  return { far: (EVACUATION.gain * progress * progress) / 2 + EVACUATION.speed * Math.max(0, distanceAlong - progress), speed: EVACUATION.gain * progress };
}

function setOff(world: World, bus: Bus, count: number) {
  const { x: positionX, y: positionY } = bus;
  world.events.emit('busLeaves', { x: positionX, y: positionY, n: count });
  if (world.rampart?.broken && world.evacuation!.buses.every((otherBus) => otherBus === bus || otherBus.state !== 'stand')) world.events.emit('lastBus', { x: positionX, y: positionY });
}

export function updateEvacuation(world: World) {
  const evacuation = world.evacuation;
  if (!evacuation) return;
  for (const [count, bus] of evacuation.buses.entries()) {
    const distanceAlong = world.time - bus.leaves;
    if (bus.state === 'gone') continue;
    if (distanceAlong > 0) {
      if (bus.state === 'stand') setOff(world, bus, count + 1);
      const { far, speed } = drive(distanceAlong);
      Object.assign(
        bus,
        along(evacuation, bus.stop + far, EVACUATION.curb + (EVACUATION.lane - EVACUATION.curb) * clamp(far / EVACUATION.over, 0, 1)),
        { s: bus.stop + far, speed, state: bus.stop + far > evacuation.long - EVACUATION.gone ? 'gone' : 'drive' }
      );
    }
  }
}
